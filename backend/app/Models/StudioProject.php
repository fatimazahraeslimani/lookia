<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class StudioProject extends Model
{
    use BelongsToMerchant;

    public const FORMATS = ['post' => [1080, 1350], 'square' => [1080, 1080], 'story' => [1080, 1920], 'carousel' => [1080, 1350]];

    protected $fillable = ['user_id', 'title', 'format', 'source_type', 'product_id', 'generated_image_id', 'source_path', 'cutout_path',
        'brief', 'content', 'design', 'export_paths', 'status'];

    protected $casts = ['brief' => 'array', 'content' => 'array', 'design' => 'array', 'export_paths' => 'array'];

    protected $hidden = ['source_path', 'cutout_path', 'export_paths'];

    protected $appends = ['has_cutout', 'exports_count', 'preview_url'];

    public function getHasCutoutAttribute(): bool
    {
        return (bool) $this->cutout_path;
    }

    public function getExportsCountAttribute(): int
    {
        return count($this->export_paths ?? []);
    }

    /** Miniature : premier visuel exporté, sinon l'image source. */
    public function getPreviewUrlAttribute(): ?string
    {
        $path = ($this->export_paths ?? [])[0] ?? $this->source_path;

        return $path ? asset('storage/'.$path) : null;
    }

    public function assets()
    {
        return $this->hasMany(StudioAsset::class);
    }

    /** Visuel contenant une image générée par IA (essayage IA ou fond IA) : étiqueté comme tel sur TikTok. */
    public function usesAi(): bool
    {
        return $this->source_type === 'tryon' || ($this->design['background']['mode'] ?? null) === 'ai';
    }

    public function publications()
    {
        return $this->hasMany(Publication::class);
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    public function generatedImage()
    {
        return $this->belongsTo(GeneratedImage::class);
    }

    /** Supprime les fichiers propres au projet (jamais ceux des essayages ou produits d'origine). */
    public function deleteFiles(): void
    {
        $disk = Storage::disk('public');
        $disk->delete(array_filter([$this->source_path, $this->cutout_path, ...($this->export_paths ?? []),
            ...$this->assets()->pluck('path')->filter()->all()]));
    }
}
