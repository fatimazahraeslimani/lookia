<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\GenerateStudioBackground;
use App\Models\BrandKit;
use App\Models\GeneratedImage;
use App\Models\Product;
use App\Models\Publication;
use App\Models\Setting;
use App\Models\SocialAccount;
use App\Models\StudioAsset;
use App\Models\StudioProject;
use App\Services\ActivityLogger;
use App\Services\AI\AiException;
use App\Services\AI\AiTextService;
use App\Services\AI\ImageGenService;
use App\Services\AI\MarketingCopyService;
use App\Services\ImageTools;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * AI Instagram Studio : visuels publicitaires (post 4:5, story 9:16, carrousel), contenu marketing IA,
 * fonds IA, identité de marque, historique, export et publication.
 * Les visuels sont composés dans le navigateur (éditeur canvas) puis enregistrés ici en JPEG.
 */
class StudioController extends Controller
{
    private const BG_SUFFIX = ', professional advertising photography background, empty scene with free space in the center for a product, no people, no clothing, no text, no logo, no watermark, soft lighting, photorealistic, high detail';

    private function dailyLimit(): int
    {
        return (int) Setting::get('max_daily_studio_ai', 80);
    }

    /** Compteur quotidien d'appels IA (texte + images) par commerçant. */
    private function consume(Request $r, int $n = 1): void
    {
        $key = 'studio-ai:'.$r->user()->merchantId().':'.today()->toDateString();
        Cache::add($key, 0, now()->endOfDay());
        abort_if(Cache::get($key) + $n > $this->dailyLimit(), 429, 'Limite quotidienne de générations IA atteinte ('.$this->dailyLimit().'). Réessayez demain.');
        Cache::increment($key, $n);
    }

    private function refund(Request $r, int $n = 1): void
    {
        $key = 'studio-ai:'.$r->user()->merchantId().':'.today()->toDateString();
        if ((int) Cache::get($key, 0) >= $n) {
            Cache::decrement($key, $n);
        }
    }

    private function usedToday(Request $r): int
    {
        return (int) Cache::get('studio-ai:'.$r->user()->merchantId().':'.today()->toDateString(), 0);
    }

    public function config(Request $request)
    {
        return ['text' => AiTextService::status(), 'image' => ImageGenService::status(),
            'formats' => StudioProject::FORMATS, 'languages' => array_keys(MarketingCopyService::LANGUAGES),
            'daily_limit' => $this->dailyLimit(), 'used_today' => $this->usedToday($request),
            'brand' => $this->brand($request), 'shop_name' => ($request->user()->owner ?? $request->user())->shop_name];
    }

    // ---------------------------------------------------------------- Identité de marque
    private function brand(Request $r): BrandKit
    {
        return BrandKit::firstOrNew(['merchant_id' => $r->user()->merchantId()]);
    }

    public function brandShow(Request $request)
    {
        return $this->brand($request);
    }

    public function brandUpdate(Request $request)
    {
        $hex = 'nullable|regex:/^#[0-9a-fA-F]{6}$/';
        $data = $request->validate([
            'brand_name' => 'nullable|string|max:120', 'handle' => 'nullable|string|max:60|regex:/^@?[A-Za-z0-9._]+$/',
            'colors' => 'nullable|array', 'colors.primary' => $hex, 'colors.secondary' => $hex, 'colors.accent' => $hex, 'colors.text' => $hex,
            'heading_font' => 'nullable|string|max:60', 'body_font' => 'nullable|string|max:60',
            'tone' => 'nullable|string|max:60', 'language' => ['nullable', Rule::in(array_keys(MarketingCopyService::LANGUAGES))],
            'logo' => 'nullable|file|mimes:png,jpg,jpeg,webp|max:4096', 'remove_logo' => 'nullable|boolean',
            'font' => 'nullable|file|max:4096', 'remove_font' => 'nullable|boolean',
        ], ['handle.regex' => 'Nom de compte Instagram invalide.']);
        $kit = $this->brand($request);
        $mid = $request->user()->merchantId();
        $disk = Storage::disk('public');

        if ($request->hasFile('logo')) {
            if (@getimagesize($request->file('logo')->getRealPath()) === false) {
                abort(422, 'Logo illisible.');
            }
            // Fichier conservé tel quel : le logo n'est jamais recadré, recompressé ni déformé
            $disk->delete((string) $kit->logo_path);
            $kit->logo_path = $request->file('logo')->storeAs("studio/{$mid}/brand", 'logo-'.Str::random(8).'.'.$request->file('logo')->extension(), 'public');
        } elseif ($request->boolean('remove_logo') && $kit->logo_path) {
            $disk->delete($kit->logo_path);
            $kit->logo_path = null;
        }
        if ($request->hasFile('font')) {
            $ext = strtolower($request->file('font')->getClientOriginalExtension());
            abort_unless(in_array($ext, ['woff2', 'woff', 'ttf', 'otf'], true), 422, 'Police : formats acceptés woff2, woff, ttf, otf.');
            $disk->delete((string) $kit->font_path);
            $kit->font_path = $request->file('font')->storeAs("studio/{$mid}/brand", 'font-'.Str::random(8).'.'.$ext, 'public');
        } elseif ($request->boolean('remove_font') && $kit->font_path) {
            $disk->delete($kit->font_path);
            $kit->font_path = null;
        }
        unset($data['logo'], $data['font'], $data['remove_logo'], $data['remove_font']);
        if (isset($data['handle'])) {
            $data['handle'] = ltrim($data['handle'], '@');
        }
        if (array_key_exists('colors', $data)) {
            $data['colors'] = array_filter($data['colors'] ?? []) ?: null;
        }
        $kit->fill($data)->save();
        ActivityLogger::log('studio.brand', $kit);

        return $kit->fresh();
    }

    public function brandFile(Request $request, string $kind)
    {
        $path = $kind === 'font' ? $this->brand($request)->font_path : $this->brand($request)->logo_path; // URL versionnée (?v=) côté navigateur
        abort_unless($path && Storage::disk('public')->exists($path), 404);

        return response()->file(Storage::disk('public')->path($path), ['Cache-Control' => 'private, max-age=600']);
    }

    // ---------------------------------------------------------------- Sources (sans réimport)
    public function sources()
    {
        return [
            'tryon' => GeneratedImage::with('product:id,name')->where('status', 'completed')->where('is_demo', false)
                ->latest()->limit(30)->get(['id', 'product_id', 'result_path', 'completed_at']),
            'products' => Product::active()->whereHas('mainImage')->with('mainImage')->latest()->limit(60)
                ->get(['id', 'name', 'sale_price']),
        ];
    }

    // ---------------------------------------------------------------- Projets
    public function index(Request $request)
    {
        return StudioProject::with(['product:id,name', 'publications' => fn ($q) => $q->select('id', 'studio_project_id', 'status', 'platforms', 'scheduled_at', 'published_at')->latest('id')])
            ->select(['id', 'title', 'format', 'source_type', 'product_id', 'source_path', 'export_paths', 'status', 'created_at', 'updated_at'])
            ->when($request->format, fn ($q, $f) => $q->where('format', $f))
            ->when($request->q, fn ($q, $s) => $q->where('title', 'like', '%'.$s.'%'))
            ->latest('updated_at')->paginate(min((int) $request->per_page ?: 24, 100))
            ->through(function (StudioProject $p) {
                $pub = $p->publications->first();
                $p->unsetRelation('publications');

                return $p->toArray() + ['publication' => $pub?->only(['id', 'status', 'platforms', 'scheduled_at', 'published_at'])];
            });
    }

    public function store(Request $request)
    {
        $mid = $request->user()->merchantId();
        $data = $request->validate([
            'source_type' => 'required|in:upload,tryon,product',
            'image' => 'required_if:source_type,upload|nullable|image|mimes:jpg,jpeg,png,webp|max:10240|dimensions:min_width=300,min_height=300',
            'generated_image_id' => ['required_if:source_type,tryon', 'nullable', Rule::exists('generated_images', 'id')->where('merchant_id', $mid)->where('status', 'completed')],
            'product_id' => ['required_if:source_type,product', 'nullable', Rule::exists('products', 'id')->where('merchant_id', $mid)],
            'format' => 'required|in:'.implode(',', array_keys(StudioProject::FORMATS)),
            'title' => 'nullable|string|max:160',
            ...$this->briefRules(),
        ], ['image.required_if' => 'Ajoutez une image du produit.', 'image.dimensions' => 'L\'image doit mesurer au moins 300×300 px.']);

        $gen = ! empty($data['generated_image_id']) ? GeneratedImage::find($data['generated_image_id']) : null;
        $productId = $data['product_id'] ?? $gen?->product_id;
        $product = $productId ? Product::with('mainImage')->find($productId) : null;
        $src = match ($data['source_type']) {
            'upload' => $request->file('image')->getRealPath(),
            'tryon' => Storage::disk('public')->path($gen->sourcePath()), // image IA sans mise au format : Studio applique la sienne
            'product' => $product?->mainImage ? Storage::disk('public')->path($product->mainImage->path) : abort(422, 'Ce produit n\'a pas d\'image.'),
        };
        $path = "studio/{$mid}/src/".Str::uuid().'.jpg';
        Storage::disk('public')->put($path, ImageTools::normalizedJpeg($src, 2048, 94));

        $project = StudioProject::create([
            'user_id' => $request->user()->id, 'format' => $data['format'], 'source_type' => $data['source_type'],
            'product_id' => $productId, 'generated_image_id' => $gen?->id, 'source_path' => $path,
            'title' => $data['title'] ?? ((($data['brief']['product_name'] ?? null) ?: ($product?->name ?? 'Nouveau visuel')).' · '.now()->translatedFormat('d M H:i')),
            'brief' => $this->cleanBrief($data['brief'] ?? []),
        ]);
        ActivityLogger::log('studio.create', $project);

        return response()->json($this->payload($project), 201);
    }

    public function show(StudioProject $project)
    {
        return $this->payload($project);
    }

    public function update(Request $request, StudioProject $project)
    {
        $data = $request->validate([
            'title' => 'sometimes|required|string|max:160',
            'format' => 'sometimes|in:'.implode(',', array_keys(StudioProject::FORMATS)),
            'design' => 'sometimes|nullable|array',
            'content' => 'sometimes|nullable|array',
            ...$this->briefRules(),
        ]);
        abort_if(strlen(json_encode($data['design'] ?? []) ?: '') > 200000, 422, 'Design trop volumineux.');
        if (array_key_exists('brief', $data)) {
            $data['brief'] = $this->cleanBrief($data['brief'] ?? []);
        }
        $project->update($data);

        return $this->payload($project);
    }

    public function destroy(StudioProject $project)
    {
        $project->deleteFiles();
        $project->delete();

        return response()->noContent();
    }

    /** Duplique un projet (fichiers copiés : la suppression de l'un n'affecte pas l'autre). */
    public function duplicate(StudioProject $project)
    {
        $disk = Storage::disk('public');
        $copy = function (?string $path) use ($disk, $project) {
            if (! $path || ! $disk->exists($path)) {
                return null;
            }
            $new = "studio/{$project->merchant_id}/".Str::uuid().'.'.pathinfo($path, PATHINFO_EXTENSION);
            $disk->copy($path, $new);

            return $new;
        };
        $new = $project->replicate(['export_paths']);
        $new->fill(['title' => mb_substr($project->title.' (copie)', 0, 160), 'status' => 'draft', 'export_paths' => null,
            'source_path' => $copy($project->source_path), 'cutout_path' => $copy($project->cutout_path)])->save();

        $map = [];
        foreach ($project->assets()->where('status', 'completed')->get() as $a) {
            $map[$a->id] = $new->assets()->create(['merchant_id' => $project->merchant_id, 'path' => $copy($a->path)]
                + $a->only(['kind', 'prompt', 'seed', 'width', 'height', 'provider', 'status']))->id;
        }
        // Les références aux fonds dans le design suivent les copies
        if ($map && $new->design) {
            $json = preg_replace_callback('/"assetId":(\d+)/', fn ($m) => '"assetId":'.($map[(int) $m[1]] ?? 'null'), json_encode($new->design));
            $new->update(['design' => json_decode($json, true)]);
        }
        ActivityLogger::log('studio.duplicate', $new);

        return response()->json($this->payload($new), 201);
    }

    // ---------------------------------------------------------------- IA
    public function generateCopy(Request $request, StudioProject $project, MarketingCopyService $copy)
    {
        $request->validate($this->briefRules());
        @set_time_limit(240); // IA gratuite : réponse lente ou nouvelle tentative après la limite de débit
        if ($request->has('brief')) {
            $project->update(['brief' => $this->cleanBrief($request->input('brief', []))]);
        }
        $this->consume($request);
        $owner = $request->user()->owner ?? $request->user();
        $vision = AiTextService::vision()
            ? ImageTools::normalizedJpeg(Storage::disk('public')->path($project->source_path), 768, 85) : null;
        $brand = $this->brand($request)->exists ? $this->brand($request) : null;
        $brief = ['format' => $project->format === 'carousel' ? 'carousel' : 'post'] + ($project->brief ?? []);
        try {
            $content = $copy->generate($brief, $project->product?->loadMissing('category'), $brand,
                $vision, $owner->shop_name ?: 'LOOKIA', $owner->currency ?: 'DH');
        } catch (AiException $e) {
            \Illuminate\Support\Facades\Log::warning('Studio : rédaction IA indisponible : '.$e->getMessage());
            $this->refund($request);
            $content = MarketingCopyService::fallback($brief, $project->product?->loadMissing('category'), $brand,
                $owner->shop_name ?: 'LOOKIA', $owner->currency ?: 'DH');
        }
        $project->update(['content' => $content]);
        ActivityLogger::log('studio.copy', $project);

        return $this->payload($project);
    }

    public function backgrounds(Request $request, StudioProject $project)
    {
        $data = $request->validate(['prompt' => 'nullable|string|max:600', 'count' => 'nullable|integer|min:1|max:3']);
        $status = ImageGenService::status();
        abort_unless($status['configured'], 503, 'La création de fonds par IA n\'est pas activée sur votre LOOKIA.');
        $this->expireStale($project);
        abort_if($project->assets()->whereIn('status', ['pending', 'processing', 'queued'])->count() >= 4, 429,
            'Des fonds sont déjà en cours de création pour ce visuel : patientez.');
        $count = (int) ($data['count'] ?? 1);
        $prompts = ! empty($data['prompt']) ? [$data['prompt']] : ($project->content['background_prompts'] ?? []);
        abort_unless($prompts, 422, 'Décrivez le fond souhaité ou générez d\'abord les textes.');
        $this->consume($request, $count);
        [$w, $h] = StudioProject::FORMATS[$project->format];
        $created = [];
        for ($i = 0; $i < $count; $i++) {
            $asset = $project->assets()->create(['merchant_id' => $project->merchant_id, 'kind' => 'background',
                'prompt' => rtrim($prompts[$i % count($prompts)], '. ').self::BG_SUFFIX, 'seed' => random_int(1, 2_000_000_000),
                'width' => $w, 'height' => $h, 'provider' => $status['driver'], 'status' => 'pending']);
            GenerateStudioBackground::dispatch($asset->id);
            $created[] = $asset->id;
        }

        return response()->json($this->payload($project->fresh()) + ['created' => $created], 202);
    }

    public function retryBackground(Request $request, StudioProject $project, StudioAsset $asset)
    {
        abort_unless($asset->studio_project_id === $project->id && $asset->status === 'failed', 422, 'Seul un fond en échec peut être relancé.');
        $this->consume($request);
        $asset->update(['status' => 'pending', 'message' => null, 'attempts' => 0, 'seed' => random_int(1, 2_000_000_000)]);
        GenerateStudioBackground::dispatch($asset->id);

        return $this->payload($project);
    }

    public function destroyAsset(StudioProject $project, StudioAsset $asset)
    {
        abort_unless($asset->studio_project_id === $project->id, 404);
        Storage::disk('public')->delete((string) $asset->path);
        $asset->delete();

        return $this->payload($project);
    }

    /** Détourage réalisé dans le navigateur (modèle open source BiRefNet) : PNG transparent. */
    public function cutout(Request $request, StudioProject $project)
    {
        $request->validate(['cutout' => 'required|file|mimes:png|max:15360']);
        $info = @getimagesize($request->file('cutout')->getRealPath());
        abort_unless($info && $info[2] === IMAGETYPE_PNG, 422, 'Le détourage doit être une image PNG.');
        Storage::disk('public')->delete((string) $project->cutout_path);
        $project->update(['cutout_path' => $request->file('cutout')->storeAs("studio/{$project->merchant_id}/cut", Str::uuid().'.png', 'public')]);

        return $this->payload($project);
    }

    public function destroyCutout(StudioProject $project)
    {
        Storage::disk('public')->delete((string) $project->cutout_path);
        $project->update(['cutout_path' => null]);

        return $this->payload($project);
    }

    // ---------------------------------------------------------------- Fichiers, exports, publication
    public function media(StudioProject $project, string $key)
    {
        $path = match (true) {
            $key === 'source' => $project->source_path,
            $key === 'cutout' => $project->cutout_path,
            (bool) preg_match('/^bg-(\d+)$/', $key, $m) => $project->assets()->whereKey($m[1])->value('path'),
            (bool) preg_match('/^export-(\d+)$/', $key, $m) => ($project->export_paths ?? [])[(int) $m[1]] ?? null,
            default => null,
        };
        abort_unless($path && Storage::disk('public')->exists($path), 404);

        return response()->file(Storage::disk('public')->path($path), ['Cache-Control' => 'private, max-age=600']);
    }

    /** Visuels finaux rendus par l'éditeur (1 par diapositive), enregistrés en JPEG (format exigé par Instagram). */
    public function exports(Request $request, StudioProject $project)
    {
        $request->validate(['files' => 'required|array|min:1|max:10', 'files.*' => 'file|mimes:jpg,jpeg,png|max:15360']);
        $paths = [];
        foreach ($request->file('files') as $i => $file) {
            $img = ImageTools::load($file->getRealPath());
            $paths[] = $p = "studio/{$project->merchant_id}/exports/".Str::uuid()."-{$i}.jpg";
            Storage::disk('public')->put($p, ImageTools::jpeg($img, 94));
        }
        Storage::disk('public')->delete($project->export_paths ?? []);
        $project->update(['export_paths' => $paths, 'status' => 'ready']);
        ActivityLogger::log('studio.export', $project);

        return $this->payload($project);
    }

    /**
     * Prépare la publication de ce visuel : réutilise le brouillon de la création s'il existe (jamais un nouveau
     * brouillon à chaque clic), sinon en crée un. Le texte de l'éditeur est repris tel quel, même vide.
     */
    public function publication(Request $request, StudioProject $project)
    {
        $data = $request->validate(['caption' => 'nullable|string|max:2200', 'hashtags' => 'nullable|string|max:2200']);
        abort_unless($project->export_paths, 422, 'Enregistrez d\'abord le visuel.');
        $mid = $project->merchant_id;
        $disk = Storage::disk('public');
        $draft = $project->publications()->where('status', 'draft')->latest('id')->first();
        if ($draft) { // anciennes copies de ce brouillon : remplacées
            $others = Publication::where('id', '<>', $draft->id)->get(['image_path', 'media_paths'])->flatMap(fn ($p) => $p->mediaPaths())->all();
            $disk->delete(array_diff($draft->mediaPaths(), $others));
        }
        $paths = [];
        foreach ($project->export_paths as $p) {
            $disk->copy($p, $paths[] = "publications/{$mid}/".Str::uuid().'.jpg');
        }
        $content = $project->content ?? [];
        $attrs = [
            'content_type' => $project->format === 'story' ? 'story' : 'post',
            'image_path' => $paths[0], 'media_paths' => count($paths) > 1 ? $paths : null,
            'video_path' => null, 'cover_path' => null, 'video_meta' => null,
            'caption' => $request->exists('caption') ? ($data['caption'] ?? null) : ($content['captions'][0] ?? null),
            'hashtags' => $request->exists('hashtags') ? ($data['hashtags'] ?? null) : (implode(' ', $content['hashtags'] ?? []) ?: null),
            'ai_generated' => $project->usesAi(),
        ];
        if ($draft) {
            $draft->update($attrs);
            $pub = $draft;
        } else {
            $connected = SocialAccount::where('status', 'connected')->pluck('platform')->unique()->values()->all();
            if ($project->format === 'story') {
                $connected = array_values(array_diff($connected, ['tiktok'])); // pas de stories sur TikTok
            }
            $pub = Publication::create($attrs + ['studio_project_id' => $project->id, 'platforms' => $connected ?: ['instagram'], 'status' => 'draft']);
            ActivityLogger::log('publication.create', $pub);
        }

        return response()->json($pub->fresh(), $draft ? 200 : 201);
    }

    // ---------------------------------------------------------------- Utilitaires
    private function expireStale(StudioProject $p): void
    {
        $p->assets()->whereIn('status', ['pending', 'processing', 'queued'])->where('updated_at', '<', now()->subMinutes(10))
            ->update(['status' => 'failed', 'message' => 'Création interrompue : relancez-la.']);
    }

    private function briefRules(): array
    {
        return [
            'brief' => 'nullable|array',
            'brief.language' => ['nullable', Rule::in(array_keys(MarketingCopyService::LANGUAGES))],
            'brief.slides_count' => 'nullable|integer|min:3|max:8',
            'brief.product_name' => 'nullable|string|max:120', 'brief.price' => 'nullable|string|max:40',
            'brief.offer' => 'nullable|string|max:160', 'brief.audience' => 'nullable|string|max:160',
            'brief.tone' => 'nullable|string|max:60', 'brief.cta' => 'nullable|string|max:60', 'brief.notes' => 'nullable|string|max:600',
        ];
    }

    private function cleanBrief(array $brief): ?array
    {
        $brief = array_filter(array_map(fn ($v) => is_string($v) ? trim($v) : $v, $brief), fn ($v) => $v !== null && $v !== '');

        return $brief ?: null;
    }

    private function payload(StudioProject $p): array
    {
        $this->expireStale($p);
        $p->loadMissing('product:id,name,sale_price');
        $v = '?v='.($p->updated_at?->timestamp ?? 0);
        $pub = $p->publications()->latest('id')->first(['id', 'status', 'platforms', 'scheduled_at', 'published_at']);
        $assets = $p->assets()->latest('id')->get()->map(fn (StudioAsset $a) => $a->only(['id', 'kind', 'prompt', 'provider', 'status', 'message', 'width', 'height', 'created_at'])
            + ['media' => $a->status === 'completed' ? "/studio/projects/{$p->id}/media/bg-{$a->id}" : null]);

        return $p->toArray() + [
            'assets' => $assets,
            'media' => ['source' => "/studio/projects/{$p->id}/media/source", 'cutout' => $p->cutout_path ? "/studio/projects/{$p->id}/media/cutout".$v : null,
                'exports' => array_map(fn ($i) => "/studio/projects/{$p->id}/media/export-{$i}".$v, array_keys($p->export_paths ?? []))],
            'publication' => $pub?->only(['id', 'status', 'platforms', 'scheduled_at', 'published_at']),
            'export_urls' => array_map(fn ($x) => asset('storage/'.$x), $p->export_paths ?? []),
            'size' => StudioProject::FORMATS[$p->format],
        ];
    }
}
