<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class Category extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['name', 'description'];


    public function products()
    {
        return $this->hasMany(Product::class);
    }
}
