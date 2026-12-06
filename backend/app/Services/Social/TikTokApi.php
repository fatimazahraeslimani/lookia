<?php

namespace App\Services\Social;

use App\Models\SocialAccount;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/** Client TikTok Open API v2 (open.tiktokapis.com) avec traduction des erreurs en français. */
class TikTokApi
{
    public const BASE = 'https://open.tiktokapis.com/v2';

    private const ERRORS = [
        'unaudited_client_can_only_post_to_private_accounts' => 'Application TikTok pas encore validée par TikTok : seules les publications en « Moi uniquement » sur un compte privé sont possibles pour le moment.',
        'url_ownership_unverified' => 'TikTok refuse de télécharger l\'image : l\'adresse de LOOKIA n\'est pas encore vérifiée chez TikTok.',
        'privacy_level_option_mismatch' => 'Cette confidentialité n\'est pas autorisée pour ce compte TikTok : choisissez une option proposée.',
        'spam_risk_too_many_posts' => 'Limite quotidienne de publications TikTok atteinte pour ce compte.',
        'spam_risk_user_banned_from_posting' => 'Ce compte TikTok n\'est pas autorisé à publier actuellement.',
        'spam_risk_too_many_pending_share' => 'Trop de contenus en attente dans la boîte de réception TikTok (5 maximum par 24 h).',
        'reached_active_user_cap' => 'Le quota d\'utilisateurs de l\'application TikTok est atteint.',
        'app_version_check_failed' => 'Mettez à jour l\'application TikTok sur votre téléphone (version 31.8 ou plus récente).',
        'invalid_param' => 'TikTok a refusé les paramètres de la publication.',
    ];

    /** Raisons d'échec renvoyées par status/fetch. */
    public const FAIL_REASONS = [
        'file_format_check_failed' => 'format de fichier non accepté',
        'duration_check_failed' => 'durée de la vidéo non acceptée',
        'frame_rate_check_failed' => 'fréquence d\'images non acceptée (23 à 60 images/s)',
        'picture_size_check_failed' => 'dimensions non acceptées (360 à 4096 px)',
        'internal' => 'erreur interne de TikTok, réessayez',
        'video_pull_failed' => 'TikTok n\'a pas pu télécharger la vidéo',
        'photo_pull_failed' => 'TikTok n\'a pas pu télécharger les images',
        'publish_cancelled' => 'publication annulée',
        'auth_removed' => 'l\'accès LOOKIA a été retiré du compte TikTok',
        'spam_risk_too_many_posts' => 'limite quotidienne de publications atteinte',
        'spam_risk_user_banned_from_posting' => 'compte non autorisé à publier',
        'spam_risk_text' => 'texte refusé par la modération',
        'spam_risk' => 'contenu refusé par la modération',
    ];

    public static function post(SocialAccount $account, string $path, array $json = []): array
    {
        return self::send(fn () => Http::withToken($account->access_token)->acceptJson()->timeout(60)
            ->withBody(json_encode((object) $json), 'application/json; charset=UTF-8')->post(self::BASE.$path));
    }

    public static function get(SocialAccount $account, string $path, array $query = []): array
    {
        return self::send(fn () => Http::withToken($account->access_token)->acceptJson()->timeout(30)->get(self::BASE.$path, $query));
    }

    /** Envoi d'un morceau de vidéo vers l'upload_url (PUT + Content-Range), guide « Media Transfer ». */
    public static function putChunk(string $uploadUrl, string $mime, string $bytes, int $first, int $total): int
    {
        $last = $first + strlen($bytes) - 1;
        try {
            $res = Http::timeout(600)->withHeaders(['Content-Range' => "bytes {$first}-{$last}/{$total}"])
                ->withBody($bytes, $mime)->put($uploadUrl);
        } catch (ConnectionException) {
            throw new TransientApiException('TikTok est injoignable pendant l\'envoi de la vidéo. Réessayez.');
        }
        if (! in_array($res->status(), [200, 201, 206], true)) {
            Log::warning('TikTok upload', ['status' => $res->status(), 'body' => mb_substr($res->body(), 0, 500)]);
            throw $res->serverError() ? new TransientApiException('TikTok n\'a pas accepté l\'envoi de la vidéo (erreur temporaire). Réessayez.')
                : new SocialApiException('TikTok a refusé l\'envoi de la vidéo (HTTP '.$res->status().').');
        }

        return $res->status();
    }

    public static function send(\Closure $call): array
    {
        try {
            $res = $call();
        } catch (ConnectionException) {
            throw new TransientApiException('TikTok est injoignable pour le moment (connexion réseau). Réessayez dans quelques minutes.');
        }
        self::guard($res);

        return $res->json('data') ?? [];
    }

    public static function guard(Response $res): void
    {
        $code = $res->json('error.code');
        if ($res->successful() && ($code === null || $code === 'ok')) {
            return;
        }
        Log::warning('TikTok API', ['status' => $res->status(), 'code' => $code, 'message' => $res->json('error.message')]);
        if (in_array($code, ['access_token_invalid', 'scope_not_authorized'], true) || $res->status() === 401) {
            throw new ReconnectRequired('L\'accès TikTok a expiré ou une autorisation manque : reconnectez le compte.');
        }
        if ($code === 'rate_limit_exceeded' || $res->status() === 429 || $res->serverError()) {
            throw new TransientApiException('TikTok limite temporairement les requêtes : réessayez dans une minute.');
        }
        throw new SocialApiException(self::ERRORS[$code] ?? ('TikTok a refusé la demande'.($code ? " ({$code})" : '').'.'));
    }

    /** Échange / rafraîchissement OAuth (form-urlencoded). Une panne passagère ne déconnecte pas le compte. */
    public static function token(array $form): array
    {
        try {
            $res = Http::asForm()->acceptJson()->timeout(30)->post(self::BASE.'/oauth/token/', $form + [
                'client_key' => config('services.tiktok.client_key'), 'client_secret' => config('services.tiktok.client_secret'),
            ]);
        } catch (ConnectionException) {
            throw new TransientApiException('TikTok est injoignable pour le moment (connexion réseau).');
        }
        if ($res->serverError() || $res->status() === 429) {
            throw new TransientApiException('TikTok est momentanément indisponible : réessayez dans quelques minutes.');
        }
        $data = $res->json() ?? [];
        if ($res->failed() || isset($data['error']) && $data['error'] !== '' && ! isset($data['access_token'])) {
            Log::warning('TikTok token', ['status' => $res->status(), 'error' => $data['error'] ?? null, 'description' => $data['error_description'] ?? null]);
            throw new ReconnectRequired('TikTok a refusé l\'autorisation : reconnectez le compte.');
        }

        return $data;
    }

    /** Informations du créateur (à afficher avant chaque publication, exigence TikTok). */
    public static function creatorInfo(SocialAccount $account): array
    {
        return self::post($account, '/post/publish/creator_info/query/');
    }
}
