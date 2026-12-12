<?php

namespace Tests\Feature;

use App\Models\GeneratedImage;
use App\Models\Publication;
use App\Models\SocialAccount;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * IntÃ©grations IA et rÃ©seaux sociaux. Les API externes sont simulÃ©es avec Http::fake
 * pour vÃ©rifier les requÃªtes envoyÃ©es, le traitement des rÃ©ponses et des erreurs.
 * (Les appels rÃ©els nÃ©cessitent les clÃ©s d'API : voir README.)
 */
class IntegrationsTest extends TestCase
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
        config(['services.tryon.poll_ms' => 1, 'services.social.poll_ms' => 1, 'app.url' => 'http://localhost:8000',
            'services.social.public_media_url' => null]);
        $this->merchant = User::create(['name' => 'M', 'email' => 'm@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2, 'shop_name' => 'Shop']);
        Sanctum::actingAs($this->merchant);
    }

    private function jpeg(int $w = 600, int $h = 900): string
    {
        $img = imagecreatetruecolor($w, $h);
        imagefill($img, 0, 0, imagecolorallocate($img, 120, 90, 200));
        ob_start();
        imagejpeg($img);

        return ob_get_clean();
    }

    private function person(): int
    {
        return $this->postJson('/api/tryon/personal', ['photo' => UploadedFile::fake()->image('p.jpg', 600, 900), 'consent' => '1'])->assertCreated()->json('id');
    }

    private function generate(array $extra = [])
    {
        return $this->postJson('/api/tryon/generations', ['personal_image_id' => $this->person(),
            'garment' => UploadedFile::fake()->image('g.jpg', 500, 500)] + $extra);
    }

    // ------------------------------------------------------------------ Essayage IA

    public function test_tryon_is_unavailable_without_provider_and_never_fakes_a_result(): void
    {
        config(['services.tryon.driver' => 'fashn', 'services.tryon.fashn_key' => null]);
        $this->getJson('/api/tryon/config')->assertJsonPath('configured', false)->assertJsonPath('missing.0', 'FASHN_API_KEY');
        $this->generate()->assertStatus(503);
        $this->assertSame(0, GeneratedImage::count());
    }

    public function test_fashn_tryon_generates_real_result_and_applies_format(): void
    {
        config(['services.tryon.driver' => 'fashn', 'services.tryon.fashn_key' => 'fa-test']);
        Http::fake([
            'api.fashn.ai/v1/run' => Http::response(['id' => 'pred-1', 'error' => null]),
            'api.fashn.ai/v1/status/pred-1' => Http::sequence()->push(['id' => 'pred-1', 'status' => 'processing'])
                ->push(['id' => 'pred-1', 'status' => 'completed', 'output' => ['https://cdn.fashn.ai/pred-1/output_0.jpg']]),
            'cdn.fashn.ai/*' => Http::response($this->jpeg(600, 900), 200, ['Content-Type' => 'image/jpeg']),
        ]);

        $gen = $this->generate(['category' => 'tops', 'quality' => 'quality', 'format' => 'square'])->assertStatus(202)->json();
        $g = GeneratedImage::find($gen['id']);
        $this->assertSame('completed', $g->status, (string) $g->error_message);
        $this->assertSame('fashn', $g->provider);
        $this->assertSame('pred-1', $g->provider_job_id);
        $this->assertFalse($g->is_demo);
        Storage::disk('public')->assertExists($g->result_path);
        [$w, $h] = getimagesizefromstring(Storage::disk('public')->get($g->result_path));
        $this->assertSame($w, $h, 'Format carrÃ© appliquÃ© sans recadrer le sujet');

        Http::assertSent(fn (Request $r) => $r->url() === 'https://api.fashn.ai/v1/run'
            && $r->hasHeader('Authorization', 'Bearer fa-test')
            && $r['model_name'] === 'tryon-v1.6' && $r['inputs']['category'] === 'tops' && $r['inputs']['mode'] === 'quality'
            && str_starts_with($r['inputs']['model_image'], 'data:image/jpeg;base64,'));
    }

    // ------------------------------------------------------------------ Formats de sortie (post-traitement)

    /** Sortie du modèle simulée : 768×1024 (3:4, comme IDM-VTON), colonne gauche verte pour vérifier l'absence de recadrage. */
    private function fakeFashnOutput(int $w = 768, int $h = 1024): void
    {
        $img = imagecreatetruecolor($w, $h);
        imagefill($img, 0, 0, imagecolorallocate($img, 120, 90, 200));
        imagefilledrectangle($img, 0, 0, 15, $h - 1, imagecolorallocate($img, 0, 200, 0));
        ob_start();
        imagejpeg($img, null, 95);
        $out = ob_get_clean();
        config(['services.tryon.driver' => 'fashn', 'services.tryon.fashn_key' => 'fa-test']);
        Http::fake([
            'api.fashn.ai/v1/run' => Http::response(['id' => 'pred-f', 'error' => null]),
            'api.fashn.ai/v1/status/pred-f' => Http::response(['id' => 'pred-f', 'status' => 'completed', 'output' => ['https://cdn.fashn.ai/pred-f/out.jpg']]),
            'cdn.fashn.ai/*' => Http::response($out, 200, ['Content-Type' => 'image/jpeg']),
        ]);
    }

    private function sizeOf(string $path): array
    {
        return array_slice(getimagesizefromstring(Storage::disk('public')->get($path)), 0, 2);
    }

    public function test_tryon_is_generated_once_and_formats_are_derived_without_new_generation(): void
    {
        $this->fakeFashnOutput();
        $id = $this->generate(['format' => 'vertical'])->assertStatus(202)->json('id');
        $g = GeneratedImage::find($id);
        $this->assertSame('completed', $g->status, (string) $g->error_message);
        $this->assertNull($g->stage);
        Storage::disk('public')->assertExists($g->original_path);
        $this->assertSame([768, 1024], $this->sizeOf($g->original_path), 'Sortie brute du modèle conservée');
        $this->assertSame([768, 1024], [$g->original_width, $g->original_height]);
        $this->assertSame([600, 900], [$g->source_width, $g->source_height], 'Dimensions de la photo importée');
        $this->assertSame([1080, 1920], $this->sizeOf($g->result_path));
        $this->assertTrue($g->reformattable);

        $sent = count(Http::recorded());
        $used = $this->getJson('/api/tryon/config')->json('used_today');
        Queue::fake();

        $expected = ['square' => [1080, 1080], 'portrait' => [1080, 1350], 'vertical' => [1080, 1920], 'landscape' => [1920, 1080],
            // "Original" : rapport de la photo importée (2:3), à la résolution native, sans réduire l'image générée
            'original' => [768, 1152]];
        foreach ($expected as $format => $size) {
            foreach (['blur', 'solid'] as $fill) {
                $res = $this->patchJson("/api/tryon/generations/{$id}/format", ['format' => $format, 'fill' => $fill])
                    ->assertOk()->assertJsonPath('format', $format)->assertJsonPath('fill', $fill);
                $path = GeneratedImage::find($id)->result_path;
                $this->assertSame($size, $this->sizeOf($path), "{$format} / {$fill}");
                $this->assertStringEndsWith($path, $res->json('result_url'));
            }
        }

        // Aucun appel au fournisseur IA, aucune tâche, quota inchangé
        $this->assertCount($sent, Http::recorded());
        Queue::assertNothingPushed();
        $this->assertSame($used, $this->getJson('/api/tryon/config')->json('used_today'));
        $this->assertSame(1, GeneratedImage::count());
        Storage::disk('public')->assertExists($g->original_path);
        $this->assertCount(2, Storage::disk('public')->files('generated/'.$g->merchant_id), 'Original + rendu courant uniquement');

        // Sujet entier : la colonne verte de gauche est visible en 16:9 (image centrée, mise à l'échelle 1080/1024)
        $this->patchJson("/api/tryon/generations/{$id}/format", ['format' => 'landscape', 'fill' => 'solid'])->assertOk();
        $out = imagecreatefromstring(Storage::disk('public')->get(GeneratedImage::find($id)->result_path));
        $c = imagecolorsforindex($out, imagecolorat($out, intdiv(1920 - 810, 2) + 4, 540));
        $this->assertGreaterThan(150, $c['green']);
        $this->assertLessThan(80, $c['red']);

        // Téléchargement d'un autre format à la volée, sans l'enregistrer
        $dl = $this->get("/api/tryon/generations/{$id}/download?format=square&fill=blur")->assertOk();
        $this->assertSame([1080, 1080], array_slice(getimagesizefromstring($dl->getContent()), 0, 2));
        $this->assertSame('landscape', GeneratedImage::find($id)->format);
    }

    public function test_reformat_keeps_files_used_by_publications_and_handles_legacy_results(): void
    {
        $this->fakeFashnOutput();
        $id = $this->generate(['format' => 'square'])->json('id');
        $first = GeneratedImage::find($id)->result_path;
        Publication::create(['image_path' => $first, 'generated_image_id' => $id, 'platforms' => ['instagram'], 'status' => 'draft']);

        $this->patchJson("/api/tryon/generations/{$id}/format", ['format' => 'portrait'])->assertOk();
        Storage::disk('public')->assertExists($first); // encore utilisé par la publication
        $second = GeneratedImage::find($id)->result_path;
        $this->patchJson("/api/tryon/generations/{$id}/format", ['format' => 'vertical'])->assertOk();
        Storage::disk('public')->assertMissing($second); // rendu intermédiaire libéré

        $this->patchJson("/api/tryon/generations/{$id}/format", ['format' => 'panorama'])->assertStatus(422);

        // Ancienne génération sans original conservé
        Storage::disk('public')->put('generated/legacy/a.jpg', $this->jpeg(600, 600));
        $base = ['personal_image_id' => GeneratedImage::find($id)->personal_image_id, 'garment_path' => 'garments/x.jpg', 'status' => 'completed', 'result_path' => 'generated/legacy/a.jpg'];
        $legacySquare = GeneratedImage::create($base + ['format' => 'square']);
        $this->assertFalse($legacySquare->fresh()->reformattable);
        $this->patchJson("/api/tryon/generations/{$legacySquare->id}/format", ['format' => 'vertical'])->assertStatus(422);

        $legacyOriginal = GeneratedImage::create($base + ['format' => 'original']);
        $this->patchJson("/api/tryon/generations/{$legacyOriginal->id}/format", ['format' => 'vertical'])->assertOk();
        $l = $legacyOriginal->fresh();
        $this->assertSame('generated/legacy/a.jpg', $l->original_path);
        $this->assertSame([1080, 1920], $this->sizeOf($l->result_path));

        // Suppression : le fichier de la publication reste disponible
        $this->deleteJson("/api/tryon/generations/{$id}")->assertNoContent();
        Storage::disk('public')->assertExists($first);
    }

    public function test_fashn_failure_is_reported_with_clear_message(): void
    {
        config(['services.tryon.driver' => 'fashn', 'services.tryon.fashn_key' => 'fa-test']);
        Http::fake([
            'api.fashn.ai/v1/run' => Http::response(['id' => 'p2', 'error' => null]),
            'api.fashn.ai/v1/status/p2' => Http::response(['id' => 'p2', 'status' => 'failed', 'error' => ['name' => 'PoseError', 'message' => 'no pose']]),
        ]);
        $id = $this->generate()->assertStatus(202)->json('id');
        $g = GeneratedImage::find($id);
        $this->assertSame('failed', $g->status);
        $this->assertStringContainsString('pose', mb_strtolower($g->error_message));
        $this->assertNull($g->result_path);
    }

    public function test_replicate_tryon(): void
    {
        config(['services.tryon.driver' => 'replicate', 'services.tryon.replicate_token' => 'r8_test']);
        Http::fake([
            'api.replicate.com/v1/predictions' => Http::response(['id' => 'rep-1', 'status' => 'succeeded', 'output' => 'https://replicate.delivery/x/out.jpg',
                'urls' => ['get' => 'https://api.replicate.com/v1/predictions/rep-1']], 201),
            'replicate.delivery/*' => Http::response($this->jpeg(), 200),
        ]);
        $res = $this->generate(['category' => 'one-pieces']);
        $res->assertStatus(202);
        $id = $res->json('id');
        $this->assertSame('completed', GeneratedImage::find($id)->status);
        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'predictions') && $r->method() === 'POST'
            && $r['input']['category'] === 'dresses' && $r->hasHeader('Prefer', 'wait=60')
            && $r['version'] === config('services.tryon.replicate_version'));
    }


    public function test_huggingface_free_tryon_via_gradio_api(): void
    {
        config(['services.tryon.driver' => 'huggingface', 'services.tryon.hf_space_url' => 'https://space.hf.space', 'services.tryon.hf_token' => 'hf_test',
            'services.tryon.hf_fallback_url' => 'none']);
        $sse = fn (string $ev, array $completed) => 'data: '.json_encode(['msg' => 'estimation', 'event_id' => $ev, 'rank' => 0])."\n\n"
            .'data: '.json_encode(['msg' => 'process_starts', 'event_id' => $ev])."\n\n"
            .'data: '.json_encode(['msg' => 'process_completed', 'event_id' => $ev] + $completed)."\n\n"
            .'data: '.json_encode(['msg' => 'close_stream', 'event_id' => null])."\n\n";
        $config = ['dependencies' => [['id' => 0, 'api_name' => 'other'], ['id' => 3, 'api_name' => 'tryon']]]; // Gradio 4 : pas de préfixe
        Http::fake([
            'space.hf.space/config' => Http::response($config),
            'space.hf.space/upload' => Http::response(['/tmp/p.jpg', '/tmp/g.jpg']),
            'space.hf.space/queue/join' => Http::response(['event_id' => 'ev1']),
            'space.hf.space/queue/data*' => Http::response($sse('ev1', ['success' => true, 'output' => ['data' => [
                ['path' => '/tmp/out.png', 'url' => 'https://space.hf.space/file=/tmp/out.png'], ['path' => '/tmp/m.png']]]]), 200, ['Content-Type' => 'text/event-stream']),
            'space.hf.space/file=*' => Http::response($this->jpeg(768, 1024), 200),
        ]);
        $id = $this->generate(['category' => 'tops', 'quality' => 'quality'])->assertStatus(202)->json('id');
        $g = GeneratedImage::find($id);
        $this->assertSame(['completed', 'huggingface'], [$g->status, $g->provider], (string) $g->error_message);
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/queue/join') && $r['fn_index'] === 3 && $r['data'][5] === 40 && $r['data'][3] === true
            && $r['data'][0]['background']['path'] === '/tmp/p.jpg' && $r['data'][1]['path'] === '/tmp/g.jpg' && $r->hasHeader('Authorization', 'Bearer hf_test'));

        // Quota ZeroGPU épuisé (Gradio 5, préfixe /gradio_api) : message réel traduit, délai indiqué, aucun résultat
        config(['services.tryon.hf_space_url' => 'https://space2.hf.space']);
        Http::fake([
            'space2.hf.space/config' => Http::response(['api_prefix' => '/gradio_api', 'dependencies' => [['id' => 2, 'api_name' => 'tryon']]]),
            'space2.hf.space/gradio_api/upload' => Http::response(['/a', '/b']),
            'space2.hf.space/gradio_api/queue/join' => Http::response(['event_id' => 'ev2']),
            'space2.hf.space/gradio_api/queue/data*' => Http::response($sse('ev2', ['success' => false, 'title' => 'ZeroGPU quota exceeded',
                'output' => ['error' => 'You have exceeded your ZeroGPU quota (90s requested vs. 0s left). Try again in 0:12:30.']])),
        ]);
        $g2 = GeneratedImage::find($this->generate(['category' => 'tops'])->json('id'));
        $this->assertSame('failed', $g2->status);
        $this->assertStringContainsString('Quota GPU', $g2->error_message);
        $this->assertStringContainsString('13 minutes', $g2->error_message);

        // Bas / robes : refusé explicitement (le service gratuit ne gère que les hauts)
        $g3 = GeneratedImage::find($this->generate(['category' => 'bottoms'])->json('id'));
        $this->assertStringContainsString('hauts', $g3->error_message);
    }

    public function test_huggingface_falls_back_to_kolors_when_zerogpu_quota_is_exhausted(): void
    {
        config(['services.tryon.driver' => 'huggingface', 'services.tryon.hf_space_url' => 'https://idm.hf.space', 'services.tryon.hf_token' => 'hf_test',
            'services.tryon.hf_fallback_url' => 'https://kolors.hf.space']);
        $sse = fn (string $ev, array $completed) => 'data: '.json_encode(['msg' => 'process_completed', 'event_id' => $ev] + $completed)."\n\n";
        $kolorsCalls = 0;
        $kolorsBusyFirst = true;
        $kolorsAlwaysBusy = false;
        Http::fake([
            'idm.hf.space/config' => Http::response(['dependencies' => [['id' => 3, 'api_name' => 'tryon']]]),
            'idm.hf.space/upload' => Http::response(['/a', '/b']),
            'idm.hf.space/queue/join' => Http::response(['event_id' => 'q']),
            'idm.hf.space/queue/data*' => Http::response($sse('q', ['success' => false,
                'output' => ['error' => 'You have exceeded your ZeroGPU quota (90s requested vs. 0s left). Try again in 7:47:00.']])),
            // Kolors : fonction sans api_name à 4 entrées (personne, vêtement, graine, graine aléatoire)
            'kolors.hf.space/config' => Http::response(['dependencies' => [
                ['id' => 0, 'api_name' => 'load_example', 'inputs' => [1]], ['id' => 2, 'api_name' => false, 'inputs' => [5, 6, 7, 8]]]]),
            'kolors.hf.space/upload' => Http::response(['/kp.jpg', '/kg.jpg']),
            'kolors.hf.space/queue/join' => Http::response(['event_id' => 'k']),
            'kolors.hf.space/queue/data*' => function () use (&$kolorsCalls, &$kolorsBusyFirst, &$kolorsAlwaysBusy, $sse) {
                $kolorsCalls++;
                if ($kolorsAlwaysBusy || ($kolorsBusyFirst && $kolorsCalls === 1)) {
                    return Http::response($sse('k', ['success' => false, 'output' => ['error' => "'Too many users, please try again later'"]]));
                }

                return Http::response($sse('k', ['success' => true, 'output' => ['data' => [
                    ['path' => '/tmp/r.webp', 'url' => 'https://kolors.hf.space/file=/tmp/r.webp'], 123, 'Success']]]));
            },
            'kolors.hf.space/file=*' => Http::response($this->jpeg(768, 1024), 200),
        ]);

        // 1. Quota IDM-VTON épuisé -> Kolors (saturé une fois, réessayé) -> résultat réel
        $g = GeneratedImage::find($this->generate(['category' => 'tops'])->json('id'));
        $this->assertSame(['completed', 'huggingface'], [$g->status, $g->provider], (string) $g->error_message);
        Http::assertSent(fn (Request $r) => str_starts_with($r->url(), 'https://kolors.hf.space/queue/join') && $r['fn_index'] === 2
            && $r['data'][0]['path'] === '/kp.jpg' && $r['data'][1]['path'] === '/kg.jpg' && $r['data'][3] === true);
        $this->assertSame(2, $kolorsCalls);

        // 2. Quota mémorisé : IDM-VTON n'est plus appelé jusqu'à l'échéance annoncée
        $idmJoins = fn () => collect(Http::recorded())->filter(fn ($p) => $p[0]->url() === 'https://idm.hf.space/queue/join')->count();
        $before = $idmJoins();
        $g2 = GeneratedImage::find($this->generate(['category' => 'tops'])->json('id'));
        $this->assertSame('completed', $g2->status, (string) $g2->error_message);
        $this->assertSame($before, $idmJoins());

        // 3. Robe : directement Kolors (IDM-VTON ne gère que les hauts)
        $g3 = GeneratedImage::find($this->generate(['category' => 'one-pieces'])->json('id'));
        $this->assertSame('completed', $g3->status, (string) $g3->error_message);

        // 4. Les deux services indisponibles : échec réel avec les deux raisons, aucune image
        $kolorsAlwaysBusy = true;
        $g4 = GeneratedImage::find($this->generate(['category' => 'tops'])->json('id'));
        $this->assertSame('failed', $g4->status);
        $this->assertNull($g4->result_path);
        $this->assertStringContainsString('Quota GPU', $g4->error_message);
        $this->assertStringContainsString('Kolors', $g4->error_message);
    }
    // ------------------------------------------------------------------ Publication

    private function account(string $platform, array $over = []): SocialAccount
    {
        return SocialAccount::create($over + ['platform' => $platform, 'auth_type' => 'facebook_login', 'account_name' => 'Acc',
            'external_id' => '123', 'access_token' => 'tok', 'status' => 'connected']);
    }

    private function publication(array $platforms, array $options = []): Publication
    {
        Storage::disk('public')->put('generated/1/a.jpg', $this->jpeg(1080, 1350));

        return Publication::create(['image_path' => 'generated/1/a.jpg', 'caption' => 'Nouveau look', 'hashtags' => '#mode',
            'platforms' => $platforms, 'platform_options' => $options, 'status' => 'draft']);
    }

    public function test_facebook_page_publication_uploads_the_photo(): void
    {
        $this->account('facebook');
        Http::fake(['graph.facebook.com/*/123/photos' => Http::response(['id' => '9', 'post_id' => '123_9'])]);
        $pub = $this->publication(['facebook']);

        $this->postJson("/api/publications/{$pub->id}/publish")->assertOk()
            ->assertJsonPath('status', 'published')->assertJsonPath('external_ids.facebook', '123_9');
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/123/photos') && $r->isMultipart()
            && collect($r->data())->contains(fn ($p) => $p['name'] === 'source'));
    }

    public function test_instagram_requires_public_url_then_publishes(): void
    {
        $this->account('instagram', ['auth_type' => 'instagram_login', 'token_expires_at' => now()->addDays(50)]);
        $pub = $this->publication(['instagram']);

        // URL locale : jamais publiÃ©e, alternative manuelle proposÃ©e
        $this->postJson("/api/publications/{$pub->id}/publish")->assertJsonPath('status', 'manual_required')
            ->assertJsonPath('platform_status.instagram.state', 'manual');

        config(['services.social.public_media_url' => 'https://media.lookia.ma']);
        Http::fake([
            'graph.instagram.com/*/123/media' => Http::response(['id' => 'c1']),
            'graph.instagram.com/*/c1*' => Http::sequence()->push(['status_code' => 'IN_PROGRESS'])->push(['status_code' => 'FINISHED']),
            'graph.instagram.com/*/123/media_publish' => Http::response(['id' => 'ig-77']),
        ]);
        $this->postJson("/api/publications/{$pub->id}/publish")->assertJsonPath('status', 'published')->assertJsonPath('external_ids.instagram', 'ig-77');
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/123/media') && $r['image_url'] === 'https://media.lookia.ma/storage/generated/1/a.jpg');
    }

    public function test_revoked_token_marks_account_for_reconnection(): void
    {
        $acc = $this->account('facebook');
        Http::fake(['graph.facebook.com/*' => Http::response(['error' => ['message' => 'Session expired', 'code' => 190]], 400)]);
        $pub = $this->publication(['facebook']);

        $this->postJson("/api/publications/{$pub->id}/publish")->assertJsonPath('status', 'failed')
            ->assertJsonPath('platform_status.facebook.state', 'reconnect')->assertJsonPath('published_at', null);
        $this->assertSame('expired', $acc->fresh()->status);
        $this->assertDatabaseHas('notifications', ['type' => 'publication', 'link' => '/reseaux-sociaux/comptes']);
    }

    public function test_tiktok_inbox_upload_then_sync_to_published(): void
    {
        config(['services.social.public_media_url' => 'https://media.lookia.ma', 'services.tiktok.client_key' => 'ck', 'services.tiktok.client_secret' => 'cs']);
        $this->account('tiktok', ['auth_type' => 'tiktok_login', 'scopes' => 'user.info.basic,video.upload', 'refresh_token' => 'r1',
            'token_expires_at' => now()->addHour(), 'refresh_expires_at' => now()->addDays(100)]);
        Http::fake([
            'open.tiktokapis.com/v2/post/publish/content/init/' => Http::response(['data' => ['publish_id' => 'p_pub_1'], 'error' => ['code' => 'ok']]),
            'open.tiktokapis.com/v2/post/publish/status/fetch/' => Http::sequence()
                ->push(['data' => ['status' => 'SEND_TO_USER_INBOX'], 'error' => ['code' => 'ok']])
                ->push(['data' => ['status' => 'PUBLISH_COMPLETE', 'publicaly_available_post_id' => [7301]], 'error' => ['code' => 'ok']]),
        ]);
        $pub = $this->publication(['tiktok'], ['tiktok' => ['post_mode' => 'MEDIA_UPLOAD']]);

        $this->postJson("/api/publications/{$pub->id}/publish")->assertJsonPath('status', 'manual_required')
            ->assertJsonPath('platform_status.tiktok.state', 'inbox')->assertJsonPath('published_at', null);
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), 'content/init/') && $r['media_type'] === 'PHOTO'
            && $r['post_mode'] === 'MEDIA_UPLOAD' && $r['source_info']['source'] === 'PULL_FROM_URL' && $r['is_aigc'] === false); // photo non générée par IA

        $this->postJson("/api/publications/{$pub->id}/sync")->assertJsonPath('status', 'published')->assertJsonPath('external_ids.tiktok', '7301');
    }

    public function test_tiktok_direct_post_requires_explicit_privacy_choice(): void
    {
        Storage::disk('public')->put('generated/1/a.jpg', $this->jpeg());
        $this->postJson('/api/publications', ['caption' => 'x', 'platforms' => ['tiktok'],
            'platform_options' => ['tiktok' => ['post_mode' => 'DIRECT_POST']]])->assertStatus(422)
            ->assertJsonValidationErrors('platform_options.tiktok.privacy_level');
    }

    public function test_tiktok_expired_access_token_is_refreshed_with_rotation(): void
    {
        config(['services.tiktok.client_key' => 'ck', 'services.tiktok.client_secret' => 'cs']);
        $acc = $this->account('tiktok', ['auth_type' => 'tiktok_login', 'refresh_token' => 'old-r', 'token_expires_at' => now()->subMinute(),
            'refresh_expires_at' => now()->addDays(100)]);
        Http::fake(['open.tiktokapis.com/v2/oauth/token/' => Http::response(['access_token' => 'new-a', 'refresh_token' => 'new-r',
            'expires_in' => 86400, 'refresh_expires_in' => 31536000, 'open_id' => '123', 'scope' => 'user.info.basic,video.upload'])]);

        (new \App\Services\Social\TokenManager)->fresh($acc);
        $acc->refresh();
        $this->assertSame('new-a', $acc->access_token);
        $this->assertSame('new-r', $acc->refresh_token);
        Http::assertSent(fn (Request $r) => $r['grant_type'] === 'refresh_token' && $r['refresh_token'] === 'old-r' && $r['client_key'] === 'ck');
    }

    // ------------------------------------------------------------------ OAuth

    public function test_oauth_requires_configuration(): void
    {
        $this->getJson('/api/social/oauth/tiktok/redirect')->assertStatus(422);
        $this->getJson('/api/social/oauth/myspace/redirect')->assertNotFound();
    }

    public function test_facebook_only_login_does_not_ask_for_instagram_permissions(): void
    {
        config(['services.meta.app_id' => 'app', 'services.meta.app_secret' => 'sec', 'services.meta.instagram' => true]);
        $scope = function () {
            parse_str(parse_url($this->getJson('/api/social/oauth/facebook/redirect')->assertOk()->json('url'), PHP_URL_QUERY), $q);

            return $q['scope'];
        };
        $this->assertStringContainsString('instagram_content_publish', $scope());

        config(['services.meta.instagram' => false]);
        $this->assertSame('pages_show_list,pages_read_engagement,pages_manage_posts,business_management', $scope());
    }

    public function test_facebook_oauth_connects_pages_and_linked_instagram_and_state_is_single_use(): void
    {
        config(['services.meta.app_id' => 'app', 'services.meta.app_secret' => 'sec']);
        $url = $this->getJson('/api/social/oauth/facebook/redirect')->assertOk()->json('url');
        $this->assertStringContainsString('client_id=app', $url);
        parse_str(parse_url($url, PHP_URL_QUERY), $q);

        Http::fake([
            'graph.facebook.com/*/oauth/access_token*' => Http::sequence()->push(['access_token' => 'short'])->push(['access_token' => 'long', 'expires_in' => 5183944]),
            'graph.facebook.com/*/me/accounts*' => Http::response(['data' => [['id' => '55', 'name' => 'Ma Page', 'access_token' => 'page-tok',
                'instagram_business_account' => ['id' => '1784', 'username' => 'ma.boutique']]]]),
        ]);
        $location = $this->get('/api/social/oauth/facebook/callback?'.http_build_query(['code' => 'abc', 'state' => $q['state']]))
            ->assertRedirectContains('oauth=')->headers->get('Location');
        $this->assertSame(0, SocialAccount::count(), 'rien n\'est enregistré avant la confirmation du commerçant');
        parse_str(parse_url($location, PHP_URL_QUERY), $back);
        $this->postJson('/api/social/oauth/complete', ['nonce' => $back['oauth']])->assertOk()->assertJsonCount(2, 'accounts');
        $this->postJson('/api/social/oauth/complete', ['nonce' => $back['oauth']])->assertStatus(422); // usage unique

        $fb = SocialAccount::where('platform', 'facebook')->first();
        $this->assertSame('page-tok', $fb->access_token);
        $this->assertNotSame('page-tok', \Illuminate\Support\Facades\DB::table('social_accounts')->where('id', $fb->id)->value('access_token'), 'jeton chiffrÃ© en base');
        $this->assertSame('1784', SocialAccount::where('platform', 'instagram')->first()->external_id);
        $this->assertArrayNotHasKey('access_token', $fb->toArray());

        // Rejeu du mÃªme state refusÃ©
        $this->get('/api/social/oauth/facebook/callback?'.http_build_query(['code' => 'abc', 'state' => $q['state']]))->assertRedirectContains('error=');
    }

    public function test_instagram_login_and_tiktok_oauth_callbacks(): void
    {
        config(['services.instagram.app_id' => 'ig', 'services.instagram.app_secret' => 'igs', 'services.tiktok.client_key' => 'ck', 'services.tiktok.client_secret' => 'cs']);
        Http::fake([
            'api.instagram.com/oauth/access_token' => Http::response(['data' => [['access_token' => 'ig-short', 'user_id' => '90',
                'permissions' => 'instagram_business_basic,instagram_business_content_publish']]]),
            'graph.instagram.com/access_token*' => Http::response(['access_token' => 'ig-long', 'token_type' => 'bearer', 'expires_in' => 5183944]),
            'graph.instagram.com/*/me*' => Http::response(['user_id' => '1789', 'username' => 'shop.ig']),
            'open.tiktokapis.com/v2/oauth/token/' => Http::response(['access_token' => 'tt-a', 'refresh_token' => 'tt-r', 'open_id' => 'oid',
                'expires_in' => 86400, 'refresh_expires_in' => 31536000, 'scope' => 'user.info.basic,video.publish,video.upload']),
            'open.tiktokapis.com/v2/user/info/*' => Http::response(['data' => ['user' => ['display_name' => 'Shop TikTok', 'avatar_url' => 'https://p16.tiktokcdn.com/a.jpg']], 'error' => ['code' => 'ok']]),
        ]);
        foreach (['instagram', 'tiktok'] as $p) {
            parse_str(parse_url($this->getJson("/api/social/oauth/{$p}/redirect")->json('url'), PHP_URL_QUERY), $q);
            $location = $this->get("/api/social/oauth/{$p}/callback?".http_build_query(['code' => 'c#_', 'state' => $q['state']]))->assertRedirectContains('oauth=')->headers->get('Location');
            parse_str(parse_url($location, PHP_URL_QUERY), $back);
            $this->postJson('/api/social/oauth/complete', ['nonce' => $back['oauth']])->assertOk()->assertJsonCount(1, 'accounts');
        }
        $ig = SocialAccount::where('platform', 'instagram')->first();
        $this->assertSame(['1789', 'instagram_login', 'ig-long'], [$ig->external_id, $ig->auth_type, $ig->access_token]);
        $this->assertTrue($ig->token_expires_at->gt(now()->addDays(59)));
        $tt = SocialAccount::where('platform', 'tiktok')->first();
        $this->assertSame(['Shop TikTok', 'tt-r', 'direct_or_inbox'], [$tt->account_name, $tt->refresh_token, $tt->publish_mode]);
    }

    public function test_manual_token_is_verified_before_saving(): void
    {
        Http::fake(['graph.facebook.com/*' => Http::response(['error' => ['message' => 'Invalid OAuth access token', 'code' => 190]], 400)]);
        $this->postJson('/api/social/accounts', ['platform' => 'facebook', 'external_id' => '123', 'access_token' => 'bad'])
            ->assertStatus(422)->assertJsonValidationErrors('access_token');
        $this->assertSame(0, SocialAccount::count());
    }

    // ------------------------------------------------------------------ Page d'accueil

    public function test_public_showcase_only_lists_opted_in_shops(): void
    {
        $product = fn () => $this->postJson('/api/products', ['sku' => 'S'.rand(), 'name' => 'Robe lin', 'purchase_price' => 100, 'sale_price' => 390,
            'quantity' => 4, 'min_threshold' => 1, 'images' => [UploadedFile::fake()->image('r.jpg', 600, 800)]])->assertCreated();
        $product();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/public/showcase')->assertOk()->assertJsonCount(0, 'products');

        $this->merchant->update(['showcase_opt_in' => true]);
        $this->getJson('/api/public/showcase')->assertJsonCount(1, 'products')->assertJsonPath('products.0.name', 'Robe lin')
            ->assertJsonMissingPath('products.0.purchase_price');
        $this->getJson('/api/public/platform')->assertOk()->assertJsonStructure(['tryon' => ['available'], 'social' => ['facebook', 'instagram', 'tiktok']]);
    }
}
