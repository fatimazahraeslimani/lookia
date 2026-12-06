<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class PurchaseDetail extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['merchant_id', 'purchase_id', 'product_id', 'quantity', 'unit_cost', 'line_total'];

    public $timestamps = false;
    protected $casts = ['quantity' => 'integer', 'unit_cost' => 'float', 'line_total' => 'float'];

    public function product()
    {
        return $this->belongsTo(Product::class)->withoutGlobalScopes();
    }
}
