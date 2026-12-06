<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class ProductVariant extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['product_id', 'size', 'color', 'model', 'sku', 'quantity'];

    protected $casts = ['quantity' => 'integer'];

}
