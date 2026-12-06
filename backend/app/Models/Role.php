<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Role extends Model
{
    public const ADMIN = 'admin';
    public const MERCHANT = 'merchant';
    public const STOCK_MANAGER = 'stock_manager';

    public $timestamps = false;
    protected $fillable = ['code', 'label'];

    public static function idFor(string $code): int
    {
        return (int) static::where('code', $code)->value('id');
    }
}
