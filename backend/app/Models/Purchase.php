<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class Purchase extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['supplier_id', 'created_by', 'reference', 'purchase_date', 'total_amount', 'status', 'notes'];

    protected $casts = ['purchase_date' => 'datetime', 'total_amount' => 'float'];

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }

    public function details()
    {
        return $this->hasMany(PurchaseDetail::class);
    }

    public function author()
    {
        return $this->belongsTo(User::class, "created_by");
    }
}
