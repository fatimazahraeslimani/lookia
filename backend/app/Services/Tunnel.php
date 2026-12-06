<?php

namespace App\Services;

use Illuminate\Support\Facades\URL;

/**
 * État du tunnel HTTPS lancé par « php artisan lookia:tunnel ».
 * Le tunnel écrit storage/app/tunnel.json avec un battement de cœur toutes les 5 s :
 * son adresse n'est utilisée que tant qu'il tourne (arrêt brutal = ignoré automatiquement).
 * Une valeur explicite de PUBLIC_MEDIA_URL dans .env reste prioritaire.
 */
class Tunnel
{
    public const STALE_AFTER = 30;

    public static function file(): string
    {
        return storage_path('app/tunnel.json');
    }

    /** @return array{url: string, full: bool, started_at: int, heartbeat: int}|null */
    public static function active(): ?array
    {
        $data = is_file(self::file()) ? json_decode((string) @file_get_contents(self::file()), true) : null;

        return is_array($data) && ! empty($data['url']) && time() - (int) ($data['heartbeat'] ?? 0) <= self::STALE_AFTER ? $data : null;
    }

    public static function write(string $url, bool $full, int $startedAt, bool $app = false): void
    {
        @file_put_contents(self::file(), json_encode(['url' => $url, 'full' => $full, 'app' => $app, 'started_at' => $startedAt, 'heartbeat' => time()]), LOCK_EX);
    }

    public static function clear(): void
    {
        @unlink(self::file());
    }

    /** Applique l'adresse du tunnel actif à la configuration de la requête en cours. */
    public static function apply(): void
    {
        $t = app()->runningUnitTests() ? null : self::active();
        if (! $t) {
            return;
        }
        if (! config('services.social.public_media_url')) {
            config(['services.social.public_media_url' => $t['url']]);
        }
        if ($t['full']) {
            // Mode complet : URI de redirection OAuth et URL des fichiers sur l'adresse publique
            config(['app.url' => $t['url']]);
            URL::forceRootUrl($t['url']);
            // forceRootUrl garde le schéma de la requête : sans ceci, une requête locale (http)
            // produirait des URL http:// d'images, bloquées en contenu mixte sur la page HTTPS.
            if (str_starts_with($t['url'], 'https://')) {
                URL::forceScheme('https');
            }
        }
        if (! empty($t['app'])) {
            // Application publique (lookia:tunnel --app) : React est servi à la même adresse,
            // et aucune trace d'erreur détaillée ne doit être visible depuis Internet.
            config(['app.frontend_url' => $t['url'], 'app.debug' => false]);
        }
    }
}
