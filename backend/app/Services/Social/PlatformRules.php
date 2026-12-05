<?php

namespace App\Services\Social;

use App\Models\Publication;

/**
 * Règles de publication de chaque réseau (documentation officielle Meta / TikTok, vérifiée le 07/11/2026).
 * Servies au navigateur (GET /social/rules) pour l'aperçu de compatibilité, et appliquées ici avant tout envoi :
 * un contenu refusé d'avance reçoit un message clair au lieu d'une erreur de la plateforme.
 */
class PlatformRules
{
    public const RULES = [
        'instagram' => [
            'name' => 'Instagram', 'types' => ['post', 'story', 'video'],
            'text_max' => 2200, 'hashtags_max' => 30, 'images_max' => 10,
            'feed_ratio' => [0.8, 1.91],          // fil : de 4:5 (portrait) à 1,91:1 (paysage)
            'story_video' => [3, 60, 100],        // stories vidéo : 3 à 60 s, 100 Mo
            'video' => [3, 900, 300],             // Reels : 3 s à 15 min, 300 Mo
            'public_url' => true,                 // Instagram télécharge les médias depuis une adresse HTTPS publique
            'story_text' => false,
        ],
        'facebook' => [
            'name' => 'Facebook', 'types' => ['post', 'story', 'video'],
            'text_max' => 63206, 'images_max' => 10,
            'story_video' => [3, 60, 250],
            'reel' => [3, 90],                    // vidéo verticale de 3 à 90 s : publiée en Reel
            'video' => [1, 14400, 250],
            'public_url' => false,                // les fichiers sont envoyés directement à Facebook
            'story_text' => false,
        ],
        'tiktok' => [
            'name' => 'TikTok', 'types' => ['post', 'video'],
            'title_max' => 90, 'photo_text_max' => 4000, 'video_text_max' => 2200, 'images_max' => 35,
            'video' => [3, 600, 250],             // 3 s à 10 min (limite exacte du créateur : creator_info)
            'public_url' => 'photo',              // photos : téléchargées par TikTok ; vidéos : envoyées par LOOKIA
            'story_text' => false,
        ],
    ];

    public const TYPE_LABELS = ['post' => 'publication photo', 'story' => 'story', 'video' => 'vidéo'];

    public static function forClient(): array
    {
        return ['platforms' => self::RULES, 'video_max_mb' => self::videoMaxMb(), 'image_max_mb' => 20,
            'public_media' => Media::isPubliclyReachable(Media::publicUrl('publications/x.jpg'))];
    }

    public static function videoMaxMb(): int
    {
        return (int) config('services.social.video_max_mb', 250);
    }

    /** Longueur comptée comme TikTok (unités UTF-16). */
    public static function utf16Length(string $s): int
    {
        return intdiv(strlen(mb_convert_encoding($s, 'UTF-16LE', 'UTF-8')), 2);
    }

    public static function hashtagCount(string $text): int
    {
        return preg_match_all('/(^|\s)#[\p{L}\p{N}_]+/u', $text);
    }

    /** Problèmes bloquants pour publier ce contenu sur ce réseau (messages en français, vide = compatible). */
    public static function problems(Publication $pub, string $platform): array
    {
        $r = self::RULES[$platform] ?? null;
        if (! $r) {
            return ['Réseau inconnu.'];
        }
        $name = $r['name'];
        $type = $pub->content_type ?: 'post';
        if (! in_array($type, $r['types'], true)) {
            return ["{$name} ne propose pas de ".self::TYPE_LABELS[$type].' : retirez ce réseau ou changez le type.'];
        }
        $out = [];
        $images = $pub->mediaPaths();
        $video = $pub->video_path;
        $meta = $pub->video_meta ?? [];

        if ($type === 'post') {
            if (! $images) {
                $out[] = 'Ajoutez au moins une image.';
            } elseif (count($images) > $r['images_max']) {
                $out[] = "{$name} accepte {$r['images_max']} images au maximum par publication.";
            }
            // Instagram : les images hors du format du fil sont adaptées automatiquement (Media::instagramFeedReady)
        } elseif ($type === 'story') {
            if (! $video && count($images) !== 1) {
                $out[] = $images ? 'Une story contient une seule image ou une seule vidéo.' : 'Ajoutez une image ou une vidéo pour la story.';
            }
            if ($video) {
                [$min, $max, $mb] = $r['story_video'];
                $out = [...$out, ...self::videoProblems($name, $meta, $min, $max, $mb, 'en story')];
            }
        } else { // video
            if (! $video) {
                $out[] = 'Ajoutez une vidéo.';
            } else {
                [$min, $max, $mb] = $r['video'];
                $out = [...$out, ...self::videoProblems($name, $meta, $min, $max, $mb)];
            }
        }

        $text = $pub->textFor($platform);
        if ($platform === 'instagram' && $type !== 'story') {
            if (mb_strlen($text) > $r['text_max']) {
                $out[] = 'Le texte et les hashtags dépassent 2 200 caractères sur Instagram : raccourcissez-les.';
            }
            if (self::hashtagCount($text) > $r['hashtags_max']) {
                $out[] = 'Instagram accepte 30 hashtags au maximum.';
            }
        }
        if ($platform === 'tiktok') {
            $opt = $pub->platform_options['tiktok'] ?? [];
            // Sans compte TikTok, la publication sera faite par le commerçant : le mode ne se choisit pas
            $connected = \App\Models\SocialAccount::withoutGlobalScopes()->where('merchant_id', $pub->merchant_id)->where('platform', 'tiktok')->exists();
            if ($connected && empty($opt['post_mode'])) {
                $out[] = 'TikTok : choisissez « Publier directement » ou « Envoyer dans l\'app TikTok ».';
            }
            $limit = $type === 'video' ? $r['video_text_max'] : $r['photo_text_max'];
            if (self::utf16Length($text) > $limit) {
                $out[] = 'Le texte dépasse '.number_format($limit, 0, ',', ' ').' caractères sur TikTok.';
            }
            if (self::utf16Length((string) ($opt['title'] ?? '')) > $r['title_max']) {
                $out[] = 'Le titre TikTok dépasse 90 caractères.';
            }
        }

        return $out;
    }

    private static function videoProblems(string $name, array $meta, int $min, int $max, int $mb, string $where = ''): array
    {
        $out = [];
        $duration = (float) ($meta['duration'] ?? 0);
        $suffix = $where ? " {$where}" : '';
        if ($duration > 0 && $duration < $min) {
            $out[] = "{$name} demande une vidéo d'au moins {$min} secondes{$suffix}.";
        }
        if ($duration > $max + 0.5) {
            $out[] = "{$name} accepte au maximum ".self::duration($max)."{$suffix}.";
        }
        if (! empty($meta['size']) && $meta['size'] > $mb * 1_000_000) {
            $out[] = "{$name} accepte au maximum {$mb} Mo{$suffix}.";
        }

        return $out;
    }

    public static function duration(int $seconds): string
    {
        return $seconds >= 60 ? (intdiv($seconds, 60).' min'.($seconds % 60 ? ' '.($seconds % 60).' s' : '')) : "{$seconds} secondes";
    }
}
