<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class StockMovement extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['merchant_id', 'product_id', 'user_id', 'type', 'quantity', 'quantity_before', 'quantity_after', 'reason', 'sale_id', 'purchase_id'];

    protected $casts = ['quantity' => 'integer', 'quantity_before' => 'integer', 'quantity_after' => 'integer'];

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
