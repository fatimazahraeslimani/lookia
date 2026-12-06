<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['category_id', 'supplier_id', 'sku', 'name', 'description', 'purchase_price',
        'sale_price', 'quantity', 'min_threshold', 'is_archived'];

    protected $casts = ['purchase_price' => 'float', 'sale_price' => 'float', 'quantity' => 'integer',
        'min_threshold' => 'integer', 'is_archived' => 'boolean'];

    protected $appends = ['stock_status', 'image_url'];

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }

    public function images()
    {
        return $this->hasMany(ProductImage::class)->orderByDesc('is_main');
    }

    public function variants()
    {
        return $this->hasMany(ProductVariant::class);
    }

    public function movements()
    {
        return $this->hasMany(StockMovement::class)->latest();
    }

    public function mainImage()
    {
        return $this->hasOne(ProductImage::class)->orderByDesc('is_main')->oldest('id');
    }

    /** ok | low | out */
    public function getStockStatusAttribute(): ?string
    {
        if (! array_key_exists('quantity', $this->attributes)) {
            return null;
        }
        if ($this->quantity <= 0) {
            return 'out';
        }

        return $this->quantity <= $this->min_threshold ? 'low' : 'ok';
    }

    public function getImageUrlAttribute(): ?string
    {
        $img = $this->relationLoaded('mainImage') ? $this->mainImage : null;

        return $img ? asset("storage/{$img->path}") : null;
    }

    public function scopeActive($q)
    {
        return $q->where('is_archived', false);
    }

    public function scopeLowStock($q)
    {
        return $q->active()->whereColumn('quantity', '<=', 'min_threshold')->where('quantity', '>', 0);
    }

    public function scopeOutOfStock($q)
    {
        return $q->active()->where('quantity', '<=', 0);
    }
}
