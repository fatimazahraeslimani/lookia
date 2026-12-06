<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class ProductImage extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['product_id', 'path', 'is_main'];

    protected $casts = ['is_main' => 'boolean'];
    protected $appends = ['url'];

    public function getUrlAttribute(): string
    {
        return asset("storage/{$this->path}");
    }
}
