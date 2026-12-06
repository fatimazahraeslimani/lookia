<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

/** Encaissement (montant positif) ou remboursement (montant négatif) d'une vente. */
class SalePayment extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['merchant_id', 'sale_id', 'customer_id', 'amount', 'method', 'note', 'paid_at', 'created_by'];

    protected $casts = ['amount' => 'float', 'paid_at' => 'datetime'];

    public function sale()
    {
        return $this->belongsTo(Sale::class);
    }

    public function author()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
