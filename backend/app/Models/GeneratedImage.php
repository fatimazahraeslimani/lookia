<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class GeneratedImage extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['product_id', 'personal_image_id', 'garment_path', 'category', 'quality', 'style', 'background', 'format', 'custom_background',
        'provider', 'provider_job_id', 'is_demo', 'status', 'stage', 'result_path', 'error_message', 'completed_at',
        'fill', 'original_path', 'original_width', 'original_height', 'source_width', 'source_height'];

    protected $casts = ['is_demo' => 'boolean', 'completed_at' => 'datetime', 'original_width' => 'integer', 'original_height' => 'integer',
        'source_width' => 'integer', 'source_height' => 'integer'];
    protected $appends = ['result_url', 'original_url', 'reformattable'];

    public function getResultUrlAttribute(): ?string
    {
        return $this->result_path ? asset("storage/{$this->result_path}") : null;
    }

    /** Sortie brute du modèle IA (sans mise au format), source de tous les formats. */
    public function getOriginalUrlAttribute(): ?string
    {
        return $this->original_path ? asset("storage/{$this->original_path}") : null;
    }

    /** Le format peut être changé sans nouvelle génération IA. */
    public function getReformattableAttribute(): bool
    {
        return $this->status === 'completed' && ! $this->is_demo
            && ($this->original_path || ($this->result_path && $this->format === 'original'));
    }

    /** Chemin de l'image source, sans mise au format (repli sur le résultat pour les anciennes générations). */
    public function sourcePath(): ?string
    {
        return $this->original_path ?: $this->result_path;
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    public function personalImage()
    {
        return $this->belongsTo(PersonalImage::class);
    }
}
