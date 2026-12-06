<?php

namespace App\Services;

use App\Models\ActivityLog;
use Illuminate\Support\Facades\Auth;

class ActivityLogger
{
    public static function log(string $action, $entity = null, array $details = []): void
    {
        $user = Auth::user();
        if (! $user) {
            return;
        }
        ActivityLog::create([
            'merchant_id' => $entity->merchant_id ?? $user->merchantId(),
            'user_id' => $user->id,
            'action' => $action,
            'entity_type' => $entity ? class_basename($entity) : null,
            'entity_id' => $entity->id ?? null,
            'details' => $details ?: null,
            'ip_address' => request()?->ip(),
        ]);
    }
}
