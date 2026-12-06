<?php

namespace App\Services;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\QueryException;

class ReferenceGenerator
{
    /** Ex : V-2026-0007 (séquence par commerçant et par année). */
    public static function next(string $modelClass, string $prefix): string
    {
        $year = now()->year;
        $base = "{$prefix}-{$year}-";
        $last = $modelClass::where('reference', 'like', $base.'%')->orderByDesc('id')->value('reference');
        $n = $last ? ((int) substr($last, strlen($base))) + 1 : 1;

        return $base.str_pad((string) $n, 4, '0', STR_PAD_LEFT);
    }

    /**
     * Crée l'enregistrement avec la prochaine référence libre. Deux caisses qui valident au même
     * instant obtiendraient le même numéro : la contrainte d'unicité refuse le second, qui reprend
     * simplement le numéro suivant (5 tentatives) au lieu d'échouer avec une erreur serveur.
     */
    public static function create(string $modelClass, string $prefix, array $attributes): Model
    {
        for ($attempt = 1; ; $attempt++) {
            try {
                return $modelClass::create($attributes + ['reference' => self::next($modelClass, $prefix)]);
            } catch (QueryException $e) {
                $duplicate = in_array($e->errorInfo[0] ?? null, ['23000', '23505'], true);
                if (! $duplicate || $attempt >= 5) {
                    throw $e;
                }
                usleep(random_int(5, 40) * 1000);
            }
        }
    }
}
