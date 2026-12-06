<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

/** Retour d'articles d'une vente (remis en stock), avec remboursement ou avoir éventuel. */
class SaleReturn extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['merchant_id', 'sale_id', 'reference', 'return_amount', 'refund_amount', 'refund_method', 'reason', 'created_by'];

    protected $casts = ['return_amount' => 'float', 'refund_amount' => 'float'];

    public function sale()
    {
        return $this->belongsTo(Sale::class);
    }

    public function items()
    {
        return $this->hasMany(SaleReturnItem::class);
    }

    public function author()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
