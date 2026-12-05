<?php

namespace App\Services\Social;

use App\Models\SocialAccount;
use GuzzleHttp\Psr7\Utils;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Client Graph API (Facebook / Instagram) : appels, envois de fichiers (photos, vidéos via rupload.facebook.com)
 * et traduction des erreurs Meta en messages clairs pour le commerçant (le détail technique va dans les journaux).
 */
class MetaGraph
{
    public static function version(SocialAccount $account): string
    {
        return $account->auth_type === 'instagram_login' ? config('services.instagram.graph_version') : config('services.meta.graph_version');
    }

    public static function base(SocialAccount $account): string
    {
        return $account->graphHost().'/'.self::version($account);
    }

    public static function http(): PendingRequest
    {
        return Http::acceptJson()->timeout(60);
    }

    public static function get(SocialAccount $account, string $path, array $query = []): array
    {
        return self::send(fn () => self::http()->get(self::base($account).'/'.ltrim($path, '/'), $query + ['access_token' => $account->access_token]));
    }

    public static function post(SocialAccount $account, string $path, array $form = []): array
    {
        return self::send(fn () => self::http()->asForm()->post(self::base($account).'/'.ltrim($path, '/'), $form + ['access_token' => $account->access_token]));
    }

    /** Envoi multipart d'un fichier (photo de Page Facebook). */
    public static function upload(SocialAccount $account, string $path, string $field, string $binary, string $filename, array $form = []): array
    {
        return self::send(fn () => self::http()->timeout(120)->attach($field, $binary, $filename)
            ->post(self::base($account).'/'.ltrim($path, '/'), $form + ['access_token' => $account->access_token]));
    }

    /** Vidéo de Page (hors Reels) : multipart « source » sur graph-video.facebook.com, fichier lu en flux. */
    public static function uploadVideo(SocialAccount $account, string $pageId, string $file, array $form = []): array
    {
        $url = 'https://graph-video.facebook.com/'.self::version($account)."/{$pageId}/videos";

        return self::send(fn () => self::http()->timeout(900)->attach('source', fopen($file, 'r'), basename($file))
            ->post($url, $form + ['access_token' => $account->access_token]));
    }

    /**
     * Envoi d'un fichier vidéo vers l'URL rupload.facebook.com renvoyée par l'étape « start »
     * (Reels et stories vidéo de Page) : en-têtes Authorization OAuth, offset et file_size.
     */
    public static function rupload(SocialAccount $account, string $uploadUrl, string $file): array
    {
        $size = filesize($file);

        return self::send(fn () => Http::acceptJson()->timeout(900)
            ->withHeaders(['Authorization' => 'OAuth '.$account->access_token, 'offset' => '0', 'file_size' => (string) $size])
            ->withBody(Utils::streamFor(fopen($file, 'r')), 'application/octet-stream')
            ->post($uploadUrl));
    }

    public static function send(\Closure $call): array
    {
        try {
            $res = $call();
        } catch (ConnectionException) {
            throw new TransientApiException('Meta est injoignable pour le moment (connexion réseau). Réessayez dans quelques minutes.');
        }
        self::guard($res);

        return $res->json() ?? [];
    }

    public static function guard(Response $res): void
    {
        if ($res->successful() && ! $res->json('error')) {
            return;
        }
        $e = $res->json('error') ?? [];
        $code = (int) ($e['code'] ?? 0);
        $sub = (int) ($e['error_subcode'] ?? 0);
        $raw = $e['message'] ?? ('HTTP '.$res->status());
        Log::warning('Meta API', ['status' => $res->status(), 'code' => $code, 'subcode' => $sub, 'message' => $raw]);
        // error_user_msg : message prévu par Meta pour l'utilisateur final (déjà traduit)
        $userMsg = isset($e['error_user_msg']) ? ' '.trim($e['error_user_msg']) : '';

        // 190 / 102 / sous-codes de jeton : accès expiré ou révoqué -> reconnexion
        if ($code === 190 || $code === 102 || in_array($sub, [458, 459, 460, 463, 464, 467], true)) {
            throw new ReconnectRequired('L\'accès à ce compte a expiré ou a été retiré : reconnectez-le.');
        }
        // 10 / 200-299 : une autorisation manque pour cette action (le compte reste connecté)
        if ($code === 10 || ($code >= 200 && $code < 300)) {
            throw new SocialApiException('Autorisation manquante pour publier sur ce compte : reconnectez-le en acceptant toutes les autorisations.'.$userMsg);
        }
        if (in_array($code, [4, 17, 32, 613], true) || $sub === 2207042 || $res->status() === 429) {
            throw new TransientApiException('Limite de publications ou de requêtes atteinte chez Meta : réessayez plus tard.');
        }
        if ($res->serverError() || $code === 1 || $code === 2) {
            throw new TransientApiException('Meta rencontre un problème temporaire : réessayez dans quelques minutes.');
        }
        throw new SocialApiException(($userMsg !== '' ? trim($userMsg) : 'Meta a refusé la demande.').($code ? " (code {$code})" : ''));
    }
}
