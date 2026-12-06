<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\ProductImage;
use App\Models\Publication;
use App\Models\SocialAccount;
use App\Models\StudioAsset;
use App\Models\StudioProject;
use App\Models\User;
use App\Services\Social\Mp4Probe;
use App\Services\Social\PublicationService;
use App\Services\Social\TikTokPublisher;
use App\Services\Social\TokenManager;
use App\Services\Social\TransientApiException;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Studio réseaux sociaux v2 : publication fiable (réservation, reprise sans doublon, statut partiel),
 * stories / Reels / vidéos via les API officielles (simulées avec Http::fake), envoi par morceaux,
 * règles de chaque réseau, programmation, onglets, confirmation des connexions OAuth.
 */
class SocialStudioTest extends TestCase
{
    use RefreshDatabase;

    private User $merchant;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Storage::fake('public');
        Storage::fake('local');
        Http::preventStrayRequests();
        config(['services.social.poll_ms' => 1, 'services.social.ig_wait_seconds' => 0, 'app.url' => 'http://localhost:8000',
            'services.social.public_media_url' => 'https://media.lookia.ma', 'services.tiktok.client_key' => 'ck', 'services.tiktok.client_secret' => 'cs']);
        $this->merchant = $this->merchant('m@test.ma');
        Sanctum::actingAs($this->merchant);
    }

    private function merchant(string $email): User
    {
        return User::create(['name' => 'M', 'email' => $email, 'password' => 'Passw0rd1', 'role_id' => 2, 'shop_name' => 'Dar Salma']);
    }

    private function jpeg(int $w, int $h): string
    {
        $img = imagecreatetruecolor($w, $h);
        imagefill($img, 0, 0, imagecolorallocate($img, 181, 83, 47));
        ob_start();
        imagejpeg($img, null, 80);

        return ob_get_clean();
    }

    /** MP4 minimal (ftyp + moov/mvhd + piste vidéo tkhd/hdlr + mdat) pour tester la lecture des en-têtes. */
    private function mp4(int $w, int $h, float $seconds, bool $rotated = false, int $padding = 1024): string
    {
        $box = fn (string $type, string $payload) => pack('N', 8 + strlen($payload)).$type.$payload;
        $mvhd = $box('mvhd', "\0\0\0\0".pack('N4', 0, 0, 1000, (int) round($seconds * 1000)).str_repeat("\0", 80));
        $matrix = $rotated ? pack('N9', 0, 0x00010000, 0, 0xFFFF0000, 0, 0, 0, 0, 0x40000000)
            : pack('N9', 0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000);
        $tkhd = $box('tkhd', "\0\0\0\x03".pack('N5', 0, 0, 1, 0, (int) round($seconds * 1000)).str_repeat("\0", 8).pack('n4', 0, 0, 0, 0).$matrix.pack('N2', $w << 16, $h << 16));
        $hdlr = $box('hdlr', "\0\0\0\0".pack('N', 0).'vide'.str_repeat("\0", 12)."VideoHandler\0");
        $moov = $box('moov', $mvhd.$box('trak', $tkhd.$box('mdia', $hdlr)));

        return $box('ftyp', 'isom'.pack('N', 512).'isomiso2avc1mp41').$moov.$box('mdat', str_repeat("\x11", $padding));
    }

    private function account(string $platform, array $over = []): SocialAccount
    {
        return SocialAccount::create($over + ['platform' => $platform, 'auth_type' => $platform === 'tiktok' ? 'tiktok_login' : 'facebook_login',
            'account_name' => 'Acc', 'external_id' => '123', 'access_token' => 'tok', 'status' => 'connected',
            'token_expires_at' => $platform === 'tiktok' ? now()->addDay() : null, 'refresh_token' => $platform === 'tiktok' ? 'r' : null,
            'refresh_expires_at' => $platform === 'tiktok' ? now()->addDays(100) : null]);
    }

    private function image(string $name, int $w = 1080, int $h = 1350): string
    {
        Storage::disk('public')->put($path = "publications/{$this->merchant->id}/{$name}.jpg", $this->jpeg($w, $h));

        return $path;
    }

    private function video(int $w = 1080, int $h = 1920, float $seconds = 20): array
    {
        Storage::disk('public')->put($path = "publications/{$this->merchant->id}/v-".uniqid().'.mp4', $this->mp4($w, $h, $seconds));

        return ['video_path' => $path, 'video_meta' => ['duration' => $seconds, 'width' => $w, 'height' => $h, 'size' => 2048]];
    }

    private function pub(array $attrs): Publication
    {
        return Publication::create($attrs + ['caption' => 'Nouveau caftan', 'hashtags' => '#caftan', 'status' => 'draft', 'content_type' => 'post']);
    }

    // ------------------------------------------------------------------ Connexions

    public function test_oauth_callback_without_session_then_only_the_right_shop_can_confirm(): void
    {
        config(['services.meta.app_id' => 'app', 'services.meta.app_secret' => 'sec']);
        parse_str(parse_url($this->getJson('/api/social/oauth/facebook/redirect')->json('url'), PHP_URL_QUERY), $q);
        Http::fake([
            'graph.facebook.com/*/oauth/access_token*' => Http::sequence()->push(['access_token' => 'short'])->push(['access_token' => 'long']),
            'graph.facebook.com/*/me/accounts*' => Http::response(['data' => [['id' => '55', 'name' => 'Ma Page', 'access_token' => 'page-tok']]]),
        ]);

        $this->app['auth']->forgetGuards(); // retour de Facebook : aucune session
        $location = $this->get('/api/social/oauth/facebook/callback?'.http_build_query(['code' => 'abc', 'state' => $q['state']]))
            ->assertRedirectContains('oauth=')->headers->get('Location');
        $this->assertSame(0, SocialAccount::withoutGlobalScopes()->count());
        parse_str(parse_url($location, PHP_URL_QUERY), $back);

        Sanctum::actingAs($this->merchant('autre@test.ma')); // une autre boutique ne peut pas récupérer ces Pages
        $this->postJson('/api/social/oauth/complete', ['nonce' => $back['oauth']])->assertStatus(422);
        $this->assertSame(0, SocialAccount::withoutGlobalScopes()->count());
    }

    public function test_first_connection_is_saved_for_the_merchant(): void
    {
        config(['services.meta.app_id' => 'app', 'services.meta.app_secret' => 'sec']);
        parse_str(parse_url($this->getJson('/api/social/oauth/facebook/redirect')->json('url'), PHP_URL_QUERY), $q);
        Http::fake([
            'graph.facebook.com/*/oauth/access_token*' => Http::sequence()->push(['access_token' => 'short'])->push(['access_token' => 'long']),
            'graph.facebook.com/*/me/accounts*' => Http::response(['data' => [['id' => '55', 'name' => 'Ma Page', 'access_token' => 'page-tok']]]),
        ]);
        $this->app['auth']->forgetGuards();
        $location = $this->get('/api/social/oauth/facebook/callback?'.http_build_query(['code' => 'abc', 'state' => $q['state']]))->headers->get('Location');
        parse_str(parse_url($location, PHP_URL_QUERY), $back);

        Sanctum::actingAs($this->merchant);
        $this->postJson('/api/social/oauth/complete', ['nonce' => $back['oauth']])->assertOk()
            ->assertJsonPath('name', 'Facebook')->assertJsonPath('accounts.0.account_name', 'Ma Page');
        $acc = SocialAccount::withoutGlobalScopes()->first();
        $this->assertSame([$this->merchant->id, 'page-tok'], [$acc->merchant_id, $acc->access_token]);
    }

    public function test_unconfigured_network_message_has_no_technical_setting_names(): void
    {
        config(['services.tiktok.client_key' => null]);
        $msg = $this->getJson('/api/social/oauth/tiktok/redirect')->assertStatus(422)->json('message');
        $this->assertStringContainsString('Contactez votre administrateur', $msg);
        $this->assertStringNotContainsString('TIKTOK_', $msg);
        $this->getJson('/api/social/accounts')->assertOk()->assertJsonMissingPath('public_media.base');
    }

    // ------------------------------------------------------------------ Fiabilité

    public function test_publication_is_claimed_once_and_never_sent_twice(): void
    {
        $this->account('facebook');
        $pub = $this->pub(['image_path' => $this->image('a'), 'platforms' => ['facebook']]);
        $this->assertTrue(PublicationService::claim($pub->id));
        $this->assertFalse(PublicationService::claim($pub->id)); // déjà réservée
        $this->postJson("/api/publications/{$pub->id}/publish")->assertStatus(409);
        $this->putJson("/api/publications/{$pub->id}", ['platforms' => ['facebook']])->assertStatus(409);

        // Programmée + clic simultané : un seul envoi
        Http::fake(['graph.facebook.com/*/123/photos' => Http::response(['id' => '9', 'post_id' => '123_9'])]);
        $due = $this->pub(['image_path' => $this->image('b'), 'platforms' => ['facebook'], 'status' => 'scheduled', 'scheduled_at' => now()->subMinute()]);
        $this->artisan('lookia:publish-scheduled')->assertSuccessful();
        $this->postJson("/api/publications/{$due->id}/publish")->assertStatus(422);
        Http::assertSentCount(1);
        $this->assertSame('published', $due->fresh()->status);
    }

    public function test_partial_success_then_retry_only_redoes_the_failed_network(): void
    {
        $this->account('facebook');
        $this->account('instagram', ['auth_type' => 'instagram_login', 'token_expires_at' => now()->addDays(50)]);
        $pub = $this->pub(['image_path' => $this->image('a'), 'platforms' => ['facebook', 'instagram']]);
        Http::fake([
            'graph.facebook.com/*/123/photos' => Http::response(['id' => '9', 'post_id' => '123_9']),
            'graph.instagram.com/*/123/media' => Http::response(['id' => 'c1']),
            'graph.instagram.com/*/c1*' => Http::sequence()->push(['status_code' => 'ERROR'])->push(['status_code' => 'FINISHED']),
            'graph.instagram.com/*/123/media_publish' => Http::response(['id' => 'ig-1']),
            'graph.instagram.com/*/ig-1*' => Http::response(['permalink' => 'https://www.instagram.com/p/abc/']),
        ]);

        $this->postJson("/api/publications/{$pub->id}/publish")->assertOk()->assertJsonPath('status', 'partial')
            ->assertJsonPath('platform_status.facebook.state', 'published')->assertJsonPath('platform_status.instagram.state', 'failed')
            ->assertJsonPath('needs_action', true);
        $this->assertSame(1, $this->getJson('/api/publications/summary')->json('todo'));
        $this->getJson('/api/publications?tab=todo')->assertJsonCount(1, 'data');

        $this->postJson("/api/publications/{$pub->id}/publish")->assertOk()->assertJsonPath('status', 'published')
            ->assertJsonPath('post_urls.instagram', 'https://www.instagram.com/p/abc/');
        Http::assertSentCount(7); // 3 envois au premier passage, 4 au second (Instagram seulement)
        $this->assertSame(1, collect(Http::recorded())->filter(fn ($r) => str_ends_with($r[0]->url(), '/123/photos'))->count());
    }

    public function test_networks_removed_after_editing_no_longer_count(): void
    {
        $this->account('facebook');
        $pub = $this->pub(['image_path' => $this->image('a'), 'platforms' => ['facebook', 'tiktok'], 'status' => 'partial',
            'platform_status' => ['instagram' => ['state' => 'published', 'id' => 'old'], 'tiktok' => ['state' => 'failed']]]);
        // Instagram (déjà publié) puis retiré, Facebook ajouté : la publication n'est pas « en ligne » pour autant
        $this->putJson("/api/publications/{$pub->id}", ['platforms' => ['facebook'], 'caption' => 'x'])->assertOk();
        Http::fake(['graph.facebook.com/*' => Http::response(['error' => ['message' => 'Bad', 'code' => 100]], 400)]);
        $r = $this->postJson("/api/publications/{$pub->id}/publish")->assertOk()->assertJsonPath('status', 'failed');
        $this->assertArrayNotHasKey('instagram', $r->json('platform_status'));
        $this->assertNull($r->json('external_ids'));
    }

    public function test_stuck_publication_is_recovered_keeping_what_was_published(): void
    {
        $pub = $this->pub(['image_path' => $this->image('a'), 'platforms' => ['facebook', 'instagram'], 'status' => 'publishing',
            'locked_at' => now()->subMinutes(30), 'platform_status' => ['facebook' => ['state' => 'published', 'id' => '123_9']]]);
        $this->artisan('lookia:recover-publications')->assertSuccessful();
        $pub->refresh();
        $this->assertSame(['partial', 'published', 'failed'], [$pub->status, $pub->platform_status['facebook']['state'], $pub->platform_status['instagram']['state']]);
        $this->assertStringContainsString('réessayer', $pub->platform_status['instagram']['message']);
    }

    public function test_temporary_errors_never_disconnect_accounts(): void
    {
        $tt = $this->account('tiktok', ['token_expires_at' => now()->subMinute()]);
        Http::fake(['open.tiktokapis.com/v2/oauth/token/' => Http::response('down', 503)]);
        try {
            (new TokenManager)->fresh($tt);
            $this->fail('exception attendue');
        } catch (TransientApiException) {
        }
        $this->assertSame('connected', $tt->fresh()->status);

        // Permission manquante chez Meta : échec clair, le compte reste connecté
        $fb = $this->account('facebook', ['external_id' => '777']);
        Http::fake(['graph.facebook.com/*' => Http::response(['error' => ['message' => '(#200) Requires pages_manage_posts', 'code' => 200]], 403)]);
        $pub = $this->pub(['image_path' => $this->image('p'), 'platforms' => ['facebook'], 'platform_options' => ['account_ids' => ['facebook' => $fb->id]]]);
        $this->postJson("/api/publications/{$pub->id}/publish")->assertJsonPath('platform_status.facebook.state', 'failed')
            ->assertJsonPath('platform_status.facebook.message', fn ($m) => str_contains($m, 'Autorisation manquante'));
        $this->assertSame('connected', $fb->fresh()->status);
    }

    // ------------------------------------------------------------------ Stories, Reels, vidéos

    public function test_instagram_and_facebook_photo_stories(): void
    {
        $this->account('facebook');
        $this->account('instagram', ['auth_type' => 'instagram_login', 'token_expires_at' => now()->addDays(50), 'external_id' => '456']);
        Http::fake([
            'graph.instagram.com/*/456/media' => Http::response(['id' => 's1']),
            'graph.instagram.com/*/s1*' => Http::response(['status_code' => 'FINISHED']),
            'graph.instagram.com/*/456/media_publish' => Http::response(['id' => 'st-1']),
            'graph.facebook.com/*/123/photos' => Http::response(['id' => 'ph1']),
            'graph.facebook.com/*/123/photo_stories' => Http::response(['success' => true, 'post_id' => 'story-9']),
        ]);
        $pub = $this->pub(['content_type' => 'story', 'image_path' => $this->image('s', 1080, 1920), 'platforms' => ['instagram', 'facebook']]);
        $this->postJson("/api/publications/{$pub->id}/publish")->assertOk()->assertJsonPath('status', 'published')
            ->assertJsonPath('platform_status.facebook.id', 'story-9');

        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/456/media') && $r['media_type'] === 'STORIES'
            && str_starts_with($r['image_url'], 'https://media.lookia.ma/storage/') && ! isset($r['caption']));
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/123/photos') && collect($r->data())->contains(fn ($p) => $p['name'] === 'published' && $p['contents'] === 'false'));
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/123/photo_stories') && $r['photo_id'] === 'ph1');
    }

    public function test_instagram_reel_is_followed_until_published(): void
    {
        $this->account('instagram', ['auth_type' => 'instagram_login', 'token_expires_at' => now()->addDays(50)]);
        $pub = $this->pub(['content_type' => 'video', 'cover_path' => $this->image('cover', 1080, 1920), 'platforms' => ['instagram']] + $this->video());
        Http::fake([
            'graph.instagram.com/*/123/media' => Http::response(['id' => 'r1']),
            'graph.instagram.com/*/r1*' => Http::sequence()->push(['status_code' => 'IN_PROGRESS'])->push(['status_code' => 'FINISHED']),
            'graph.instagram.com/*/123/media_publish' => Http::response(['id' => 'reel-1']),
            'graph.instagram.com/*/reel-1*' => Http::response(['permalink' => 'https://www.instagram.com/reel/xyz/']),
        ]);

        $this->postJson("/api/publications/{$pub->id}/publish")->assertOk()->assertJsonPath('status', 'publishing')
            ->assertJsonPath('platform_status.instagram.state', 'processing')->assertJsonPath('platform_status.instagram.kind', 'ig_container');
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/123/media') && $r['media_type'] === 'REELS' && $r['share_to_feed'] === 'true'
            && str_ends_with($r['video_url'], '.mp4') && str_contains($r['cover_url'], 'cover.jpg') && $r['caption'] === "Nouveau caftan\n\n#caftan");

        $this->artisan('lookia:sync-publications')->assertSuccessful(); // IN_PROGRESS
        $this->assertSame('publishing', $pub->fresh()->status);
        $this->artisan('lookia:sync-publications')->assertSuccessful(); // FINISHED -> media_publish
        $pub->refresh();
        $this->assertSame(['published', 'reel-1', 'https://www.instagram.com/reel/xyz/'], [$pub->status, $pub->external_ids['instagram'], $pub->post_urls['instagram']]);
    }

    public function test_facebook_reel_and_video_uploads(): void
    {
        $this->account('facebook');
        Http::fake([
            'graph.facebook.com/*/123/video_reels' => Http::sequence()->push(['video_id' => 'v1', 'upload_url' => 'https://rupload.facebook.com/video-upload/v23.0/v1'])
                ->push(['success' => true]),
            'rupload.facebook.com/*' => Http::response(['success' => true]),
            'graph.facebook.com/*/v1*' => Http::response(['status' => ['video_status' => 'ready', 'publishing_phase' => ['status' => 'complete']], 'permalink_url' => '/reel/v1']),
            'graph-video.facebook.com/*/123/videos' => Http::response(['id' => 'v2']),
        ]);
        $reel = $this->pub(['content_type' => 'video', 'platforms' => ['facebook']] + $this->video(1080, 1920, 30));
        $this->postJson("/api/publications/{$reel->id}/publish")->assertJsonPath('platform_status.facebook.kind', 'fb_video');
        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'rupload.facebook.com') && $r->hasHeader('Authorization', 'OAuth tok')
            && $r->hasHeader('offset', '0') && $r->header('file_size')[0] === (string) strlen($this->mp4(1080, 1920, 30)));
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/123/video_reels') && ($r['upload_phase'] ?? '') === 'finish'
            && $r['video_state'] === 'PUBLISHED' && $r['description'] === "Nouveau caftan\n\n#caftan");
        $this->postJson("/api/publications/{$reel->id}/sync")->assertJsonPath('status', 'published')
            ->assertJsonPath('post_urls.facebook', 'https://www.facebook.com/reel/v1');

        // Vidéo paysage de 2 min : vidéo classique de la Page (multipart « source »)
        $video = $this->pub(['content_type' => 'video', 'platforms' => ['facebook']] + $this->video(1920, 1080, 120));
        $this->postJson("/api/publications/{$video->id}/publish")->assertJsonPath('platform_status.facebook.ref', 'v2');
        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'graph-video.facebook.com') && $r->isMultipart()
            && collect($r->data())->contains(fn ($p) => $p['name'] === 'source'));
    }

    public function test_tiktok_video_is_sent_in_chunks_without_public_address(): void
    {
        config(['services.social.public_media_url' => null]); // pas d'adresse publique : la vidéo part quand même
        $this->account('tiktok', ['scopes' => 'user.info.basic,video.upload,video.publish']);
        Http::fake([
            'open.tiktokapis.com/v2/post/publish/creator_info/query/' => Http::response(['data' => ['creator_username' => 'darsalma',
                'privacy_level_options' => ['SELF_ONLY', 'PUBLIC_TO_EVERYONE'], 'max_video_post_duration_sec' => 600], 'error' => ['code' => 'ok']]),
            'open.tiktokapis.com/v2/post/publish/video/init/' => Http::response(['data' => ['publish_id' => 'pv1', 'upload_url' => 'https://open-upload.tiktokapis.com/video/?upload_id=1'], 'error' => ['code' => 'ok']]),
            'open-upload.tiktokapis.com/*' => Http::response('', 201),
            'open.tiktokapis.com/v2/post/publish/status/fetch/' => Http::response(['data' => ['status' => 'PUBLISH_COMPLETE', 'publicaly_available_post_id' => [7301]], 'error' => ['code' => 'ok']]),
        ]);
        $pub = $this->pub(['content_type' => 'video', 'platforms' => ['tiktok'], 'ai_generated' => false,
            'platform_options' => ['tiktok' => ['post_mode' => 'DIRECT_POST', 'privacy_level' => 'SELF_ONLY']]] + $this->video());
        $size = strlen($this->mp4(1080, 1920, 20));

        $this->postJson("/api/publications/{$pub->id}/publish")->assertJsonPath('platform_status.tiktok.state', 'processing');
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), 'video/init/') && $r['source_info'] === ['source' => 'FILE_UPLOAD',
            'video_size' => $size, 'chunk_size' => $size, 'total_chunk_count' => 1] && $r['post_info']['privacy_level'] === 'SELF_ONLY'
            && $r['post_info']['disable_comment'] === true && $r['post_info']['disable_duet'] === true && $r['post_info']['is_aigc'] === false
            && $r['post_info']['title'] === "Nouveau caftan\n\n#caftan");
        Http::assertSent(fn (Request $r) => $r->method() === 'PUT' && $r->header('Content-Range')[0] === 'bytes 0-'.($size - 1)."/{$size}"
            && $r->header('Content-Type')[0] === 'video/mp4');

        $this->postJson("/api/publications/{$pub->id}/sync")->assertJsonPath('status', 'published')
            ->assertJsonPath('post_urls.tiktok', 'https://www.tiktok.com/@darsalma/video/7301');
        $this->assertSame([10_000_000, 7], TikTokPublisher::chunks(75_000_123)); // gros fichier : morceaux de 10 Mo
        $this->assertSame([5_000, 1], TikTokPublisher::chunks(5_000));
    }

    public function test_tiktok_inbox_video_sends_only_the_file(): void
    {
        $this->account('tiktok', ['scopes' => 'user.info.basic,video.upload']);
        Http::fake([
            'open.tiktokapis.com/v2/post/publish/inbox/video/init/' => Http::response(['data' => ['publish_id' => 'pi', 'upload_url' => 'https://open-upload.tiktokapis.com/u'], 'error' => ['code' => 'ok']]),
            'open-upload.tiktokapis.com/*' => Http::response('', 201),
        ]);
        $pub = $this->pub(['content_type' => 'video', 'platforms' => ['tiktok'], 'platform_options' => ['tiktok' => ['post_mode' => 'MEDIA_UPLOAD']]] + $this->video());
        $this->postJson("/api/publications/{$pub->id}/publish")->assertJsonPath('platform_status.tiktok.state', 'processing')
            ->assertJsonPath('platform_status.tiktok.message', fn ($m) => str_contains($m, 'boîte de réception'));
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), 'inbox/video/init/') && array_keys($r->data()) === ['source_info']);
    }

    // ------------------------------------------------------------------ Envois de fichiers

    public function test_chunked_upload_of_image_and_video(): void
    {
        $bytes = $this->mp4(720, 1280, 12.5, rotated: true);
        $id = $this->postJson('/api/social/uploads', ['name' => 'reel.mp4', 'size' => strlen($bytes), 'type' => 'video/mp4'])->assertCreated()->json('id');
        $half = intdiv(strlen($bytes), 2);
        $send = fn ($i, $b) => $this->post("/api/social/uploads/{$id}/chunks", ['index' => $i, 'chunk' => UploadedFile::fake()->createWithContent('c', $b)], ['Accept' => 'application/json']);
        $send(1, substr($bytes, $half))->assertStatus(409); // dans l'ordre uniquement
        $send(0, substr($bytes, 0, $half))->assertOk();
        $send(1, substr($bytes, $half))->assertOk();
        $v = $this->postJson("/api/social/uploads/{$id}/complete")->assertCreated()->assertJsonPath('kind', 'video')
            ->assertJsonPath('duration', 12.5)->assertJsonPath('width', 1280)->assertJsonPath('height', 720)->json();
        Storage::disk('public')->assertExists($v['path']);

        $jpg = $this->jpeg(1600, 2000);
        $id = $this->postJson('/api/social/uploads', ['name' => 'a.png', 'size' => strlen($jpg), 'type' => 'image/png'])->json('id');
        $send = fn ($i, $b) => $this->post("/api/social/uploads/{$id}/chunks", ['index' => $i, 'chunk' => UploadedFile::fake()->createWithContent('c', $b)], ['Accept' => 'application/json']);
        $send(0, $jpg)->assertOk();
        $img = $this->postJson("/api/social/uploads/{$id}/complete")->assertCreated()->assertJsonPath('kind', 'image')->json();
        $this->assertStringEndsWith('.jpg', $img['path']);
        $this->assertSame([1536, 1920], [$img['width'], $img['height']]); // JPEG, 1920 px au plus

        // Contenu qui ne correspond pas au type annoncé : refusé
        $id = $this->postJson('/api/social/uploads', ['name' => 'x.mp4', 'size' => strlen($jpg), 'type' => 'video/mp4'])->json('id');
        $this->post("/api/social/uploads/{$id}/chunks", ['index' => 0, 'chunk' => UploadedFile::fake()->createWithContent('c', $jpg)], ['Accept' => 'application/json']);
        $this->postJson("/api/social/uploads/{$id}/complete")->assertStatus(422);
        $this->postJson('/api/social/uploads', ['name' => 'big.mp4', 'size' => 400_000_000, 'type' => 'video/mp4'])->assertStatus(422);
        $this->postJson('/api/social/uploads', ['name' => 'x.gif', 'size' => 10, 'type' => 'image/gif'])->assertStatus(422);
    }

    public function test_mp4_probe_reads_duration_dimensions_and_rotation(): void
    {
        $f = tempnam(sys_get_temp_dir(), 'mp4');
        file_put_contents($f, $this->mp4(1920, 1080, 61.25));
        $this->assertSame(['duration' => 61.25, 'width' => 1920, 'height' => 1080], Mp4Probe::probe($f));
        file_put_contents($f, $this->mp4(1920, 1080, 8, rotated: true));
        $this->assertSame([1080, 1920], array_values(array_slice(Mp4Probe::probe($f), 1)));
        // MP4 fragmenté (export web, Pexels) : mvhd = 0, durée = somme des échantillons des fragments
        $box = fn (string $type, string $payload) => pack('N', 8 + strlen($payload)).$type.$payload;
        $tkhd = $box('tkhd', "\0\0\0\x03".pack('N5', 0, 0, 1, 0, 0).str_repeat("\0", 8).pack('n4', 0, 0, 0, 0)
            .pack('N9', 0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000).pack('N2', 720 << 16, 1280 << 16));
        $mdia = $box('mdia', $box('mdhd', "\0\0\0\0".pack('N4', 0, 0, 12800, 0)."\0\0\0\0").$box('hdlr', "\0\0\0\0".pack('N', 0).'vide'.str_repeat("\0", 13)));
        $moov = $box('moov', $box('mvhd', "\0\0\0\0".pack('N4', 0, 0, 1000, 0).str_repeat("\0", 80)).$box('trak', $tkhd.$mdia)
            .$box('mvex', $box('trex', "\0\0\0\0".pack('N5', 1, 1, 512, 0, 0))));
        $frag1 = $box('moof', $box('traf', $box('tfhd', pack('N2', 0x020000, 1)).$box('trun', pack('N3', 0x000101, 3, 0).pack('N3', 12800, 12800, 12800))));
        $frag2 = $box('moof', $box('traf', $box('tfhd', pack('N2', 0x020000, 1)).$box('trun', pack('N3', 0x000001, 50, 0))));
        file_put_contents($f, $box('ftyp', 'isom'.pack('N', 512).'isomiso2').$moov.$frag1.$box('mdat', 'x').$frag2.$box('mdat', 'y'));
        $this->assertSame(['duration' => 5.0, 'width' => 720, 'height' => 1280], Mp4Probe::probe($f)); // (3 × 12800 + 50 × 512) / 12800

        file_put_contents($f, $this->jpeg(100, 100));
        $this->assertNull(Mp4Probe::probe($f));
        @unlink($f);
    }

    // ------------------------------------------------------------------ Règles, programmation, onglets

    public function test_network_rules_are_checked_before_publishing(): void
    {
        $story = $this->image('tall', 1080, 1920);
        // Image 9:16 (ou photo produit 2:3) dans le fil Instagram : adaptée en 4:5 sur fond flou, sans recadrage
        $this->account('instagram', ['auth_type' => 'instagram_login', 'token_expires_at' => now()->addDays(50)]);
        Http::fake([
            'graph.instagram.com/*/123/media' => Http::response(['id' => 'c9']),
            'graph.instagram.com/*/c9*' => Http::response(['status_code' => 'FINISHED']),
            'graph.instagram.com/*/123/media_publish' => Http::response(['id' => 'ig-9']),
            'graph.instagram.com/*/ig-9*' => Http::response(['permalink' => 'https://www.instagram.com/p/x/']),
        ]);
        $pub = $this->pub(['image_path' => $story, 'platforms' => ['instagram']]);
        $this->postJson("/api/publications/{$pub->id}/publish")->assertOk()->assertJsonPath('status', 'published');
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/123/media') && str_contains($r['image_url'], '/ig-tall.jpg'));
        $this->assertSame([1080, 1350], array_slice(getimagesize(Storage::disk('public')->path("publications/{$this->merchant->id}/ig-tall.jpg")), 0, 2));
        Storage::disk('public')->assertExists($story); // l'original reste pour Facebook et TikTok
        // TikTok ne propose pas de stories
        $s = $this->pub(['content_type' => 'story', 'image_path' => $story, 'platforms' => ['tiktok'], 'platform_options' => ['tiktok' => ['post_mode' => 'MEDIA_UPLOAD']]]);
        $this->postJson("/api/publications/{$s->id}/publish")->assertStatus(422)->assertJsonValidationErrors('platforms.tiktok');
        // Plus de 30 hashtags, ou texte + hashtags au-delà de 2 200 caractères
        $tags = implode(' ', array_map(fn ($i) => "#tag{$i}", range(1, 31)));
        $h = $this->pub(['image_path' => $this->image('h'), 'platforms' => ['instagram'], 'hashtags' => $tags]);
        $this->postJson("/api/publications/{$h->id}/publish")->assertStatus(422)->assertJsonPath('errors', fn ($e) => str_contains($e['platforms.instagram'][0], '30 hashtags'));
        $l = $this->pub(['image_path' => $this->image('l'), 'platforms' => ['instagram'], 'caption' => str_repeat('a', 2190), 'hashtags' => '#caftan #maroc']);
        $this->postJson("/api/publications/{$l->id}/publish")->assertStatus(422)->assertJsonPath('errors', fn ($e) => str_contains($e['platforms.instagram'][0], '2 200'));
        // TikTok sans compte : publication à faire soi-même, aucun réglage exigé
        $t = $this->pub(['image_path' => $this->image('t'), 'platforms' => ['tiktok']]);
        $this->postJson("/api/publications/{$t->id}/publish")->assertOk()->assertJsonPath('platform_status.tiktok.state', 'manual');
        // TikTok connecté : le mode doit être choisi
        $this->account('tiktok', ['external_id' => 'tt1']);
        $t2 = $this->pub(['image_path' => $this->image('t2'), 'platforms' => ['tiktok']]);
        $this->postJson("/api/publications/{$t2->id}/publish")->assertStatus(422)->assertJsonPath('errors', fn ($e) => str_contains($e['platforms.tiktok'][0], 'Publier directement'));
        $this->getJson('/api/social/rules')->assertOk()->assertJsonPath('platforms.tiktok.types', ['post', 'video']);
    }

    public function test_schedule_unschedule_and_timezone_offsets(): void
    {
        $img = ProductImage::create(['product_id' => Product::create(['sku' => 'CF-1', 'name' => 'Caftan', 'purchase_price' => 100, 'sale_price' => 300,
            'quantity' => 2, 'min_threshold' => 1])->id, 'path' => 'products/x/caftan.png', 'is_main' => true]);
        Storage::disk('public')->put('products/x/caftan.png', $this->jpeg(1080, 1350));
        $this->postJson('/api/publications', ['media' => [['source' => 'product_image', 'id' => $img->id]], 'platforms' => ['facebook'],
            'scheduled_at' => now()->subHour()->toIso8601String()])->assertStatus(422)
            ->assertJsonPath('errors.scheduled_at.0', 'Choisissez une date et une heure à venir.');

        $at = now()->addDays(2)->setTime(10, 0)->setTimezone('Africa/Casablanca');
        $pub = $this->postJson('/api/publications', ['media' => [['source' => 'product_image', 'id' => $img->id]], 'platforms' => ['facebook'],
            'caption' => 'Bientôt', 'scheduled_at' => $at->toIso8601String()])->assertCreated()->assertJsonPath('status', 'scheduled')->json();
        $this->assertTrue(Publication::find($pub['id'])->scheduled_at->eq($at)); // décalage horaire respecté
        $this->assertStringStartsWith("publications/{$this->merchant->id}/", $pub['image_path']); // copie JPEG propre à la publication
        $this->assertFalse($pub['ai_generated']);
        $this->assertSame(1, $this->getJson('/api/publications/summary')->json('scheduled'));

        // Modifier le texte garde la programmation ; vider la date la retire
        $this->putJson("/api/publications/{$pub['id']}", ['platforms' => ['facebook'], 'caption' => 'Modifié'])->assertJsonPath('status', 'scheduled');
        $this->putJson("/api/publications/{$pub['id']}", ['platforms' => ['facebook'], 'scheduled_at' => null])
            ->assertJsonPath('status', 'draft')->assertJsonPath('scheduled_at', null);
        $this->getJson('/api/publications?tab=drafts')->assertJsonCount(1, 'data');
    }

    public function test_manual_confirmation_per_network_and_duplicate(): void
    {
        $pub = $this->pub(['image_path' => $this->image('a'), 'platforms' => ['facebook', 'instagram'], 'status' => 'partial',
            'published_at' => now(), 'platform_status' => ['facebook' => ['state' => 'published', 'id' => '1_2'], 'instagram' => ['state' => 'manual']]]);
        $this->postJson("/api/publications/{$pub->id}/mark-published", ['platforms' => ['instagram']])->assertOk()
            ->assertJsonPath('status', 'published')->assertJsonPath('platform_status.instagram.state', 'published_manually')
            ->assertJsonPath('platform_status.facebook.id', '1_2');
        $this->postJson("/api/publications/{$pub->id}/mark-published")->assertStatus(422); // déjà en ligne

        $copy = $this->postJson("/api/publications/{$pub->id}/duplicate")->assertCreated()->json();
        $this->assertSame(['draft', null, null], [$copy['status'], $copy['platform_status'], $copy['published_at']]);
    }

    // ------------------------------------------------------------------ Studio

    public function test_studio_publish_reuses_the_draft_and_respects_an_empty_text(): void
    {
        $src = $this->image('src');
        $project = StudioProject::create(['user_id' => $this->merchant->id, 'title' => 'Story', 'format' => 'story', 'source_type' => 'upload',
            'source_path' => $src, 'export_paths' => [$this->image('exp', 1080, 1920)], 'status' => 'ready',
            'content' => ['captions' => ['Légende IA'], 'hashtags' => ['#ia']], 'design' => ['background' => ['mode' => 'ai']]]);
        $first = $this->postJson("/api/studio/projects/{$project->id}/publication", ['caption' => '', 'hashtags' => ''])->assertCreated()->json();
        $this->assertSame(['story', null, null, true], [$first['content_type'], $first['caption'], $first['hashtags'], $first['ai_generated']]);
        $again = $this->postJson("/api/studio/projects/{$project->id}/publication", ['caption' => 'Mon texte'])->assertOk()->json();
        $this->assertSame([$first['id'], 'Mon texte'], [$again['id'], $again['caption']]);
        $this->assertSame(1, Publication::count());
        $this->assertNotContains('tiktok', $again['platforms']);
        $this->getJson('/api/studio/projects')->assertJsonPath('data.0.publication.status', 'draft')->assertJsonMissingPath('data.0.design');
    }

    public function test_studio_square_format_quota_and_stuck_backgrounds(): void
    {
        $r = $this->post('/api/studio/projects', ['source_type' => 'upload', 'format' => 'square',
            'image' => UploadedFile::fake()->image('p.jpg', 800, 800)], ['Accept' => 'application/json'])->assertCreated();
        $this->assertSame([1080, 1080], $r->json('size'));
        $id = $r->json('id');

        $used = $this->getJson('/api/studio/config')->json('used_today');
        $this->postJson("/api/studio/projects/{$id}/backgrounds")->assertStatus(422); // ni description ni textes
        $this->assertSame($used, $this->getJson('/api/studio/config')->json('used_today')); // quota non consommé

        $asset = StudioAsset::create(['merchant_id' => $this->merchant->id, 'studio_project_id' => $id, 'kind' => 'background', 'prompt' => 'x',
            'width' => 1080, 'height' => 1080, 'provider' => 'pollinations', 'status' => 'processing']);
        StudioAsset::whereKey($asset->id)->update(['updated_at' => now()->subMinutes(15)]);
        $this->getJson("/api/studio/projects/{$id}")->assertJsonPath('assets.0.status', 'failed')
            ->assertJsonPath('assets.0.message', 'Création interrompue : relancez-la.');
    }
}
