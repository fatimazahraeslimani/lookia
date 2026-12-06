<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class Sale extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['customer_id', 'created_by', 'reference', 'sale_date', 'subtotal', 'discount_type', 'discount_value', 'discount_amount',
        'total_amount', 'paid_amount', 'returned_amount', 'payment_method', 'cash_received', 'change_given', 'status', 'notes'];

    protected $casts = ['sale_date' => 'datetime', 'subtotal' => 'float', 'discount_value' => 'float', 'discount_amount' => 'float',
        'total_amount' => 'float', 'paid_amount' => 'float', 'returned_amount' => 'float', 'cash_received' => 'float', 'change_given' => 'float'];

    protected $appends = ['balance_due'];

    /** Reste à payer : total net, moins les articles rendus, moins ce qui a été encaissé. */
    public function getBalanceDueAttribute(): float
    {
        if ($this->status === 'cancelled') {
            return 0.0;
        }

        return max(0.0, round((float) $this->total_amount - (float) $this->returned_amount - (float) $this->paid_amount, 2));
    }

    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function details()
    {
        return $this->hasMany(SaleDetail::class);
    }

    public function payments()
    {
        return $this->hasMany(SalePayment::class)->orderBy('paid_at')->orderBy('id');
    }

    public function returns()
    {
        return $this->hasMany(SaleReturn::class)->latest('id');
    }

    public function author()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
