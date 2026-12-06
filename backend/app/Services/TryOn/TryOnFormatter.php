<?php

namespace App\Services\TryOn;

use App\Models\GeneratedImage;
use App\Models\Publication;
use App\Services\ImageTools;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Mise au format des essayages IA par post-traitement uniquement :
 * l'image générée une seule fois (original_path) est la source de tous les formats.
 * Aucun appel au fournisseur IA n'est fait ici.
 */
class TryOnFormatter
{
    public const FORMATS = ['original', 'square', 'portrait', 'vertical', 'landscape'];

    /** Rendu JPEG du format demandé, à partir de l'image source de la génération. */
    public static function render(GeneratedImage $g, string $format, string $fill): string
    {
        $path = $g->sourcePath();
        abort_unless($path && Storage::disk('public')->exists($path), 404, 'Image générée introuvable.');
        $ratio = $g->source_width && $g->source_height ? $g->source_width / $g->source_height : null;
        $img = ImageTools::render(ImageTools::load(Storage::disk('public')->path($path)), $format, $fill, $ratio);

        return ImageTools::jpeg($img, 92);
    }

    /** Enregistre un nouveau rendu et retourne son chemin public. */
    public static function store(GeneratedImage $g, string $format, string $fill): string
    {
        $rel = 'generated/'.$g->merchant_id.'/'.Str::uuid().'.jpg';
        Storage::disk('public')->put($rel, self::render($g, $format, $fill));

        return $rel;
    }

    /**
     * Un fichier peut être partagé avec une publication (image_path, carrousel) ou servir d'original
     * à une autre génération : on ne le supprime que s'il n'est plus référencé ailleurs.
     */
    public static function isReferenced(string $path, ?int $exceptGenerationId = null): bool
    {
        // Les noms de fichiers sont des UUID : la recherche du nom suffit dans le JSON du carrousel
        return Publication::withoutGlobalScopes()->where('image_path', $path)->orWhere('media_paths', 'like', '%'.basename($path).'%')->exists()
            || GeneratedImage::withoutGlobalScopes()->when($exceptGenerationId, fn ($q, $id) => $q->whereKeyNot($id))
                ->where(fn ($q) => $q->where('result_path', $path)->orWhere('original_path', $path))->exists();
    }

    public static function deleteIfUnreferenced(?string $path, ?int $exceptGenerationId = null): void
    {
        if ($path && ! self::isReferenced($path, $exceptGenerationId)) {
            Storage::disk('public')->delete($path);
        }
    }
}
