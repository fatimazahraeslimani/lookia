<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class PersonalImage extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['label', 'path', 'mime_type', 'file_size', 'consent_given', 'consent_given_at'];

    protected $casts = ['consent_given' => 'boolean', 'consent_given_at' => 'datetime'];
    protected $hidden = ['path'];

}
