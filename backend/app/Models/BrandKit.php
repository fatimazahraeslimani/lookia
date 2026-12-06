<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class BrandKit extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['brand_name', 'handle', 'logo_path', 'colors', 'heading_font', 'body_font', 'font_path', 'tone', 'language'];

    protected $casts = ['colors' => 'array'];

    protected $hidden = ['logo_path', 'font_path'];

    protected $appends = ['has_logo', 'has_font'];

    public function getHasLogoAttribute(): bool
    {
        return (bool) $this->logo_path;
    }

    public function getHasFontAttribute(): bool
    {
        return (bool) $this->font_path;
    }
}
