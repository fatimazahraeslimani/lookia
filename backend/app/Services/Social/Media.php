<?php

namespace App\Services\Social;

use Illuminate\Support\Facades\Storage;

/** URL publique et chemin local d'un média du disque public. */
class Media
{
    public static function publicUrl(string $path): string
    {
        $base = rtrim(config('services.social.public_media_url') ?: config('app.url'), '/');

        return $base.'/storage/'.ltrim($path, '/');
    }

    /** true si l'URL peut être téléchargée par les serveurs de Meta / TikTok (HTTPS public). */
    public static function isPubliclyReachable(string $url): bool
    {
        $host = parse_url($url, PHP_URL_HOST) ?: '';

        return str_starts_with($url, 'https://') && ! preg_match('/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1)/', $host)
            && ! str_ends_with($host, '.local') && ! str_ends_with($host, '.test');
    }

    public static function absolutePath(string $path): string
    {
        return Storage::disk('public')->path($path);
    }

    /**
     * Fil Instagram : rapport largeur / hauteur entre 4:5 et 1,91:1. Une image hors limites (photo produit 2:3,
     * visuel 9:16…) est adaptée automatiquement au format 4:5 ou 16:9 sur fond flou issu de l'image, sans recadrage
     * ni déformation (même méthode que l'essayage IA). L'image d'origine reste utilisée sur Facebook et TikTok.
     */
    public static function instagramFeedReady(string $path): string
    {
        $abs = self::absolutePath($path);
        $d = \App\Services\ImageTools::dimensions($abs);
        if (! $d || ! $d[1]) {
            return $path;
        }
        $ratio = $d[0] / $d[1];
        [$min, $max] = PlatformRules::RULES['instagram']['feed_ratio'];
        if ($ratio >= $min - 0.01 && $ratio <= $max + 0.01) {
            return $path;
        }
        $target = dirname($path).'/ig-'.pathinfo($path, PATHINFO_FILENAME).'.jpg';
        if (! Storage::disk('public')->exists($target)) {
            $img = \App\Services\ImageTools::load($abs, 2160);
            Storage::disk('public')->put($target, \App\Services\ImageTools::jpeg(\App\Services\ImageTools::render($img, $ratio < $min ? 'portrait' : 'landscape', 'blur'), 92));
        }

        return $target;
    }

    public static function requirePublic(string $path, string $platform): string
    {
        $url = self::publicUrl($path);
        if (! self::isPubliclyReachable($url)) {
            throw new ManualPublicationRequired("{$platform} doit télécharger le média depuis une adresse internet publique, "
                .'que votre LOOKIA n\'a pas encore : téléchargez le média et publiez-le vous-même depuis l\'application, '
                .'ou demandez à votre administrateur d\'activer l\'adresse publique.');
        }

        return $url;
    }
}
