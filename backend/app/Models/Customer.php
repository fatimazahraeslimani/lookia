<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class Customer extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['name', 'phone', 'email', 'address', 'notes'];

    protected $casts = ['credit_balance' => 'float'];


    public function sales()
    {
        return $this->hasMany(Sale::class);
    }
}
