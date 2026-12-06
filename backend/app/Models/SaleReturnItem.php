<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SaleReturnItem extends Model
{
    protected $fillable = ['sale_return_id', 'sale_detail_id', 'product_id', 'quantity', 'unit_price', 'line_total'];

    public $timestamps = false;

    protected $casts = ['quantity' => 'integer', 'unit_price' => 'float', 'line_total' => 'float'];

    public function product()
    {
        return $this->belongsTo(Product::class)->withoutGlobalScopes();
    }
}
