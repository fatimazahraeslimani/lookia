<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\PublishPublication;
use App\Models\BrandKit;
use App\Models\GeneratedImage;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\Publication;
use App\Models\StudioProject;
use App\Services\ActivityLogger;
use App\Services\CaptionService;
use App\Services\ImageTools;
use App\Services\Social\Mp4Probe;
use App\Services\Social\PlatformRules;
use App\Services\Social\PublicationService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Publications multi-réseaux : liste par onglets (à traiter, programmées, publiées, brouillons), création et
 * modification (médias choisis parmi les produits, créations du Studio, essayages IA ou fichiers envoyés),
 * envoi en arrière-plan sans doublon, confirmation manuelle par réseau, duplication, statistiques.
 */
class PublicationController extends Controller
{
    public function index(Request $request)
    {
        $tab = $request->tab;
        $q = Publication::with(['generatedImage:id,product_id,result_path,is_demo', 'studioProject:id,title'])
            ->when($tab && isset(Publication::TABS[$tab]), fn ($w) => $w->tab($tab))
            ->when($request->status, fn ($w, $s) => $w->where('status', $s))
            ->when($request->platform, fn ($w, $p) => $w->whereJsonContains('platforms', $p))
            ->when($request->q, fn ($w, $s) => $w->where(fn ($x) => $x->where('caption', 'like', "%{$s}%")->orWhere('hashtags', 'like', "%{$s}%")))
            ->when($request->from, fn ($w, $d) => $w->where(fn ($x) => $x->where('scheduled_at', '>=', $d)->orWhere('published_at', '>=', $d)))
            ->when($request->to, fn ($w, $d) => $w->where(fn ($x) => $x->where('scheduled_at', '<=', $d)->orWhere('published_at', '<=', $d)));

        match ($tab) {
            'scheduled' => $q->orderByRaw('scheduled_at IS NULL')->orderBy('scheduled_at'),
            'published' => $q->orderByDesc('published_at'),
            'todo', 'drafts' => $q->latest('updated_at'),
            default => $q->latest(),
        };

        return $q->paginate(min((int) $request->per_page ?: 20, 200));
    }

    /** Compteurs des onglets (et badge du menu). */
    public function summary()
    {
        $out = [];
        foreach (array_keys(Publication::TABS) as $tab) {
            $out[$tab] = Publication::query()->tab($tab)->count();
        }

        return $out;
    }

    /** Médias disponibles pour une publication : photos produits, créations du Studio, essayages IA. */
    public function sources(Request $request)
    {
        $request->validate(['kind' => 'required|in:products,studio,tryon', 'q' => 'nullable|string|max:100']);
        $s = $request->q;

        return match ($request->kind) {
            'products' => ProductImage::query()->join('products', 'products.id', '=', 'product_images.product_id')
                ->where('products.is_archived', false)
                ->when($s, fn ($w) => $w->where(fn ($x) => $x->where('products.name', 'like', "%{$s}%")->orWhere('products.sku', 'like', "%{$s}%")))
                ->orderByDesc('product_images.is_main')->orderByDesc('products.updated_at')
                ->select('product_images.id', 'product_images.path', 'product_images.product_id', 'products.name', 'products.sale_price')
                ->paginate(24)->through(fn ($i) => ['source' => 'product_image', 'id' => $i->id, 'url' => asset("storage/{$i->path}"),
                    'label' => $i->name, 'product_id' => $i->product_id]),
            'studio' => StudioProject::query()->whereNotNull('export_paths')->when($s, fn ($w) => $w->where('title', 'like', "%{$s}%"))
                ->latest('updated_at')->paginate(24)->through(fn (StudioProject $p) => ['source' => 'studio', 'id' => $p->id,
                    'url' => $p->preview_url, 'label' => $p->title, 'format' => $p->format, 'count' => $p->exports_count, 'product_id' => $p->product_id]),
            'tryon' => GeneratedImage::with('product:id,name')->where('status', 'completed')->where('is_demo', false)
                ->when($s, fn ($w) => $w->whereHas('product', fn ($p) => $p->where('name', 'like', "%{$s}%")))
                ->latest()->paginate(24)->through(fn (GeneratedImage $g) => ['source' => 'generated', 'id' => $g->id,
                    'url' => asset("storage/{$g->result_path}"), 'label' => $g->product?->name ?? 'Essayage IA', 'product_id' => $g->product_id]),
        };
    }

    public function show(Publication $publication)
    {
        return $publication->load(['generatedImage', 'studioProject:id,title']);
    }

    public function store(Request $request)
    {
        $pub = new Publication(['content_type' => 'post', 'status' => 'draft']);
        $pub->fill($this->validated($request, $pub));
        $this->guardSchedule($pub);
        $pub->save();
        ActivityLogger::log('publication.create', $pub);

        return response()->json($pub->fresh(), 201);
    }

    public function update(Request $request, Publication $publication)
    {
        abort_if($publication->status === 'published', 422, 'Cette publication est déjà en ligne sur tous les réseaux choisis : dupliquez-la pour en faire une nouvelle.');
        abort_if($publication->status === 'publishing', 409, 'Publication en cours d\'envoi : patientez quelques instants.');
        $publication->fill($this->validated($request, $publication));
        $this->guardSchedule($publication);
        $publication->save();

        return $publication->fresh();
    }

    public function destroy(Publication $publication)
    {
        abort_if($publication->status === 'publishing', 409, 'Publication en cours d\'envoi : patientez avant de la supprimer.');
        $publication->delete();

        return response()->noContent();
    }

    public function duplicate(Publication $publication)
    {
        $copy = $publication->replicate(['platform_status', 'external_ids', 'published_at', 'scheduled_at', 'locked_at', 'error_message',
            'views_count', 'likes_count', 'comments_count', 'shares_count']);
        $copy->status = 'draft';
        $copy->save();
        ActivityLogger::log('publication.duplicate', $copy);

        return response()->json($copy->fresh(), 201);
    }

    /** Envoi immédiat, en arrière-plan : réponse tout de suite, suivi par la liste (statut « Publication… »). */
    public function publishNow(Publication $publication)
    {
        abort_if($publication->status === 'published', 422, 'Déjà en ligne sur tous les réseaux choisis.');
        abort_if($publication->status === 'publishing', 409, 'Publication déjà en cours d\'envoi.');
        $this->assertPublishable($publication);
        abort_unless(PublicationService::claim($publication->id), 409, 'Publication déjà en cours d\'envoi.');
        PublishPublication::dispatch($publication->id);
        ActivityLogger::log('publication.publish', $publication);

        return $publication->fresh();
    }

    /** Actualise l'état des réseaux en cours de traitement (vidéos, conteneurs Instagram, TikTok). */
    public function sync(Publication $publication, PublicationService $service)
    {
        return $service->sync($publication);
    }

    /** Le commerçant confirme avoir publié lui-même, réseau par réseau. */
    public function markPublished(Request $request, Publication $publication, PublicationService $service)
    {
        abort_unless(in_array($publication->status, ['manual_required', 'partial', 'failed'], true), 422,
            'Seule une publication à traiter peut être confirmée manuellement.');
        $data = $request->validate(['platforms' => 'nullable|array', 'platforms.*' => Rule::in($publication->platforms)]);
        $states = $publication->platform_status ?? [];
        foreach ($data['platforms'] ?? $publication->platforms as $p) {
            if (! in_array($states[$p]['state'] ?? null, [...PublicationService::DONE, 'processing'], true)) {
                $states[$p] = ['state' => 'published_manually', 'at' => now()->toIso8601String()];
            }
        }
        ActivityLogger::log('publication.manual', $publication);

        return $service->finalize($publication, $states, $publication->status);
    }

    /** Téléchargement d'un média (publication manuelle depuis l'app du réseau) : images puis vidéo. */
    public function download(Publication $publication, int $index)
    {
        $files = array_values(array_filter([...$publication->mediaPaths(), $publication->video_path]));
        $path = $files[$index] ?? null;
        abort_unless($path && Storage::disk('public')->exists($path), 404, 'Média introuvable.');
        $ext = pathinfo($path, PATHINFO_EXTENSION);

        return response()->download(Storage::disk('public')->path($path), 'lookia-'.$publication->id.'-'.($index + 1).'.'.$ext);
    }

    public function refreshStats(Publication $publication, PublicationService $service)
    {
        return $service->refreshInsights($publication);
    }

    public function suggest(Request $request, CaptionService $captions)
    {
        @set_time_limit(240); // appel IA (fournisseur gratuit parfois lent)
        $mid = $request->user()->merchantId();
        $request->validate(['product_id' => ['nullable', Rule::exists('products', 'id')->where('merchant_id', $mid)],
            'generated_image_id' => ['nullable', Rule::exists('generated_images', 'id')->where('merchant_id', $mid)]]);
        $gen = $request->generated_image_id ? GeneratedImage::find($request->generated_image_id) : null;
        $productId = $request->product_id ?: $gen?->product_id;
        $product = $productId ? Product::with('category')->find($productId) : null;
        $owner = $request->user()->owner ?? $request->user();
        $image = $gen?->result_path ? Storage::disk('public')->path($gen->result_path) : null;

        return $captions->suggest($product, $owner->shop_name ?: 'LOOKIA', $owner->currency ?: 'DH', $image,
            BrandKit::where('merchant_id', $mid)->first());
    }

    // ------------------------------------------------------------------ Validation et médias

    private function validated(Request $r, Publication $current): array
    {
        $mid = $r->user()->merchantId();
        $data = $r->validate([
            'content_type' => 'nullable|in:'.implode(',', Publication::TYPES),
            'generated_image_id' => ['nullable', Rule::exists('generated_images', 'id')->where('merchant_id', $mid)->where('status', 'completed')],
            'studio_project_id' => ['nullable', Rule::exists('studio_projects', 'id')->where('merchant_id', $mid)],
            'image' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:20480',
            'media' => 'nullable|array|max:35',
            'media.*.source' => 'required|in:product_image,generated,studio,upload,existing',
            'media.*.id' => 'nullable|integer',
            'media.*.path' => 'nullable|string|max:255',
            'video_path' => 'nullable|string|max:255',
            'cover_path' => 'nullable|string|max:255',
            'caption' => 'nullable|string|max:2200',
            'hashtags' => 'nullable|string|max:2200',
            'platforms' => 'required|array|min:1',
            'platforms.*' => 'in:instagram,facebook,tiktok',
            'scheduled_at' => 'nullable|date',
            'platform_options' => 'nullable|array',
            'platform_options.account_ids' => 'nullable|array',
            'platform_options.account_ids.*' => ['nullable', 'integer', Rule::exists('social_accounts', 'id')->where('merchant_id', $mid)],
            'platform_options.captions' => 'nullable|array',
            'platform_options.captions.*' => 'nullable|string|max:4000',
            // TikTok (Content Sharing Guidelines : aucun choix par défaut)
            'platform_options.tiktok' => 'nullable|array',
            'platform_options.tiktok.post_mode' => 'nullable|in:DIRECT_POST,MEDIA_UPLOAD',
            'platform_options.tiktok.privacy_level' => 'nullable|required_if:platform_options.tiktok.post_mode,DIRECT_POST|in:'.implode(',', \App\Services\Social\TikTokPublisher::PRIVACY),
            'platform_options.tiktok.title' => 'nullable|string|max:90',
            'platform_options.tiktok.allow_comment' => 'nullable|boolean',
            'platform_options.tiktok.allow_duet' => 'nullable|boolean',
            'platform_options.tiktok.allow_stitch' => 'nullable|boolean',
            'platform_options.tiktok.auto_add_music' => 'nullable|boolean',
            'platform_options.tiktok.commercial' => 'nullable|boolean',
            'platform_options.tiktok.brand_organic_toggle' => 'nullable|boolean',
            'platform_options.tiktok.brand_content_toggle' => 'nullable|boolean',
        ], [
            'platform_options.tiktok.privacy_level.required_if' => 'Choisissez qui peut voir la publication TikTok.',
            'platforms.required' => 'Choisissez au moins un réseau.',
        ]);

        $tt = $data['platform_options']['tiktok'] ?? [];
        if (in_array('tiktok', $data['platforms'], true) && ! empty($tt['commercial'])
            && empty($tt['brand_organic_toggle']) && empty($tt['brand_content_toggle'])) {
            throw ValidationException::withMessages(['platform_options.tiktok.commercial' => 'Contenu commercial TikTok : indiquez « Votre marque » et/ou « Contenu de marque ».']);
        }
        if (! empty($tt['brand_content_toggle']) && ($tt['privacy_level'] ?? null) === 'SELF_ONLY') {
            throw ValidationException::withMessages(['platform_options.tiktok.privacy_level' => 'Un contenu de marque ne peut pas être privé sur TikTok.']);
        }

        // Date : comprise avec son fuseau (ex. +01:00) puis enregistrée en UTC ; vide = déprogrammée
        if (array_key_exists('scheduled_at', $data)) {
            $data['scheduled_at'] = $data['scheduled_at'] ? Carbon::parse($data['scheduled_at'])->utc() : null;
            if ($data['scheduled_at'] && $data['scheduled_at']->lt(now()->addMinute())) {
                throw ValidationException::withMessages(['scheduled_at' => 'Choisissez une date et une heure à venir.']);
            }
        }

        $type = $data['content_type'] ?? $current->content_type ?? 'post';
        $data['content_type'] = $type;
        $ai = null;

        if ($r->hasFile('image')) {
            $path = "publications/{$mid}/".Str::uuid().'.jpg';
            Storage::disk('public')->put($path, ImageTools::normalizedJpeg($r->file('image')->getRealPath(), 1920));
            [$data['image_path'], $data['media_paths'], $data['generated_image_id'], $ai] = [$path, null, null, false];
        } elseif (array_key_exists('media', $data)) {
            [$paths, $ai, $genId, $studioId] = $this->resolveMedia($data['media'] ?? [], $mid, $current);
            $data['image_path'] = $paths[0] ?? null;
            $data['media_paths'] = count($paths) > 1 ? $paths : null;
            $data['generated_image_id'] = $genId;
            if ($studioId) {
                $data['studio_project_id'] = $studioId;
            }
        } elseif (! empty($data['generated_image_id'])) { // ancien format (essayage IA)
            $data['image_path'] = GeneratedImage::find($data['generated_image_id'])->result_path;
            $data['media_paths'] = null;
            $ai = true;
        }
        unset($data['image'], $data['media']);

        if ($type === 'post') {
            $data['video_path'] = $data['cover_path'] = $data['video_meta'] = null;
        } elseif (array_key_exists('video_path', $data)) {
            if ($data['video_path']) {
                $file = $this->ownedPath($data['video_path'], $mid, ['mp4', 'mov'], 'video_path');
                $probe = Mp4Probe::probe($file) ?? throw ValidationException::withMessages(['video_path' => 'Vidéo illisible : envoyez un fichier MP4 ou MOV.']);
                $data['video_meta'] = $probe + ['size' => filesize($file)];
                if ($type === 'video') {
                    $data['media_paths'] = null;
                }
            } else {
                $data['video_meta'] = null;
            }
        }
        if (! empty($data['cover_path'])) {
            $this->ownedPath($data['cover_path'], $mid, ['jpg'], 'cover_path');
            if ($type === 'video' && empty($data['image_path'])) {
                $data['image_path'] = null; // la miniature des listes vient de cover_path
            }
        }
        if ($ai !== null) {
            $data['ai_generated'] = $ai;
        }

        $data['platforms'] = array_values(array_unique($data['platforms']));
        $scheduled = array_key_exists('scheduled_at', $data) ? $data['scheduled_at'] : $current->scheduled_at;
        $data['status'] = $scheduled ? 'scheduled' : 'draft';

        return $data;
    }

    /** Résout les médias choisis en fichiers JPEG propres à la publication. */
    private function resolveMedia(array $items, int $mid, Publication $current): array
    {
        $disk = Storage::disk('public');
        $paths = [];
        $ai = false;
        $genId = null;
        $studioId = null;
        $copy = function (string $from) use ($disk, $mid) {
            abort_unless($disk->exists($from), 422, 'Une des images n\'existe plus : choisissez-la de nouveau.');
            $to = "publications/{$mid}/".Str::uuid().'.jpg';
            $disk->put($to, ImageTools::normalizedJpeg($disk->path($from), 1920));

            return $to;
        };
        foreach ($items as $i => $m) {
            switch ($m['source']) {
                case 'existing':
                    $known = [...$current->mediaPaths(), $current->image_path];
                    abort_unless(in_array($m['path'] ?? null, $known, true), 422, 'Image inconnue pour cette publication.');
                    $paths[] = $m['path'];
                    $ai = $ai || (bool) $current->ai_generated;
                    break;
                case 'upload':
                    $this->ownedPath($m['path'] ?? '', $mid, ['jpg'], "media.{$i}");
                    $paths[] = $m['path'];
                    break;
                case 'product_image':
                    $img = ProductImage::find($m['id'] ?? 0) ?? abort(422, 'Photo de produit introuvable.');
                    $paths[] = $copy($img->path);
                    break;
                case 'generated':
                    $g = GeneratedImage::where('status', 'completed')->find($m['id'] ?? 0) ?? abort(422, 'Essayage IA introuvable.');
                    $paths[] = $copy($g->result_path);
                    [$ai, $genId] = [true, $genId ?? $g->id];
                    break;
                case 'studio':
                    $p = StudioProject::find($m['id'] ?? 0) ?? abort(422, 'Création introuvable.');
                    abort_unless($p->export_paths, 422, 'Cette création n\'a pas encore été enregistrée en image : ouvrez-la dans « Créer » puis « Publier ».');
                    foreach ($p->export_paths as $e) {
                        $paths[] = $copy($e);
                    }
                    $ai = $ai || $p->usesAi();
                    $studioId = $p->id;
                    break;
            }
        }

        return [array_slice($paths, 0, 35), $ai, $genId, $studioId];
    }

    /** Fichier envoyé par ce commerçant (dossier publications/{id}/), de l'extension attendue. */
    private function ownedPath(string $path, int $mid, array $ext, string $field): string
    {
        $ok = preg_match('#^publications/'.$mid.'/[A-Za-z0-9-]+\.('.implode('|', $ext).')$#', $path) && Storage::disk('public')->exists($path);
        if (! $ok) {
            throw ValidationException::withMessages([$field => 'Fichier introuvable : envoyez-le de nouveau.']);
        }

        return Storage::disk('public')->path($path);
    }

    /** Une publication programmée doit être prête : mêmes contrôles que pour une publication immédiate. */
    private function guardSchedule(Publication $pub): void
    {
        if ($pub->status === 'scheduled') {
            $this->assertPublishable($pub);
        }
    }

    private function assertPublishable(Publication $pub): void
    {
        $errors = [];
        foreach ($pub->platforms as $p) {
            if ($problems = PlatformRules::problems($pub, $p)) {
                $errors["platforms.{$p}"] = PublicationService::NAMES[$p].' : '.implode(' ', $problems);
            }
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }
    }
}
