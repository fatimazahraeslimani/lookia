<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SocialAccount;
use App\Services\ActivityLogger;
use App\Services\Social\Media;
use App\Services\Social\MetaGraph;
use App\Services\Social\OAuthService;
use App\Services\Social\PlatformRules;
use App\Services\Social\PublicationService;
use App\Services\Social\ReconnectRequired;
use App\Services\Social\SocialApiException;
use App\Services\Social\TikTokApi;
use App\Services\Social\TokenManager;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * Comptes sociaux : connexion OAuth officielle (Facebook, Instagram, TikTok), état, vérification,
 * reconnexion et déconnexion. Les jetons sont chiffrés en base et jamais renvoyés au navigateur.
 */
class SocialAccountController extends Controller
{
    public function index()
    {
        return [
            'accounts' => SocialAccount::orderBy('platform')->orderBy('account_name')->get(),
            'oauth' => OAuthService::configured(),
            'public_media' => ['reachable' => Media::isPubliclyReachable(Media::publicUrl('publications/x.jpg'))],
        ];
    }

    /** Règles de publication de chaque réseau (aperçu de compatibilité dans l'éditeur de publication). */
    public function rules()
    {
        return PlatformRules::forClient();
    }

    /** URL d'autorisation de la plateforme (le navigateur y est redirigé). */
    public function redirect(Request $request, string $provider, OAuthService $oauth)
    {
        abort_unless(in_array($provider, OAuthService::PROVIDERS, true), 404);
        try {
            return ['url' => $oauth->authorizeUrl($provider, $request->user())];
        } catch (SocialApiException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Retour OAuth (public, sans session) : rien n'est enregistré ici. Les comptes obtenus sont mis de côté
     * et LOOKIA (commerçant connecté) les confirme avec POST /social/oauth/complete.
     */
    public function callback(Request $request, string $provider, OAuthService $oauth)
    {
        abort_unless(in_array($provider, OAuthService::PROVIDERS, true), 404);
        $front = rtrim(config('app.frontend_url'), '/').'/reseaux-sociaux/comptes';
        try {
            $mid = $oauth->consumeState($provider, $request->state);
            $accounts = $oauth->handleCallback($provider, $request, $mid);

            return redirect($front.'?'.http_build_query(['oauth' => $oauth->stash($mid, $provider, $accounts), 'provider' => $provider]));
        } catch (SocialApiException|ReconnectRequired $e) {
            return redirect($front.'?'.http_build_query(['error' => $e->getMessage(), 'provider' => $provider]));
        } catch (\Throwable $e) {
            Log::error("OAuth {$provider} : ".$e->getMessage(), ['exception' => $e]);

            return redirect($front.'?'.http_build_query(['error' => 'La connexion n\'a pas abouti. Réessayez dans quelques minutes.', 'provider' => $provider]));
        }
    }

    /** Confirmation par le commerçant connecté : enregistre les comptes obtenus lors du retour OAuth. */
    public function complete(Request $request, OAuthService $oauth)
    {
        $request->validate(['nonce' => 'required|string|max:100']);
        try {
            $r = $oauth->complete($request->nonce, $request->user());
        } catch (SocialApiException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
        foreach ($r['accounts'] as $acc) {
            ActivityLogger::log('social.connect', $acc, ['platform' => $acc->platform]);
        }

        return ['provider' => $r['provider'], 'name' => PublicationService::NAMES[$r['provider']] ?? $r['provider'],
            'accounts' => collect($r['accounts'])->map(fn ($a) => $a->only(['id', 'platform', 'account_name']))->values()];
    }

    /** Ancienne route Meta conservée (compatibilité). */
    public function metaRedirect(Request $request, OAuthService $oauth)
    {
        return $this->redirect($request, 'facebook', $oauth);
    }

    public function metaCallback(Request $request, OAuthService $oauth)
    {
        return $this->callback($request, 'facebook', $oauth);
    }

    /**
     * Connexion avancée par jeton (Facebook / Instagram uniquement) : le jeton est vérifié
     * auprès de la Graph API avant d'être enregistré.
     */
    public function store(Request $request)
    {
        $data = $request->validate([
            'platform' => 'required|in:instagram,facebook',
            'external_id' => 'required|string|max:120|regex:/^\d+$/',
            'access_token' => 'required|string|max:2000',
        ], ['external_id.regex' => "L'identifiant doit être numérique (identifiant de Page ou de compte Instagram)."]);

        $probe = new SocialAccount(['platform' => $data['platform'], 'auth_type' => 'manual', 'access_token' => $data['access_token'], 'external_id' => $data['external_id']]);
        try {
            $info = MetaGraph::get($probe, $data['external_id'], ['fields' => $data['platform'] === 'facebook' ? 'id,name' : 'id,username']);
        } catch (SocialApiException|ReconnectRequired $e) {
            throw ValidationException::withMessages(['access_token' => 'Jeton refusé par Meta : '.$e->getMessage()]);
        }
        $acc = SocialAccount::updateOrCreate(
            ['merchant_id' => $request->user()->merchantId(), 'platform' => $data['platform'], 'external_id' => $data['external_id']],
            ['auth_type' => 'manual', 'account_name' => $info['name'] ?? $info['username'] ?? $data['external_id'], 'access_token' => $data['access_token'],
                'status' => 'connected', 'last_error' => null, 'last_checked_at' => now()]);
        ActivityLogger::log('social.connect', $acc, ['platform' => $acc->platform, 'manual' => true]);

        return response()->json($acc, 201);
    }

    /** Vérification en direct (jeton valide, permissions, nom à jour) ; réactive un compte si l'accès est rétabli. */
    public function check(SocialAccount $socialAccount, TokenManager $tokens)
    {
        return $tokens->verify($socialAccount);
    }

    /** Informations créateur TikTok (obligatoires avant publication : pseudo, confidentialités autorisées, durée max). */
    public function tiktokCreator(SocialAccount $socialAccount, TokenManager $tokens)
    {
        abort_unless($socialAccount->platform === 'tiktok', 404);
        try {
            $tokens->fresh($socialAccount);
            if (! str_contains((string) $socialAccount->scopes, 'video.publish')) {
                return ['direct_post' => false, 'creator_nickname' => $socialAccount->account_name, 'privacy_level_options' => []];
            }
            $info = TikTokApi::creatorInfo($socialAccount);
            if (! empty($info['creator_username'])) {
                $socialAccount->update(['meta' => array_merge($socialAccount->meta ?? [], ['username' => $info['creator_username']])]);
            }

            return ['direct_post' => true] + $info;
        } catch (SocialApiException|ReconnectRequired $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function destroy(SocialAccount $socialAccount, OAuthService $oauth)
    {
        $oauth->revoke($socialAccount);
        ActivityLogger::log('social.disconnect', $socialAccount, ['platform' => $socialAccount->platform]);
        $socialAccount->delete();

        return response()->noContent();
    }
}
