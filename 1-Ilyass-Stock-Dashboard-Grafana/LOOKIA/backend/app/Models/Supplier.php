<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class Supplier extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['name', 'contact_name', 'phone', 'email', 'address', 'notes'];


    public function products()
    {
        return $this->hasMany(Product::class);
    }

    public function purchases()
    {
        return $this->hasMany(Purchase::class);
    }
}
