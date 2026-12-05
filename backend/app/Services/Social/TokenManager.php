<?php

namespace App\Services\Social;

use App\Models\Notification;
use App\Models\SocialAccount;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * Cycle de vie des jetons :
 * - TikTok : jeton d'accès court (rafraîchi automatiquement), refresh token tournant (remplacé à chaque refresh) ;
 * - Instagram Login : jeton longue durée 60 j, rafraîchi s'il a plus de 24 h et expire dans moins de 7 j ;
 * - Pages Facebook : jeton de Page longue durée (sans expiration fixe), vérifié à la demande.
 * Une panne passagère (réseau, 5xx, limite) ne déconnecte jamais un compte.
 */
class TokenManager
{
    /**
     * Garantit un jeton valide avant un appel d'API.
     * $revive : tentative de réactivation d'un compte marqué expiré (bouton « Vérifier », nouvel essai de publication) ;
     * un compte TikTok dont l'autorisation longue est encore valide est réactivé par un rafraîchissement.
     */
    public function fresh(SocialAccount $account, bool $revive = false): SocialAccount
    {
        try {
            if ($account->status === 'expired' && ! $revive) {
                throw new ReconnectRequired('L\'accès à ce compte a expiré : reconnectez-le.');
            }
            if ($account->auth_type === 'tiktok_login'
                && (($revive && $account->status === 'expired') || ! $account->token_expires_at || $account->token_expires_at->lt(now()->addMinutes(5)))) {
                $this->refreshTikTok($account, force: $revive && $account->status === 'expired');
            } elseif ($account->auth_type === 'instagram_login' && $account->token_expires_at) {
                if ($account->token_expires_at->isPast()) {
                    throw new ReconnectRequired('L\'accès Instagram a expiré (60 jours sans utilisation) : reconnectez le compte.');
                }
                $issued = isset($account->meta['token_issued_at']) ? \Illuminate\Support\Carbon::parse($account->meta['token_issued_at']) : $account->updated_at;
                if ($account->token_expires_at->lt(now()->addDays(7)) && $issued->lt(now()->subDay())) {
                    $this->refreshInstagram($account);
                }
            } elseif ($account->token_expires_at && $account->token_expires_at->isPast()) {
                throw new ReconnectRequired('L\'accès à ce compte a expiré : reconnectez-le.');
            }
        } catch (ReconnectRequired $e) {
            $this->markExpired($account, $e->getMessage());
            throw $e;
        }

        return $account;
    }

    /**
     * TikTok remplace le refresh token à chaque rafraîchissement : un verrou par compte évite que deux traitements
     * simultanés (publication, suivi, rafraîchissement horaire) utilisent le même et déconnectent le compte.
     */
    public function refreshTikTok(SocialAccount $account, bool $force = false): void
    {
        Cache::lock('tiktok-refresh:'.$account->id, 30)->block(25, function () use ($account, $force) {
            $account->refresh();
            if (! $force && $account->status === 'connected' && $account->token_expires_at && $account->token_expires_at->gt(now()->addMinutes(5))) {
                return; // déjà rafraîchi par un autre traitement
            }
            if (! $account->refresh_token || ($account->refresh_expires_at && $account->refresh_expires_at->isPast())) {
                throw new ReconnectRequired('L\'autorisation TikTok a expiré : reconnectez le compte.');
            }
            $d = TikTokApi::token(['grant_type' => 'refresh_token', 'refresh_token' => $account->refresh_token]);
            $account->update([
                'access_token' => $d['access_token'],
                'refresh_token' => $d['refresh_token'] ?? $account->refresh_token, // rotation obligatoire
                'token_expires_at' => now()->addSeconds((int) ($d['expires_in'] ?? 7200)),
                'refresh_expires_at' => isset($d['refresh_expires_in']) ? now()->addSeconds((int) $d['refresh_expires_in']) : $account->refresh_expires_at,
                'scopes' => $d['scope'] ?? $account->scopes,
                'status' => 'connected', 'last_error' => null,
            ]);
        });
    }

    public function refreshInstagram(SocialAccount $account): void
    {
        try {
            $res = Http::acceptJson()->timeout(30)->get('https://graph.instagram.com/refresh_access_token', [
                'grant_type' => 'ig_refresh_token', 'access_token' => $account->access_token,
            ]);
        } catch (ConnectionException) {
            throw new TransientApiException('Instagram est injoignable pour le moment : réessayez plus tard.');
        }
        MetaGraph::guard($res);
        $account->update([
            'access_token' => $res->json('access_token'),
            'token_expires_at' => now()->addSeconds((int) $res->json('expires_in', 5184000)),
            'meta' => array_merge($account->meta ?? [], ['token_issued_at' => now()->toIso8601String()]),
            'status' => 'connected', 'last_error' => null,
        ]);
    }

    /** Vérifie en direct que le compte est toujours accessible (bouton « Vérifier »), y compris un compte expiré. */
    public function verify(SocialAccount $account): SocialAccount
    {
        try {
            $this->fresh($account, revive: true);
            $info = match ($account->platform) {
                'facebook' => MetaGraph::get($account, $account->external_id, ['fields' => 'id,name']),
                'instagram' => MetaGraph::get($account, $account->external_id, ['fields' => 'id,username,profile_picture_url']),
                'tiktok' => TikTokApi::get($account, '/user/info/', ['fields' => 'open_id,display_name,avatar_url'])['user'] ?? [],
            };
            $name = $info['name'] ?? $info['username'] ?? $info['display_name'] ?? null;
            $account->update(array_filter(['account_name' => $name, 'avatar_url' => $info['avatar_url'] ?? $info['profile_picture_url'] ?? null])
                + ['status' => 'connected', 'last_error' => null, 'last_checked_at' => now()]);
        } catch (ReconnectRequired $e) {
            $this->markExpired($account, $e->getMessage());
        } catch (SocialApiException $e) {
            $account->update(['last_error' => mb_substr($e->getMessage(), 0, 500), 'last_checked_at' => now()]);
        }

        return $account->fresh();
    }

    /** Planificateur : rafraîchit les jetons proches de l'expiration. */
    public function refreshDue(): int
    {
        $n = 0;
        $accounts = SocialAccount::withoutGlobalScopes()->where('status', 'connected')
            ->whereIn('auth_type', ['tiktok_login', 'instagram_login'])->get();
        foreach ($accounts as $account) {
            try {
                $this->fresh($account);
                $n++;
            } catch (\Throwable) {
                // expiré : déjà marqué + notification ; panne passagère : nouvel essai à l'heure suivante
            }
        }

        return $n;
    }

    public function markExpired(SocialAccount $account, string $reason): void
    {
        if ($account->status !== 'expired') {
            Notification::create(['merchant_id' => $account->merchant_id, 'type' => 'publication',
                'title' => (PublicationService::NAMES[$account->platform] ?? $account->platform).' : reconnexion nécessaire',
                'message' => ($account->account_name ? $account->account_name.' : ' : '').mb_substr($reason, 0, 250),
                'link' => '/reseaux-sociaux/comptes']);
        }
        $account->update(['status' => 'expired', 'last_error' => mb_substr($reason, 0, 500), 'last_checked_at' => now()]);
    }
}
