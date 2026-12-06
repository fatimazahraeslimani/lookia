<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use App\Support\Typography;
use Illuminate\Database\Eloquent\Model;

class Notification extends Model
{
    use BelongsToMerchant;

    protected $fillable = ['merchant_id', 'type', 'title', 'message', 'link', 'is_read'];

    protected $casts = ['is_read' => 'boolean'];

    // Messages may quote provider errors: keep the house typography (no em dash)
    public function setTitleAttribute(?string $value): void
    {
        $this->attributes['title'] = Typography::withoutEmDash($value);
    }

    public function setMessageAttribute(?string $value): void
    {
        $this->attributes['message'] = Typography::withoutEmDash($value);
    }
}
