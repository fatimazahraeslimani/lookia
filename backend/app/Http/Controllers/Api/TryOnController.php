<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\GenerateTryOnImage;
use App\Models\GeneratedImage;
use App\Models\PersonalImage;
use App\Models\Product;
use App\Models\Setting;
use App\Services\ActivityLogger;
use App\Services\TryOn\TryOnFormatter;
use App\Services\TryOn\TryOnManager;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TryOnController extends Controller
{
    /** Limite quotidienne d'utilisation (maîtrise des coûts), réglable par l'administrateur. */
    private function limit(): int
    {
        return (int) Setting::get('max_daily_generations', 50);
    }

    public function config()
    {
        $s = TryOnManager::status();

        return ['configured' => $s['configured'], 'provider' => $s['driver'], 'provider_label' => $s['label'],
            'missing' => $s['missing'], 'daily_limit' => $this->limit(),
            'used_today' => GeneratedImage::whereDate('created_at', today())->count()];
    }

    /** Catégorie de vêtement déduite de la catégorie / du nom du produit (modifiable par l'utilisateur). */
    public static function guessCategory(?Product $product): string
    {
        if (! $product) {
            return 'auto';
        }
        $text = mb_strtolower(($product->category?->name ?? '').' '.$product->name);

        return match (true) {
            (bool) preg_match('/robe|combinaison|jumpsuit|dress|abaya|caftan|djellaba|kaftan/u', $text) => 'one-pieces',
            (bool) preg_match('/pantalon|jean|jupe|short|legging|jogging|skirt|trouser|bas\b/u', $text) => 'bottoms',
            (bool) preg_match('/chemise|t-shirt|tshirt|pull|sweat|veste|blouson|manteau|top|hoodie|gilet|blouse|polo|haut/u', $text) => 'tops',
            default => 'auto',
        };
    }

    // ---- Photos de personnes (disque privé, consentement obligatoire)
    public function personalIndex()
    {
        return PersonalImage::latest()->get()->map(fn ($p) => $p->toArray() + ['url' => url("/api/tryon/personal/{$p->id}/file")]);
    }

    public function personalStore(Request $request)
    {
        $data = $request->validate([
            'photo' => 'required|image|mimes:jpg,jpeg,png,webp|max:8192|dimensions:min_width=256,min_height=256',
            'label' => 'nullable|string|max:120',
            'consent' => 'accepted',
        ], ['consent.accepted' => 'Le consentement de la personne photographiée est obligatoire.',
            'photo.dimensions' => 'La photo doit mesurer au moins 256×256 px.']);
        $file = $request->file('photo');
        $mid = $request->user()->merchantId();
        $img = PersonalImage::create([
            'label' => $data['label'] ?? null, 'path' => $file->store("personal/{$mid}", 'local'),
            'mime_type' => $file->getMimeType(), 'file_size' => $file->getSize(),
            'consent_given' => true, 'consent_given_at' => now(),
        ]);
        ActivityLogger::log('personal_image.upload', $img);

        return response()->json($img->toArray() + ['url' => url("/api/tryon/personal/{$img->id}/file")], 201);
    }

    public function personalFile(PersonalImage $personalImage)
    {
        return response()->file(Storage::disk('local')->path($personalImage->path), ['Cache-Control' => 'private, max-age=3600']);
    }

    /** Suppression de la photo personnelle ET des contenus générés associés (politique de conservation). */
    public function personalDestroy(PersonalImage $personalImage)
    {
        foreach (GeneratedImage::where('personal_image_id', $personalImage->id)->get() as $g) {
            $this->deleteGenerated($g);
        }
        Storage::disk('local')->delete($personalImage->path);
        ActivityLogger::log('personal_image.delete', $personalImage);
        $personalImage->delete();

        return response()->noContent();
    }

    // ---- Générations
    public function index(Request $request)
    {
        return GeneratedImage::with(['product:id,name,sku', 'personalImage:id,label'])
            ->when($request->product_id, fn ($q, $p) => $q->where('product_id', $p))
            ->when($request->status, fn ($q, $s) => $q->where('status', $s))
            ->latest()->paginate(min((int) $request->per_page ?: 24, 100));
    }

    public function show(GeneratedImage $generation)
    {
        return $generation->load(['product:id,name,sku', 'personalImage:id,label']);
    }

    private const FORMATS = 'original,square,portrait,vertical,landscape';
    private const CATEGORIES = 'auto,tops,bottoms,one-pieces';
    private const QUALITIES = 'performance,balanced,quality';
    private const FILLS = 'blur,solid';

    private function ensureAvailable(): void
    {
        if (! TryOnManager::status()['configured']) {
            abort(response()->json(['message' => "L'essayage virtuel IA n'est pas encore activé sur ce serveur. L'administrateur doit configurer un fournisseur IA (".implode(', ', TryOnManager::status()['missing']).').'], 503));
        }
        if (GeneratedImage::whereDate('created_at', today())->count() >= $this->limit()) {
            throw ValidationException::withMessages(['limit' => 'Limite quotidienne de générations atteinte ('.$this->limit().').']);
        }
    }

    public function store(Request $request)
    {
        $mid = $request->user()->merchantId();
        $data = $request->validate([
            'personal_image_id' => ['required', Rule::exists('personal_images', 'id')->where('merchant_id', $mid)->where('consent_given', 1)],
            'product_id' => ['nullable', 'required_without:garment', Rule::exists('products', 'id')->where('merchant_id', $mid)],
            'garment' => 'nullable|required_without:product_id|image|mimes:jpg,jpeg,png,webp|max:8192|dimensions:min_width=256,min_height=256',
            'category' => 'nullable|in:'.self::CATEGORIES,
            'quality' => 'nullable|in:'.self::QUALITIES,
            'format' => 'nullable|in:'.self::FORMATS,
            'fill' => 'nullable|in:'.self::FILLS,
        ], ['personal_image_id.exists' => 'Photo introuvable ou sans consentement enregistré.',
            'garment.dimensions' => "L'image du vêtement doit mesurer au moins 256×256 px."]);
        $this->ensureAvailable();

        $product = null;
        if ($request->hasFile('garment')) {
            $garment = $request->file('garment')->store("garments/{$mid}", 'public');
            $data['product_id'] = null;
        } else {
            $product = Product::with(['mainImage', 'category'])->findOrFail($data['product_id']);
            if (! $product->mainImage) {
                throw ValidationException::withMessages(['product_id' => "Ce produit n'a pas de photo. Ajoutez-en une ou importez une image."]);
            }
            $garment = $product->mainImage->path;
        }

        $gen = GeneratedImage::create([
            'personal_image_id' => $data['personal_image_id'], 'product_id' => $data['product_id'] ?? null,
            'category' => ($data['category'] ?? 'auto') === 'auto' ? self::guessCategory($product) : $data['category'],
            'quality' => $data['quality'] ?? 'balanced', 'format' => $data['format'] ?? 'original',
            'fill' => $data['fill'] ?? 'blur', 'garment_path' => $garment, 'status' => 'pending', 'is_demo' => false,
            'provider' => TryOnManager::status()['driver'],
        ]);
        ActivityLogger::log('generation.create', $gen);
        GenerateTryOnImage::dispatch($gen->id);

        return response()->json($gen->fresh(['product:id,name,sku', 'personalImage:id,label']), 202);
    }

    public function retry(Request $request, GeneratedImage $generation)
    {
        $data = $request->validate([
            'category' => 'nullable|in:'.self::CATEGORIES,
            'quality' => 'nullable|in:'.self::QUALITIES,
            'format' => 'nullable|in:'.self::FORMATS,
            'fill' => 'nullable|in:'.self::FILLS,
        ]);
        $this->ensureAvailable();
        abort_unless($generation->personal_image_id && PersonalImage::whereKey($generation->personal_image_id)->exists(), 422,
            'La photo de la personne a été supprimée : relance impossible.');
        $new = $generation->replicate(['result_path', 'error_message', 'completed_at', 'provider_job_id', 'stage',
            'original_path', 'original_width', 'original_height', 'source_width', 'source_height']);
        $new->fill(array_filter($data) + ['status' => 'pending', 'is_demo' => false])->save();
        GenerateTryOnImage::dispatch($new->id);

        return response()->json($new->fresh(['product:id,name,sku', 'personalImage:id,label']), 202);
    }

    /**
     * Change le format d'un essayage terminé par post-traitement de l'image déjà générée.
     * Aucun appel au fournisseur IA, aucune tâche en file, aucun impact sur le quota quotidien.
     */
    public function reformat(Request $request, GeneratedImage $generation)
    {
        $data = $request->validate(['format' => 'required|in:'.self::FORMATS, 'fill' => 'nullable|in:'.self::FILLS]);
        abort_unless($generation->reformattable, 422,
            'Cette ancienne génération ne conserve pas son image d\'origine : relancez-la pour changer de format.');
        $fill = $data['fill'] ?? $generation->fill ?? 'blur';
        if ($data['format'] === $generation->format && $fill === $generation->fill && $generation->original_path) {
            return $generation->load(['product:id,name,sku', 'personalImage:id,label']);
        }
        // Ancienne génération au format "original" : son résultat devient l'image source
        if (! $generation->original_path) {
            [$w, $h] = @getimagesize(Storage::disk('public')->path($generation->result_path)) ?: [null, null];
            $generation->update(['original_path' => $generation->result_path, 'original_width' => $w, 'original_height' => $h]);
        }
        $previous = $generation->result_path;
        $rel = TryOnFormatter::store($generation, $data['format'], $fill);
        $generation->update(['format' => $data['format'], 'fill' => $fill, 'result_path' => $rel]);
        if ($previous !== $generation->original_path) {
            TryOnFormatter::deleteIfUnreferenced($previous, $generation->id);
        }
        ActivityLogger::log('generation.reformat', $generation);

        return $generation->load(['product:id,name,sku', 'personalImage:id,label']);
    }

    /** Téléchargement du résultat ; ?format= et ?fill= produisent un autre format à la volée, sans l'enregistrer. */
    public function download(Request $request, GeneratedImage $generation)
    {
        abort_unless($generation->result_path, 404);
        $data = $request->validate(['format' => 'nullable|in:'.self::FORMATS, 'fill' => 'nullable|in:'.self::FILLS]);
        $format = $data['format'] ?? $generation->format;
        $fill = $data['fill'] ?? $generation->fill ?? 'blur';
        $name = "lookia-{$generation->id}".($format !== 'original' ? "-{$format}" : '').'.jpg';
        if (($format === $generation->format && $fill === $generation->fill) || ! $generation->reformattable) {
            return Storage::disk('public')->download($generation->result_path, $name);
        }

        return response(TryOnFormatter::render($generation, $format, $fill), 200, [
            'Content-Type' => 'image/jpeg', 'Content-Disposition' => 'attachment; filename="'.$name.'"']);
    }

    public function destroy(GeneratedImage $generation)
    {
        $this->deleteGenerated($generation);

        return response()->noContent();
    }

    private function deleteGenerated(GeneratedImage $g): void
    {
        // Les fichiers encore utilisés par une publication sont conservés
        TryOnFormatter::deleteIfUnreferenced($g->result_path, $g->id);
        if ($g->original_path !== $g->result_path) {
            TryOnFormatter::deleteIfUnreferenced($g->original_path, $g->id);
        }
        if (str_starts_with($g->garment_path, 'garments/')) {
            Storage::disk('public')->delete($g->garment_path);
        }
        $g->delete();
    }
}
