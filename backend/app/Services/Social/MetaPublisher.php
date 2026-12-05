<?php

namespace App\Services\Social;

use App\Models\Publication;
use App\Models\SocialAccount;
use Illuminate\Support\Facades\Log;

/**
 * Publication Meta officielle (Graph API).
 * Facebook (Page) :
 * - post : photo multipart sur /{page}/photos, ou photos non publiées + /{page}/feed (attached_media) ;
 * - story photo : photo non publiée puis /{page}/photo_stories ; story vidéo : /{page}/video_stories (start → rupload → finish) ;
 * - vidéo verticale de 3 à 90 s : Reel (/{page}/video_reels start → rupload → finish) ; autre vidéo : /{page}/videos.
 * Instagram (compte professionnel) : conteneur /{ig}/media (image_url / video_url publics) → status_code FINISHED → /media_publish.
 * - story : media_type=STORIES ; vidéo : media_type=REELS (share_to_feed, cover_url) ; carrousel : enfants + CAROUSEL.
 * Les traitements longs (vidéos, conteneurs lents) ne bloquent pas : état « processing » suivi par status().
 */
class MetaPublisher implements SocialPublisher
{
    public function publish(SocialAccount $account, Publication $pub, string $text): PublishResult
    {
        if (! $account->access_token || ! $account->external_id) {
            throw new ReconnectRequired('Compte incomplet : reconnectez-le.');
        }

        return $account->platform === 'facebook' ? $this->facebook($account, $pub, $text) : $this->instagram($account, $pub, $text);
    }

    private function read(string $path): string
    {
        $binary = @file_get_contents(Media::absolutePath($path));

        return $binary !== false ? $binary : throw new SocialApiException('Fichier introuvable sur le serveur : ajoutez de nouveau le média.');
    }

    private function videoFile(Publication $pub): string
    {
        $file = $pub->video_path ? Media::absolutePath($pub->video_path) : null;

        return $file && is_file($file) ? $file : throw new SocialApiException('Vidéo introuvable sur le serveur : ajoutez-la de nouveau.');
    }

    // ------------------------------------------------------------------ Facebook

    private function facebook(SocialAccount $account, Publication $pub, string $text): PublishResult
    {
        $page = $account->external_id;
        $paths = array_slice($pub->mediaPaths(), 0, 10);

        if ($pub->content_type === 'story') {
            if ($pub->video_path) {
                $vid = $this->ruploadStart($account, "{$page}/video_stories", $this->videoFile($pub));
                $res = MetaGraph::post($account, "{$page}/video_stories", ['video_id' => $vid, 'upload_phase' => 'finish']);

                return PublishResult::published(isset($res['post_id']) ? (string) $res['post_id'] : $vid, null, 'Story publiée sur Facebook (visible 24 h).');
            }
            $photo = MetaGraph::upload($account, "{$page}/photos", 'source', $this->read($paths[0] ?? ''), 'lookia.jpg', ['published' => 'false']);
            $res = MetaGraph::post($account, "{$page}/photo_stories", ['photo_id' => $photo['id'] ?? throw new SocialApiException('Facebook n\'a pas accepté l\'image de la story.')]);

            return PublishResult::published(isset($res['post_id']) ? (string) $res['post_id'] : null, null, 'Story publiée sur Facebook (visible 24 h).');
        }

        if ($pub->content_type === 'video') {
            $file = $this->videoFile($pub);
            $m = $pub->video_meta ?? [];
            $duration = (float) ($m['duration'] ?? 0);
            [$min, $max] = PlatformRules::RULES['facebook']['reel'];
            if (($m['height'] ?? 0) > ($m['width'] ?? PHP_INT_MAX) * 1.3 && $duration >= $min && $duration <= $max) {
                $vid = $this->ruploadStart($account, "{$page}/video_reels", $file);
                MetaGraph::post($account, "{$page}/video_reels", ['video_id' => $vid, 'upload_phase' => 'finish',
                    'video_state' => 'PUBLISHED', 'description' => $text]);

                return PublishResult::processing($vid, 'fb_video', 'Facebook prépare le Reel (quelques minutes).');
            }
            $res = MetaGraph::uploadVideo($account, $page, $file, ['description' => $text]);

            return PublishResult::processing((string) ($res['id'] ?? throw new SocialApiException('Facebook n\'a pas accepté la vidéo.')),
                'fb_video', 'Facebook prépare la vidéo (quelques minutes).');
        }

        if (! $paths) {
            throw new SocialApiException('Aucune image à publier.');
        }
        if (count($paths) === 1) {
            $res = MetaGraph::upload($account, "{$page}/photos", 'source', $this->read($paths[0]), 'lookia.jpg', ['message' => $text]);

            return PublishResult::published((string) ($res['post_id'] ?? $res['id']));
        }
        $form = ['message' => $text];
        foreach ($paths as $i => $path) {
            $photo = MetaGraph::upload($account, "{$page}/photos", 'source', $this->read($path), "lookia-{$i}.jpg", ['published' => 'false']);
            $form["attached_media[{$i}]"] = json_encode(['media_fbid' => $photo['id'] ?? throw new SocialApiException('Facebook n\'a pas accepté une des images.')]);
        }
        $post = MetaGraph::post($account, "{$page}/feed", $form);

        return PublishResult::published((string) ($post['id'] ?? throw new SocialApiException('Facebook n\'a pas confirmé la publication.')));
    }

    /** Étape « start » + envoi du fichier sur rupload.facebook.com ; retourne l'identifiant de la vidéo. */
    private function ruploadStart(SocialAccount $account, string $edge, string $file): string
    {
        $start = MetaGraph::post($account, $edge, ['upload_phase' => 'start']);
        $vid = (string) ($start['video_id'] ?? throw new SocialApiException('Facebook n\'a pas ouvert l\'envoi de la vidéo.'));
        $res = MetaGraph::rupload($account, $start['upload_url'] ?? 'https://rupload.facebook.com/video-upload/'.MetaGraph::version($account)."/{$vid}", $file);
        if (($res['success'] ?? false) !== true) {
            throw new SocialApiException('Facebook n\'a pas reçu la vidéo complète : réessayez.');
        }

        return $vid;
    }

    // ------------------------------------------------------------------ Instagram

    private function instagram(SocialAccount $account, Publication $pub, string $text): PublishResult
    {
        $ig = $account->external_id;
        $caption = mb_substr($text, 0, 2200);

        if ($pub->video_path && in_array($pub->content_type, ['video', 'story'], true)) {
            $story = $pub->content_type === 'story';
            $params = ['media_type' => $story ? 'STORIES' : 'REELS', 'video_url' => Media::requirePublic($pub->video_path, 'Instagram')];
            if (! $story) {
                $params += ['caption' => $caption, 'share_to_feed' => 'true'];
                if ($pub->cover_path) {
                    $params['cover_url'] = Media::requirePublic($pub->cover_path, 'Instagram');
                }
            }
            $container = MetaGraph::post($account, "{$ig}/media", $params)['id'] ?? throw new SocialApiException('Instagram n\'a pas accepté la vidéo.');

            return PublishResult::processing((string) $container, 'ig_container', 'Instagram prépare la vidéo (quelques minutes).');
        }

        $paths = array_slice($pub->mediaPaths(), 0, 10);
        if ($pub->content_type !== 'story') {
            $paths = array_map(fn ($p) => Media::instagramFeedReady($p), $paths); // format du fil (4:5 à 1,91:1)
        }
        $urls = array_map(fn ($p) => Media::requirePublic($p, 'Instagram'), $paths);
        if (! $urls) {
            throw new SocialApiException('Aucune image à publier.');
        }
        if ($pub->content_type === 'story') {
            $container = MetaGraph::post($account, "{$ig}/media", ['media_type' => 'STORIES', 'image_url' => $urls[0]])['id'] ?? null;
        } elseif (count($urls) === 1) {
            $container = MetaGraph::post($account, "{$ig}/media", ['image_url' => $urls[0], 'caption' => $caption])['id'] ?? null;
        } else {
            $children = [];
            foreach ($urls as $url) {
                $child = MetaGraph::post($account, "{$ig}/media", ['image_url' => $url, 'is_carousel_item' => 'true'])['id']
                    ?? throw new SocialApiException('Instagram n\'a pas accepté une des images du carrousel.');
                if ($this->wait($account, $child, 60, false) !== 'FINISHED') {
                    throw new TransientApiException('Instagram prépare encore les images du carrousel : réessayez dans quelques minutes.');
                }
                $children[] = $child;
            }
            $container = MetaGraph::post($account, "{$ig}/media", ['media_type' => 'CAROUSEL', 'children' => implode(',', $children), 'caption' => $caption])['id'] ?? null;
        }
        $container = (string) ($container ?? throw new SocialApiException('Instagram n\'a pas créé la publication.'));

        if ($this->wait($account, $container, (int) config('services.social.ig_wait_seconds', 20), false) !== 'FINISHED') {
            return PublishResult::processing($container, 'ig_container', 'Instagram prépare la publication (quelques minutes).');
        }

        return $this->igPublish($account, $container, $pub->content_type === 'story');
    }

    /** Attend un statut final du conteneur pendant $seconds au plus ; ERROR / EXPIRED : erreur explicite. */
    private function wait(SocialAccount $account, string $container, int $seconds, bool $video): string
    {
        $deadline = microtime(true) + $seconds;
        do {
            $status = $this->containerStatus($account, $container, $video);
            if ($status !== 'IN_PROGRESS' || microtime(true) > $deadline) {
                return $status;
            }
            usleep((int) config('services.social.poll_ms', 3000) * 1000);
        } while (true);
    }

    private function containerStatus(SocialAccount $account, string $container, bool $video): string
    {
        $d = MetaGraph::get($account, $container, ['fields' => 'status_code,status']);
        $status = $d['status_code'] ?? 'IN_PROGRESS';
        if (in_array($status, ['ERROR', 'EXPIRED'], true)) {
            Log::warning('Instagram container', ['container' => $container, 'status' => $d['status'] ?? null]);
            throw new SocialApiException($status === 'EXPIRED'
                ? 'Instagram a annulé la préparation (plus de 24 h) : réessayez.'
                : ($video ? 'Instagram a refusé la vidéo : vérifiez le format (MP4 ou MOV, H.264), la durée et la taille.'
                    : 'Instagram a refusé l\'image : formats acceptés JPEG, entre 4:5 (portrait) et 1,91:1 (paysage).'));
        }

        return $status;
    }

    private function igPublish(SocialAccount $account, string $container, bool $story): PublishResult
    {
        $id = (string) (MetaGraph::post($account, "{$account->external_id}/media_publish", ['creation_id' => $container])['id']
            ?? throw new SocialApiException('Instagram n\'a pas confirmé la publication.'));
        $permalink = null;
        if (! $story) {
            try {
                $permalink = MetaGraph::get($account, $id, ['fields' => 'permalink'])['permalink'] ?? null;
            } catch (\Throwable) {
                // lien facultatif
            }
        }

        return PublishResult::published($id, $permalink, $story ? 'Story publiée sur Instagram (visible 24 h).' : null);
    }

    // ------------------------------------------------------------------ Suivi

    public function status(SocialAccount $account, Publication $pub, array $state): PublishResult
    {
        $ref = (string) ($state['ref'] ?? '');
        if (($state['kind'] ?? null) === 'fb_video') {
            $d = MetaGraph::get($account, $ref, ['fields' => 'status,permalink_url']);
            $s = $d['status'] ?? [];
            $vs = $s['video_status'] ?? 'processing';
            if (in_array($vs, ['error', 'upload_failed', 'expired'], true)) {
                Log::warning('Facebook video', ['video' => $ref, 'status' => $s]);
                throw new SocialApiException('Facebook n\'a pas pu traiter la vidéo : vérifiez le format (MP4, H.264), la durée et les dimensions.');
            }
            $published = ($s['publishing_phase']['status'] ?? null) === 'complete' || ($s['publishing_phase']['publish_status'] ?? null) === 'published';
            if ($vs === 'ready' && ($published || ! isset($s['publishing_phase']))) {
                $link = $d['permalink_url'] ?? null;

                return PublishResult::published($ref, $link ? (str_starts_with($link, 'http') ? $link : 'https://www.facebook.com'.$link) : null);
            }

            return new PublishResult('processing', null, $ref, 'Facebook prépare la vidéo.', null, 'fb_video');
        }

        // Conteneur Instagram
        $video = (bool) $pub->video_path;
        $status = $this->containerStatus($account, $ref, $video);
        if ($status === 'FINISHED') {
            return $this->igPublish($account, $ref, $pub->content_type === 'story');
        }
        if ($status === 'PUBLISHED') { // déjà publié (réponse précédente perdue) : jamais republié
            return PublishResult::published(null, null, 'Publiée sur Instagram.');
        }

        return new PublishResult('processing', null, $ref, $video ? 'Instagram prépare la vidéo.' : 'Instagram prépare la publication.', null, 'ig_container');
    }

    public function insights(SocialAccount $account, string $postId): array
    {
        if ($account->platform === 'instagram') {
            $d = MetaGraph::get($account, $postId, ['fields' => 'like_count,comments_count']);

            return ['likes' => $d['like_count'] ?? null, 'comments' => $d['comments_count'] ?? null];
        }
        try {
            $d = MetaGraph::get($account, $postId, ['fields' => 'shares,reactions.summary(true),comments.summary(true)']);

            return ['likes' => $d['reactions']['summary']['total_count'] ?? null,
                'comments' => $d['comments']['summary']['total_count'] ?? null, 'shares' => $d['shares']['count'] ?? null];
        } catch (SocialApiException) { // vidéo / Reel : champs du nœud vidéo
            $d = MetaGraph::get($account, $postId, ['fields' => 'likes.summary(true),comments.summary(true)']);

            return ['likes' => $d['likes']['summary']['total_count'] ?? null, 'comments' => $d['comments']['summary']['total_count'] ?? null];
        }
    }
}
