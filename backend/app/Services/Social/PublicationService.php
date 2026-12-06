<?php

namespace App\Services\Social;

use App\Models\Notification;
use App\Models\Publication;
use App\Models\SocialAccount;
use Illuminate\Support\Facades\Log;

/**
 * Orchestration des publications. Règles :
 * - un réseau n'est « published » qu'avec la confirmation réelle de son API (ou la confirmation manuelle du commerçant) ;
 * - une publication est « réservée » de façon atomique avant tout envoi (jamais deux envois simultanés) ;
 * - l'état de chaque réseau est enregistré dès qu'il est connu : une interruption ne provoque jamais de doublon ;
 * - une nouvelle tentative ne refait que les réseaux en échec.
 *
 * platform_status[réseau] = {state, id?, ref?, kind?, url?, message?, account_id?, stats?, at}
 * state : published | published_manually | processing | inbox | manual | reconnect | failed
 */
class PublicationService
{
    public function __construct(private TokenManager $tokens = new TokenManager) {}

    public const NAMES = ['instagram' => 'Instagram', 'facebook' => 'Facebook', 'tiktok' => 'TikTok'];

    public const DONE = ['published', 'published_manually'];

    public const PENDING = ['processing', 'inbox'];

    public static function publisher(string $platform): SocialPublisher
    {
        return $platform === 'tiktok' ? new TikTokPublisher : new MetaPublisher;
    }

    /** Réserve la publication (UPDATE conditionnel) : false si elle est déjà en cours ou en ligne. */
    public static function claim(int $id, array $from = Publication::CLAIMABLE): bool
    {
        return Publication::withoutGlobalScopes()->whereKey($id)->whereIn('status', $from)
            ->update(['status' => 'publishing', 'locked_at' => now(), 'error_message' => null, 'updated_at' => now()]) === 1;
    }

    /** Publie sur chaque réseau sélectionné qui n'est pas déjà en ligne ou en cours (à appeler après claim()). */
    public function publish(Publication $pub): Publication
    {
        $states = array_intersect_key($pub->platform_status ?? [], array_flip($pub->platforms));

        foreach ($pub->platforms as $platform) {
            $current = $states[$platform]['state'] ?? null;
            if (in_array($current, [...self::DONE, ...self::PENDING], true)) {
                continue; // déjà en ligne ou en cours côté réseau : jamais republié
            }
            $states[$platform] = $this->publishOne($pub, $platform);
            $pub->forceFill(['platform_status' => $states])->save(); // enregistré tout de suite (reprise sans doublon)
        }

        return $this->finalize($pub, $states, 'publishing');
    }

    private function publishOne(Publication $pub, string $platform): array
    {
        $name = self::NAMES[$platform];
        if ($problems = PlatformRules::problems($pub, $platform)) {
            return $this->state('failed', message: "{$name} : ".implode(' ', $problems));
        }
        $account = $this->account($pub, $platform);
        if (! $account) {
            return $this->state('manual', message: "{$name} : aucun compte connecté. Connectez un compte ou publiez vous-même.");
        }
        try {
            // Compte marqué expiré : on retente quand même (le commerçant a pu rétablir l'accès) ; un refus le laisse expiré
            $this->tokens->fresh($account, revive: $account->status === 'expired');
            $r = self::publisher($platform)->publish($account, $pub, $this->text($pub, $platform));
            if ($account->status === 'expired') {
                $account->update(['status' => 'connected', 'last_error' => null]);
            }

            return $this->state($r->state, $r->id, $r->ref, $r->message, $account->id, $r->url, $r->kind);
        } catch (ManualPublicationRequired $e) {
            return $this->state('manual', message: "{$name} : ".$e->getMessage(), account: $account->id);
        } catch (ReconnectRequired $e) {
            $this->tokens->markExpired($account, $e->getMessage());

            return $this->state('reconnect', message: "{$name} : ".$e->getMessage(), account: $account->id);
        } catch (SocialApiException $e) {
            return $this->state('failed', message: "{$name} : ".$e->getMessage(), account: $account->id);
        } catch (\Throwable $e) {
            Log::error("Publication #{$pub->id} {$platform} : ".$e->getMessage(), ['exception' => $e]);

            return $this->state('failed', message: "{$name} : erreur inattendue, réessayez.", account: $account->id);
        }
    }

    /** Texte envoyé : les stories n'ont pas de texte ; la vidéo en boîte de réception TikTok non plus (ajouté dans l'app). */
    private function text(Publication $pub, string $platform): string
    {
        return $pub->content_type === 'story' ? '' : $pub->textFor($platform);
    }

    /** Suivi des réseaux en cours (conteneurs Instagram, vidéos Facebook, publications TikTok). */
    public function sync(Publication $pub): Publication
    {
        $states = $pub->platform_status ?? [];
        $changed = false;
        foreach ($states as $platform => $s) {
            if (! in_array($s['state'] ?? '', self::PENDING, true) || empty($s['ref']) || ! in_array($platform, $pub->platforms, true)) {
                continue;
            }
            $account = SocialAccount::withoutGlobalScopes()->find($s['account_id'] ?? 0);
            if (! $account) {
                $states[$platform] = $this->state('failed', message: self::NAMES[$platform].' : compte déconnecté pendant le traitement.');
                $changed = true;

                continue;
            }
            if (! isset($s['kind'])) { // anciennes publications : seules les publications TikTok étaient suivies
                $s['kind'] = 'tt_publish';
            }
            try {
                $this->tokens->fresh($account);
                $r = self::publisher($platform)->status($account, $pub, $s);
                if ($r->state !== $s['state'] || $r->id !== ($s['id'] ?? null)) {
                    $states[$platform] = $this->state($r->state, $r->id, $r->ref ?? $s['ref'], $r->message, $account->id, $r->url, $r->kind ?? $s['kind']);
                    $changed = true;
                }
            } catch (TransientApiException) {
                continue; // panne passagère : nouvel essai au prochain passage
            } catch (ReconnectRequired $e) {
                $states[$platform] = $this->state('reconnect', ref: $s['ref'], message: self::NAMES[$platform].' : '.$e->getMessage(), account: $account->id);
                $changed = true;
            } catch (\Throwable $e) {
                $states[$platform] = $this->state('failed', ref: $s['ref'], message: self::NAMES[$platform].' : '.mb_substr($e->getMessage(), 0, 300), account: $account->id);
                $changed = true;
            }
        }

        return $changed ? $this->finalize($pub, $states, $pub->status) : $pub;
    }

    /**
     * Publication restée « en cours » (worker arrêté, délai dépassé) : les réseaux non confirmés passent en échec,
     * ceux déjà en ligne sont conservés ; le commerçant peut réessayer sans doublon.
     */
    public function interrupt(Publication $pub, string $why = 'Publication interrompue : vous pouvez réessayer.'): Publication
    {
        $states = $pub->platform_status ?? [];
        foreach ($pub->platforms as $p) {
            $s = $states[$p]['state'] ?? null;
            if (! in_array($s, [...self::DONE, ...self::PENDING], true)) {
                $states[$p] = $this->state('failed', message: self::NAMES[$p].' : '.$why, account: $states[$p]['account_id'] ?? null);
            }
        }

        return $this->finalize($pub, $states, 'publishing');
    }

    /** Statut global calculé depuis les réseaux sélectionnés uniquement. */
    public static function overall(array $platforms, array $states): string
    {
        $list = collect($platforms)->map(fn ($p) => $states[$p]['state'] ?? 'failed');
        $done = $list->filter(fn ($s) => in_array($s, self::DONE, true))->count();

        return match (true) {
            $done === count($platforms) => 'published',
            $list->contains('processing') => 'publishing',
            $done > 0 => 'partial',
            $list->contains(fn ($s) => in_array($s, ['manual', 'inbox'], true)) => 'manual_required',
            default => 'failed',
        };
    }

    public function finalize(Publication $pub, array $states, string $before): Publication
    {
        $states = array_intersect_key($states, array_flip($pub->platforms)); // réseaux retirés : oubliés
        $status = self::overall($pub->platforms, $states);
        $ids = collect($states)->filter(fn ($s) => $s['state'] === 'published' && ! empty($s['id']))->map(fn ($s) => (string) $s['id'])->all();
        $done = collect($states)->filter(fn ($s) => in_array($s['state'], self::DONE, true));
        $errors = collect($pub->platforms)->map(fn ($p) => in_array($states[$p]['state'] ?? '', [...self::DONE, 'processing'], true) ? null : ($states[$p]['message'] ?? null))
            ->filter()->implode(' | ');

        $pub->forceFill([
            'platform_status' => $states,
            'external_ids' => $ids ?: null,
            'status' => $status,
            'published_at' => $done->isNotEmpty() ? ($pub->published_at ?? now()) : null,
            'locked_at' => $status === 'publishing' ? ($pub->locked_at ?? now()) : null,
            'error_message' => $errors ? mb_substr($errors, 0, 1000) : null,
        ])->save();

        if ($status !== 'publishing' && $status !== $before) {
            $names = implode(', ', array_map(fn ($p) => self::NAMES[$p] ?? $p, $done->keys()->all()));
            [$title, $message] = match ($status) {
                'published' => ['Publication en ligne', "Votre publication est en ligne sur {$names}."],
                'partial' => ['Publication partielle', "En ligne sur {$names}. À reprendre : ".mb_substr($errors, 0, 250)],
                'manual_required' => ['Action requise', mb_substr($errors, 0, 300)],
                default => ['Publication non envoyée', mb_substr($errors, 0, 300)],
            };
            Notification::create(['merchant_id' => $pub->merchant_id, 'type' => 'publication', 'title' => $title, 'message' => $message,
                'link' => '/reseaux-sociaux/publications?tab='.($status === 'published' ? 'published' : 'todo')]);
        }

        return $pub->fresh();
    }

    /** Statistiques par réseau ; les totaux additionnent la dernière valeur connue de chaque réseau. */
    public function refreshInsights(Publication $pub): Publication
    {
        $states = $pub->platform_status ?? [];
        $refreshed = 0;
        foreach ($states as $platform => $s) {
            if (($s['state'] ?? null) !== 'published' || empty($s['id'])) {
                continue;
            }
            $account = SocialAccount::withoutGlobalScopes()->find($s['account_id'] ?? 0) ?? $this->account($pub, $platform);
            if (! $account) {
                continue;
            }
            try {
                $this->tokens->fresh($account);
                $stats = array_filter(self::publisher($platform)->insights($account, (string) $s['id']), fn ($v) => $v !== null);
                if ($stats) {
                    $states[$platform]['stats'] = $stats + ['at' => now()->toIso8601String()];
                    $refreshed++;
                }
            } catch (\Throwable) {
                // statistiques indisponibles : dernières valeurs conservées
            }
        }
        $sum = fn (string $k) => collect($states)->sum(fn ($s) => (int) ($s['stats'][$k] ?? 0));
        $has = fn (string $k) => collect($states)->contains(fn ($s) => isset($s['stats'][$k]));
        $pub->forceFill(['platform_status' => $states] + array_filter([
            'likes_count' => $has('likes') ? $sum('likes') : null, 'comments_count' => $has('comments') ? $sum('comments') : null,
            'shares_count' => $has('shares') ? $sum('shares') : null,
        ], fn ($v) => $v !== null))->save();
        $pub->setAttribute('refreshed_platforms', $refreshed);

        return $pub;
    }

    /** Compte choisi pour le réseau (option account_ids) ou premier compte du réseau. */
    private function account(Publication $pub, string $platform): ?SocialAccount
    {
        $chosen = $pub->platform_options['account_ids'][$platform] ?? null;

        return SocialAccount::withoutGlobalScopes()->where('merchant_id', $pub->merchant_id)->where('platform', $platform)
            ->when($chosen, fn ($q) => $q->whereKey($chosen))
            ->orderByRaw("CASE WHEN status = 'connected' THEN 0 ELSE 1 END")->orderBy('id')->first();
    }

    private function state(string $state, ?string $id = null, ?string $ref = null, ?string $message = null, ?int $account = null,
        ?string $url = null, ?string $kind = null): array
    {
        return array_filter(['state' => $state, 'id' => $id, 'ref' => $ref, 'kind' => $kind, 'url' => $url, 'message' => $message,
            'account_id' => $account, 'at' => now()->toIso8601String()], fn ($v) => $v !== null);
    }
}
