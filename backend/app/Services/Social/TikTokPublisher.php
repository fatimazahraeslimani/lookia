<?php

namespace App\Services\Social;

use App\Models\Publication;
use App\Models\SocialAccount;

/**
 * TikTok Content Posting API.
 * - Photos (1 à 35) : /post/publish/content/init/ (media_type PHOTO, PULL_FROM_URL : adresse HTTPS publique vérifiée).
 * - Vidéo : /post/publish/video/init/ (publication directe, scope video.publish) ou /post/publish/inbox/video/init/
 *   (boîte de réception, scope video.upload), source FILE_UPLOAD : LOOKIA envoie le fichier par morceaux (PUT + Content-Range),
 *   aucune adresse publique nécessaire.
 * Exigences TikTok respectées : informations du créateur, confidentialité choisie (aucune valeur par défaut),
 * commentaires / duo / collage désactivés par défaut, divulgation commerciale, étiquette « contenu IA » si l'image vient de l'IA.
 */
class TikTokPublisher implements SocialPublisher
{
    public const PRIVACY = ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'];

    /** Guide « Media Transfer » : un seul morceau jusqu'à 64 Mo, sinon morceaux de 10 Mo (le dernier absorbe le reste). */
    public static function chunks(int $size): array
    {
        if ($size <= 64_000_000) {
            return [$size, 1];
        }
        $chunk = 10_000_000;

        return [$chunk, intdiv($size, $chunk)];
    }

    public function publish(SocialAccount $account, Publication $pub, string $text): PublishResult
    {
        $opt = $pub->platform_options['tiktok'] ?? [];
        $mode = $opt['post_mode'] ?? null;
        if (! in_array($mode, ['DIRECT_POST', 'MEDIA_UPLOAD'], true)) {
            throw new SocialApiException('TikTok : choisissez « Publier directement » ou « Envoyer dans l\'app TikTok ».');
        }
        $direct = $mode === 'DIRECT_POST';
        $postInfo = [];
        $creator = [];
        if ($direct) {
            if (! str_contains((string) $account->scopes, 'video.publish')) {
                throw new SocialApiException('La publication directe n\'est pas autorisée pour ce compte TikTok : choisissez « Envoyer dans l\'app TikTok » ou reconnectez le compte.');
            }
            $privacy = $opt['privacy_level'] ?? null;
            if (! in_array($privacy, self::PRIVACY, true)) {
                throw new SocialApiException('Choisissez qui peut voir la publication TikTok.');
            }
            $creator = TikTokApi::creatorInfo($account);
            if (! empty($creator['creator_username'])) {
                $account->update(['meta' => array_merge($account->meta ?? [], ['username' => $creator['creator_username']])]);
            }
            if (! in_array($privacy, $creator['privacy_level_options'] ?? [], true)) {
                throw new SocialApiException('Cette confidentialité n\'est pas autorisée pour ce compte TikTok : choisissez une option proposée.');
            }
            $brandContent = (bool) ($opt['brand_content_toggle'] ?? false);
            if ($brandContent && $privacy === 'SELF_ONLY') {
                throw new SocialApiException('Un contenu de marque (partenariat rémunéré) ne peut pas être privé sur TikTok.');
            }
            $postInfo = [
                'privacy_level' => $privacy,
                'disable_comment' => ($creator['comment_disabled'] ?? false) || ! ($opt['allow_comment'] ?? false),
                'brand_content_toggle' => $brandContent,
                'brand_organic_toggle' => (bool) ($opt['brand_organic_toggle'] ?? false),
            ];
        }

        return $pub->content_type === 'video'
            ? $this->video($account, $pub, $text, $opt, $direct, $postInfo, $creator)
            : $this->photos($account, $pub, $text, $opt, $direct, $postInfo);
    }

    private function photos(SocialAccount $account, Publication $pub, string $text, array $opt, bool $direct, array $postInfo): PublishResult
    {
        $paths = array_slice($pub->mediaPaths(), 0, 35);
        if (! $paths) {
            throw new SocialApiException('Aucune image à publier.');
        }
        $urls = array_map(fn ($p) => Media::requirePublic($p, 'TikTok'), $paths);
        $postInfo = ['title' => mb_substr((string) ($opt['title'] ?? ''), 0, 90), 'description' => mb_substr($text, 0, 4000)]
            + $postInfo + ($direct ? ['auto_add_music' => (bool) ($opt['auto_add_music'] ?? false)] : []);

        $data = TikTokApi::post($account, '/post/publish/content/init/', [
            'media_type' => 'PHOTO',
            'post_mode' => $direct ? 'DIRECT_POST' : 'MEDIA_UPLOAD',
            'post_info' => $postInfo,
            'source_info' => ['source' => 'PULL_FROM_URL', 'photo_images' => $urls, 'photo_cover_index' => 0],
            'is_aigc' => (bool) $pub->ai_generated,
        ]);
        $publishId = $data['publish_id'] ?? throw new SocialApiException('TikTok n\'a pas renvoyé d\'identifiant de publication.');

        // Suivi court (les photos sont rapides) ; la suite est assurée par lookia:sync-publications
        $state = ['ref' => $publishId];
        for ($i = 0; $i < 3; $i++) {
            usleep((int) config('services.social.poll_ms', 3000) * 1000);
            $result = $this->status($account, $pub, $state);
            if ($result->state !== 'processing') {
                return $result;
            }
        }

        return PublishResult::processing($publishId, 'tt_publish', 'TikTok traite la publication (quelques minutes).');
    }

    private function video(SocialAccount $account, Publication $pub, string $text, array $opt, bool $direct, array $postInfo, array $creator): PublishResult
    {
        $file = $pub->video_path ? Media::absolutePath($pub->video_path) : null;
        if (! $file || ! is_file($file)) {
            throw new SocialApiException('Vidéo introuvable sur le serveur : ajoutez-la de nouveau.');
        }
        $duration = (float) ($pub->video_meta['duration'] ?? 0);
        if ($direct && ! empty($creator['max_video_post_duration_sec']) && $duration > $creator['max_video_post_duration_sec'] + 0.5) {
            throw new SocialApiException('Ce compte TikTok accepte des vidéos de '.PlatformRules::duration((int) $creator['max_video_post_duration_sec']).' au maximum.');
        }
        $size = filesize($file);
        [$chunk, $count] = self::chunks($size);
        $source = ['source' => 'FILE_UPLOAD', 'video_size' => $size, 'chunk_size' => $chunk, 'total_chunk_count' => $count];

        if ($direct) {
            $title = mb_substr($text, 0, 2200);
            while (PlatformRules::utf16Length($title) > 2200) {
                $title = mb_substr($title, 0, -1);
            }
            $data = TikTokApi::post($account, '/post/publish/video/init/', [
                'post_info' => ['title' => $title] + $postInfo + [
                    'disable_duet' => ($creator['duet_disabled'] ?? false) || ! ($opt['allow_duet'] ?? false),
                    'disable_stitch' => ($creator['stitch_disabled'] ?? false) || ! ($opt['allow_stitch'] ?? false),
                    'is_aigc' => (bool) $pub->ai_generated,
                ],
                'source_info' => $source,
            ]);
        } else {
            $data = TikTokApi::post($account, '/post/publish/inbox/video/init/', ['source_info' => $source]);
        }
        $publishId = $data['publish_id'] ?? throw new SocialApiException('TikTok n\'a pas renvoyé d\'identifiant de publication.');
        $uploadUrl = $data['upload_url'] ?? throw new SocialApiException('TikTok n\'a pas ouvert l\'envoi de la vidéo.');

        $mime = str_ends_with(strtolower($file), '.mov') ? 'video/quicktime' : 'video/mp4';
        $fh = fopen($file, 'rb');
        try {
            for ($i = 0; $i < $count; $i++) {
                $first = $i * $chunk;
                $length = $i === $count - 1 ? $size - $first : $chunk;
                fseek($fh, $first);
                TikTokApi::putChunk($uploadUrl, $mime, (string) fread($fh, $length), $first, $size);
            }
        } finally {
            fclose($fh);
        }

        return PublishResult::processing($publishId, 'tt_publish', $direct ? 'TikTok traite la vidéo (quelques minutes).'
            : 'Vidéo envoyée : elle arrive dans votre boîte de réception TikTok, ajoutez-y votre texte puis publiez.');
    }

    /** État d'une publication TikTok (POST /post/publish/status/fetch/). */
    public function status(SocialAccount $account, Publication $pub, array $state): PublishResult
    {
        $ref = (string) $state['ref'];
        $d = TikTokApi::post($account, '/post/publish/status/fetch/', ['publish_id' => $ref]);

        switch ($d['status'] ?? '') {
            case 'PUBLISH_COMPLETE':
                $id = isset(($d['publicaly_available_post_id'] ?? [])[0]) ? (string) $d['publicaly_available_post_id'][0] : null;
                $user = $account->meta['username'] ?? null;
                $url = $id && $user ? "https://www.tiktok.com/@{$user}/".($pub->content_type === 'video' ? 'video' : 'photo')."/{$id}" : null;

                return new PublishResult('published', $id, $ref, $id ? null : 'Publiée sur TikTok (le lien apparaîtra après la modération de TikTok).', $url, 'tt_publish');
            case 'SEND_TO_USER_INBOX':
                return new PublishResult('inbox', null, $ref, 'Envoyée dans votre boîte de réception TikTok : ouvrez l\'app TikTok pour finaliser la publication.', null, 'tt_publish');
            case 'FAILED':
                throw new SocialApiException('TikTok a refusé la publication : '.(TikTokApi::FAIL_REASONS[$d['fail_reason'] ?? ''] ?? 'raison non précisée').'.');
            default:
                return new PublishResult('processing', null, $ref, 'TikTok traite la publication.', null, 'tt_publish');
        }
    }

    public function insights(SocialAccount $account, string $postId): array
    {
        return []; // Statistiques TikTok : nécessitent le scope video.list (non demandé)
    }
}
