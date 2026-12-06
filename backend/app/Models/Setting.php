<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Paramètres globaux de la plateforme (administrateur). */
class Setting extends Model
{
    protected $fillable = ['key', 'value'];

    public static function get(string $key, $default = null)
    {
        return static::where('key', $key)->value('value') ?? $default;
    }

    public static function put(string $key, $value): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value]);
    }
}
