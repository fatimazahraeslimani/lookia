<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class SaleDetail extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['merchant_id', 'sale_id', 'product_id', 'quantity', 'returned_quantity', 'unit_price', 'unit_cost', 'line_total'];

    public $timestamps = false;
    protected $casts = ['quantity' => 'integer', 'returned_quantity' => 'integer', 'unit_price' => 'float', 'unit_cost' => 'float', 'line_total' => 'float'];

    public function product()
    {
        return $this->belongsTo(Product::class)->withoutGlobalScopes();
    }

    public function sale()
    {
        return $this->belongsTo(Sale::class);
    }
}
