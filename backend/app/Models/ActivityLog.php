<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class ActivityLog extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['merchant_id', 'user_id', 'action', 'entity_type', 'entity_id', 'details', 'ip_address'];

    protected $casts = ['details' => 'array'];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
