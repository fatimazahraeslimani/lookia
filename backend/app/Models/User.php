<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = ['role_id', 'merchant_id', 'name', 'email', 'password', 'phone', 'shop_name',
        'avatar_path', 'timezone', 'currency', 'showcase_opt_in', 'is_active', 'last_login_at'];

    protected $hidden = ['password', 'remember_token'];

    protected $attributes = ['is_active' => true, 'timezone' => 'Africa/Casablanca', 'currency' => 'DH'];

    protected $with = ['role'];

    protected function casts(): array
    {
        return ['password' => 'hashed', 'showcase_opt_in' => 'boolean', 'is_active' => 'boolean', 'last_login_at' => 'datetime'];
    }

    public function role()
    {
        return $this->belongsTo(Role::class);
    }

    public function employees()
    {
        return $this->hasMany(User::class, 'merchant_id');
    }

    public function owner()
    {
        return $this->belongsTo(User::class, 'merchant_id');
    }

    public function hasRole(string ...$codes): bool
    {
        return in_array($this->role?->code, $codes, true);
    }

    public function isAdmin(): bool
    {
        return $this->hasRole(Role::ADMIN);
    }

    /** Identifiant du commerce auquel appartiennent les données de l'utilisateur. */
    public function merchantId(): int
    {
        return (int) ($this->merchant_id ?: $this->id);
    }
}
