<?php

namespace App\Models\Concerns;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Auth;

/**
 * Isolation multi-commerçant : filtre automatiquement chaque requête sur le
 * commerçant connecté et renseigne merchant_id à la création.
 */
trait BelongsToMerchant
{
    public static function bootBelongsToMerchant(): void
    {
        static::addGlobalScope('merchant', function (Builder $q) {
            $user = Auth::user();
            if ($user instanceof User && ! $user->isAdmin()) {
                $q->where($q->getModel()->getTable().'.merchant_id', $user->merchantId());
            }
        });

        static::creating(function ($model) {
            $user = Auth::user();
            if (empty($model->merchant_id) && $user instanceof User) {
                $model->merchant_id = $user->merchantId();
            }
        });
    }

    public function merchant()
    {
        return $this->belongsTo(User::class, 'merchant_id');
    }
}
