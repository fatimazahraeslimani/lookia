<?php

namespace App\Models;

use App\Models\Concerns\BelongsToMerchant;
use Illuminate\Database\Eloquent\Model;

class SocialAccount extends Model
{
    use BelongsToMerchant;

    // merchant_id est rempli explicitement par le serveur (retour OAuth sans session) ; jamais depuis une requête
    protected $fillable = ['merchant_id', 'platform', 'auth_type', 'account_name', 'avatar_url', 'external_id', 'access_token', 'refresh_token',
        'scopes', 'token_expires_at', 'refresh_expires_at', 'status', 'meta', 'last_error', 'last_checked_at'];

    protected $casts = ['access_token' => 'encrypted', 'refresh_token' => 'encrypted', 'token_expires_at' => 'datetime',
        'refresh_expires_at' => 'datetime', 'last_checked_at' => 'datetime', 'meta' => 'array'];

    protected $hidden = ['access_token', 'refresh_token'];

    protected $appends = ['auth_label', 'publish_mode'];

    /** Hôte Graph API : comptes Instagram connectés via Instagram Login -> graph.instagram.com. */
    public function graphHost(): string
    {
        return $this->auth_type === 'instagram_login' ? 'https://graph.instagram.com' : 'https://graph.facebook.com';
    }

    public function getAuthLabelAttribute(): string
    {
        return ['facebook_login' => 'Connexion Facebook', 'instagram_login' => 'Connexion Instagram',
            'tiktok_login' => 'Connexion TikTok', 'manual' => 'Jeton saisi manuellement'][$this->auth_type] ?? $this->auth_type;
    }

    /** Mode de publication disponible pour ce compte. */
    public function getPublishModeAttribute(): string
    {
        return match ($this->platform) {
            'facebook' => 'direct',
            'instagram' => 'direct_public_url',
            'tiktok' => str_contains((string) $this->scopes, 'video.publish') ? 'direct_or_inbox' : 'inbox',
            default => 'manual',
        };
    }
}
