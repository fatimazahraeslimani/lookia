<?php

namespace App\Services\Social;

use App\Models\SocialAccount;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Connexions OAuth officielles :
 * - facebook  : Facebook Login -> Pages gérées (+ comptes Instagram professionnels liés à ces Pages)
 * - instagram : Instagram API avec connexion Instagram (compte professionnel, sans Page requise)
 * - tiktok    : TikTok Login Kit v2 (user.info.basic, video.upload, video.publish)
 * Le paramètre state est chiffré, horodaté et à usage unique (protection CSRF / rejeu).
 * Le retour OAuth (public) n'enregistre rien : les comptes obtenus sont mis de côté (chiffrés, 10 min) et ne sont
 * enregistrés que lorsque le commerçant connecté confirme (complete) depuis LOOKIA. Un lien d'autorisation envoyé
 * par un tiers ne peut donc pas rattacher les Pages de quelqu'un d'autre à sa boutique.
 */
class OAuthService
{
    public const PROVIDERS = ['facebook', 'instagram', 'tiktok'];

    private const FB_SCOPES = 'pages_show_list,pages_read_engagement,pages_manage_posts,business_management';
    private const FB_IG_SCOPES = 'instagram_basic,instagram_content_publish';
    private const IG_SCOPES = 'instagram_business_basic,instagram_business_content_publish';
    private const TT_SCOPES = 'user.info.basic,video.upload,video.publish';

    public static function configured(): array
    {
        return [
            'facebook' => (bool) (config('services.meta.app_id') && config('services.meta.app_secret')),
            'instagram' => (bool) (config('services.instagram.app_id') && config('services.instagram.app_secret')),
            'tiktok' => (bool) (config('services.tiktok.client_key') && config('services.tiktok.client_secret')),
        ];
    }

    /** Meta refuse une autorisation absente de l'application : META_INSTAGRAM=false pour une application Pages Facebook seules. */
    private static function fbScopes(): string
    {
        return self::FB_SCOPES.(config('services.meta.instagram') ? ','.self::FB_IG_SCOPES : '');
    }

    public static function redirectUri(string $provider): string
    {
        return rtrim(config("app.url"), "/")."/api/social/oauth/{$provider}/callback";
    }

    public function authorizeUrl(string $provider, User $user): string
    {
        if (! (self::configured()[$provider] ?? false)) {
            throw new SocialApiException('La connexion '.(PublicationService::NAMES[$provider] ?? $provider)
                .' n\'est pas encore activée sur votre LOOKIA. Contactez votre administrateur.');
        }
        $nonce = Str::random(40);
        Cache::put("oauth_state:{$nonce}", $user->merchantId(), now()->addMinutes(15));
        $state = Crypt::encryptString(json_encode(['m' => $user->merchantId(), 'p' => $provider, 'n' => $nonce, 't' => time()]));
        $redirect = self::redirectUri($provider);

        return match ($provider) {
            'facebook' => 'https://www.facebook.com/'.config('services.meta.graph_version').'/dialog/oauth?'.http_build_query([
                'client_id' => config('services.meta.app_id'), 'redirect_uri' => $redirect, 'state' => $state,
                'response_type' => 'code', 'scope' => self::fbScopes()]),
            'instagram' => 'https://www.instagram.com/oauth/authorize?'.http_build_query([
                'client_id' => config('services.instagram.app_id'), 'redirect_uri' => $redirect, 'state' => $state,
                'response_type' => 'code', 'scope' => self::IG_SCOPES, 'enable_fb_login' => 'false']),
            'tiktok' => 'https://www.tiktok.com/v2/auth/authorize/?'.http_build_query([
                'client_key' => config('services.tiktok.client_key'), 'redirect_uri' => $redirect, 'state' => $state,
                'response_type' => 'code', 'scope' => self::TT_SCOPES]),
        };
    }

    /** Vérifie le state (signature, fournisseur, durée, usage unique) et retourne l'id du commerçant. */
    public function consumeState(string $provider, ?string $state): int
    {
        try {
            $s = json_decode(Crypt::decryptString((string) $state), true, flags: JSON_THROW_ON_ERROR);
        } catch (\Throwable) {
            throw new SocialApiException('Requête de connexion invalide (state).');
        }
        if (($s['p'] ?? null) !== $provider || time() - ($s['t'] ?? 0) > 900 || Cache::pull("oauth_state:{$s['n']}") !== $s['m']) {
            throw new SocialApiException('Requête de connexion expirée ou déjà utilisée. Recommencez.');
        }

        return (int) $s['m'];
    }

    /** Traite le retour OAuth : comptes obtenus (non enregistrés), à confirmer avec complete(). */
    public function handleCallback(string $provider, Request $request, int $merchantId): array
    {
        if ($request->filled('error')) {
            throw new SocialApiException($request->error === 'access_denied' ? 'Connexion annulée.' : 'Refus de la plateforme : '.($request->error_description ?: $request->error));
        }
        $code = preg_replace('/#_$/', '', (string) $request->code);
        if (! $code) {
            throw new SocialApiException('Code d\'autorisation manquant.');
        }

        return match ($provider) {
            'facebook' => $this->facebook($code, $merchantId),
            'instagram' => $this->instagram($code, $merchantId),
            'tiktok' => $this->tiktok($code, $merchantId),
        };
    }

    private function facebook(string $code, int $mid): array
    {
        $base = 'https://graph.facebook.com/'.config('services.meta.graph_version');
        $app = ['client_id' => config('services.meta.app_id'), 'client_secret' => config('services.meta.app_secret')];
        $short = MetaGraph::send(fn () => MetaGraph::http()->get("{$base}/oauth/access_token", $app + ['redirect_uri' => self::redirectUri('facebook'), 'code' => $code]))['access_token'];
        // Jeton utilisateur longue durée -> jetons de Page sans expiration fixe
        $long = MetaGraph::send(fn () => MetaGraph::http()->get("{$base}/oauth/access_token", $app + ['grant_type' => 'fb_exchange_token', 'fb_exchange_token' => $short]))['access_token'];
        $pages = MetaGraph::send(fn () => MetaGraph::http()->get("{$base}/me/accounts", [
            'fields' => 'id,name,access_token,tasks,picture{url}'.(config('services.meta.instagram') ? ',instagram_business_account{id,username,profile_picture_url}' : ''), 'limit' => 100, 'access_token' => $long]))['data'] ?? [];
        if (! $pages) {
            throw new SocialApiException('Aucune Page Facebook autorisée. Lors de la connexion, sélectionnez au moins une Page que vous gérez.');
        }
        $out = [];
        foreach ($pages as $page) {
            $out[] = $this->pending('facebook', 'facebook_login', $page['id'], [
                'account_name' => $page['name'], 'avatar_url' => $page['picture']['data']['url'] ?? null,
                'access_token' => $page['access_token'], 'scopes' => self::fbScopes(), 'token_expires_at' => null,
                'meta' => ['tasks' => $page['tasks'] ?? []]]);
            if ($ig = $page['instagram_business_account'] ?? null) {
                $out[] = $this->pending('instagram', 'facebook_login', $ig['id'], [
                    'account_name' => $ig['username'] ?? $page['name'], 'avatar_url' => $ig['profile_picture_url'] ?? null,
                    'access_token' => $page['access_token'], 'scopes' => self::fbScopes(), 'token_expires_at' => null,
                    'meta' => ['page_id' => $page['id'], 'page_name' => $page['name']]]);
            }
        }

        return $out;
    }

    private function instagram(string $code, int $mid): array
    {
        try {
            $res = Http::asForm()->acceptJson()->timeout(30)->post('https://api.instagram.com/oauth/access_token', [
                'client_id' => config('services.instagram.app_id'), 'client_secret' => config('services.instagram.app_secret'),
                'grant_type' => 'authorization_code', 'redirect_uri' => self::redirectUri('instagram'), 'code' => $code,
            ]);
        } catch (\Illuminate\Http\Client\ConnectionException) {
            throw new TransientApiException('Instagram est injoignable pour le moment : réessayez dans quelques minutes.');
        }
        $d = $res->json('data.0') ?? $res->json() ?? [];
        if ($res->failed() || empty($d['access_token'])) {
            \Illuminate\Support\Facades\Log::warning('Instagram OAuth', ['status' => $res->status(), 'body' => mb_substr($res->body(), 0, 500)]);
            throw new SocialApiException('Instagram a refusé la connexion : recommencez et acceptez toutes les autorisations demandées.');
        }
        $long = MetaGraph::send(fn () => MetaGraph::http()->get('https://graph.instagram.com/access_token', [
            'grant_type' => 'ig_exchange_token', 'client_secret' => config('services.instagram.app_secret'), 'access_token' => $d['access_token']]));
        $me = MetaGraph::send(fn () => MetaGraph::http()->get('https://graph.instagram.com/'.config('services.instagram.graph_version').'/me', [
            'fields' => 'user_id,username,name,profile_picture_url,account_type', 'access_token' => $long['access_token']]));
        $permissions = is_array($d['permissions'] ?? null) ? implode(',', $d['permissions']) : ($d['permissions'] ?? self::IG_SCOPES);
        if (! str_contains($permissions, 'instagram_business_content_publish')) {
            throw new SocialApiException('Autorisation de publication refusée : reconnectez Instagram en acceptant « Publier du contenu ».');
        }
        return [$this->pending('instagram', 'instagram_login', (string) ($me['user_id'] ?? $d['user_id']), [
            'account_name' => $me['username'] ?? $me['name'] ?? 'Instagram', 'avatar_url' => $me['profile_picture_url'] ?? null,
            'access_token' => $long['access_token'], 'scopes' => $permissions,
            'token_expires_at' => now()->addSeconds((int) ($long['expires_in'] ?? 5184000))->toIso8601String(),
            'meta' => ['account_type' => $me['account_type'] ?? null, 'token_issued_at' => now()->toIso8601String()]])];
    }

    private function tiktok(string $code, int $mid): array
    {
        $t = TikTokApi::token(['grant_type' => 'authorization_code', 'code' => $code, 'redirect_uri' => self::redirectUri('tiktok')]);
        $probe = new SocialAccount(['platform' => 'tiktok', 'auth_type' => 'tiktok_login', 'access_token' => $t['access_token']]);
        $user = TikTokApi::get($probe, '/user/info/', ['fields' => 'open_id,display_name,avatar_url'])['user'] ?? [];

        return [$this->pending('tiktok', 'tiktok_login', $t['open_id'], [
            'access_token' => $t['access_token'], 'refresh_token' => $t['refresh_token'] ?? null, 'scopes' => $t['scope'] ?? '',
            'token_expires_at' => now()->addSeconds((int) ($t['expires_in'] ?? 7200))->toIso8601String(),
            'refresh_expires_at' => isset($t['refresh_expires_in']) ? now()->addSeconds((int) $t['refresh_expires_in'])->toIso8601String() : null,
            'account_name' => $user['display_name'] ?? 'TikTok', 'avatar_url' => $user['avatar_url'] ?? null])];
    }

    /** Déconnexion : révoque le jeton côté plateforme quand l'API le permet. */
    public function revoke(SocialAccount $account): void
    {
        try {
            if ($account->auth_type === 'tiktok_login' && $account->access_token) {
                Http::asForm()->timeout(15)->post(TikTokApi::BASE.'/oauth/revoke/', ['client_key' => config('services.tiktok.client_key'),
                    'client_secret' => config('services.tiktok.client_secret'), 'token' => $account->access_token]);
            }
        } catch (\Throwable) {
            // la suppression locale du jeton reste effective
        }
    }

    private function pending(string $platform, string $authType, string $externalId, array $attrs): array
    {
        return ['platform' => $platform, 'auth_type' => $authType, 'external_id' => (string) $externalId, 'attrs' => $attrs];
    }

    /** Met de côté le résultat d'une connexion (chiffré, 10 min) ; retourne le jeton de confirmation. */
    public function stash(int $mid, string $provider, array $accounts): string
    {
        $nonce = Str::random(48);
        Cache::put("oauth_result:{$nonce}", Crypt::encryptString(json_encode(['m' => $mid, 'p' => $provider, 'a' => $accounts])), now()->addMinutes(10));

        return $nonce;
    }

    /**
     * Enregistre les comptes mis de côté, uniquement pour le commerçant qui a lancé la connexion.
     *
     * @return array{provider: string, accounts: array<int, SocialAccount>}
     */
    public function complete(string $nonce, User $user): array
    {
        $raw = Cache::pull("oauth_result:{$nonce}");
        if (! $raw) {
            throw new SocialApiException('Cette connexion a expiré ou a déjà été confirmée. Recommencez.');
        }
        $data = json_decode(Crypt::decryptString($raw), true);
        if ((int) $data['m'] !== $user->merchantId()) {
            throw new SocialApiException('Cette connexion a été lancée depuis une autre boutique : recommencez depuis votre compte.');
        }
        $saved = [];
        foreach ($data['a'] as $a) {
            $saved[] = SocialAccount::withoutGlobalScopes()->updateOrCreate(
                ['merchant_id' => (int) $data['m'], 'platform' => $a['platform'], 'external_id' => $a['external_id']],
                $a['attrs'] + ['auth_type' => $a['auth_type'], 'status' => 'connected', 'last_error' => null, 'last_checked_at' => now()]);
        }

        return ['provider' => $data['p'], 'accounts' => $saved];
    }
}
