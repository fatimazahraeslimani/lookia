<?php

namespace Tests\Feature;

use App\Models\GeneratedImage;
use App\Models\Publication;
use App\Models\SocialAccount;
use App\Models\StudioProject;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * AI Instagram Studio. Les API d'IA externes sont simulées avec Http::fake pour vérifier les requêtes
 * envoyées et le traitement des réponses / erreurs (les appels réels sont testés manuellement : voir README).
 */
class StudioTest extends TestCase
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
        config(['services.ai.text_driver' => 'pollinations', 'services.ai.text_fallback' => 'pollinations', 'services.ai.text_key' => null,
            'services.ai.pollinations_key' => null, 'services.ai.image_driver' => 'pollinations', 'services.ai.text_vision' => null,
            'services.social.poll_ms' => 1, 'services.social.public_media_url' => 'https://media.lookia.ma']);
        $this->merchant = User::create(['name' => 'M', 'email' => 'm@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2, 'shop_name' => 'Maison Test']);
        Sanctum::actingAs($this->merchant);
    }

    /** Remplace les réponses simulées (Http::fake s'empile sinon). */
    private function fakeHttp(array $stubs): void
    {
        Http::swap(new \Illuminate\Http\Client\Factory);
        Http::preventStrayRequests();
        Http::fake($stubs);
    }

    private function png(int $w, int $h, bool $alpha = true): string
    {
        $img = imagecreatetruecolor($w, $h);
        imagesavealpha($img, true);
        imagefill($img, 0, 0, imagecolorallocatealpha($img, 0, 0, 0, $alpha ? 127 : 0));
        imagefilledrectangle($img, 10, 10, $w - 10, $h - 10, imagecolorallocate($img, 200, 30, 90));
        ob_start();
        imagepng($img);

        return ob_get_clean();
    }

    private function jpeg(int $w = 800, int $h = 1000): string
    {
        $img = imagecreatetruecolor($w, $h);
        imagefill($img, 0, 0, imagecolorallocate($img, 40, 90, 160));
        ob_start();
        imagejpeg($img);

        return ob_get_clean();
    }

    private function aiJson(array $over = []): array
    {
        return ['choices' => [['message' => ['content' => "```json\n".json_encode($over + [
            'product_summary' => 'Veste en jean oversize.',
            'hooks' => ['Le denim revisité', 'Une veste, mille looks'],
            'headlines' => ['Denim Iconique', 'Oversize Chic'],
            'sublines' => ['Coupe ample et moderne'],
            'captions' => ['Légende 1 ✨', 'Légende 2', 'Légende 3'],
            'hashtags' => ['#VesteJean', 'StreetStyle', '#Mode Casa', '#vestejean'],
            'ctas' => ['Commandez', 'Découvrir'],
            'badge' => 'NOUVEAU',
            'slides' => [['kind' => 'cover', 'title' => 'Denim', 'body' => 'Iconique'], ['kind' => 'weird', 'title' => 'Confort', 'body' => '...']],
            'background_prompts' => ['luxury boutique with marble podium'],
            'alt_text' => 'Veste en jean.',
            'palette' => ['#112233', 'red', '#AABBCC'],
        ])."\n```"]]], 'model' => 'gpt-oss-20b'];
    }

    private function project(array $extra = []): array
    {
        return $this->post('/api/studio/projects', $extra + ['source_type' => 'upload', 'format' => 'carousel',
            'image' => UploadedFile::fake()->createWithContent('veste.jpg', $this->jpeg()), 'brief' => ['product_name' => 'Veste en jean', 'slides_count' => 4]],
            ['Accept' => 'application/json'])->assertCreated()->json();
    }

    public function test_config_reports_free_providers_without_secrets(): void
    {
        config(['services.ai.text_driver' => 'gemini', 'services.ai.text_key' => 'secret-key']);
        $r = $this->getJson('/api/studio/config')->assertOk();
        $r->assertJsonPath('text.configured', true)->assertJsonPath('text.vision', true)->assertJsonPath('image.driver', 'pollinations')
            ->assertJsonPath('formats.story', [1080, 1920]);
        $this->assertStringNotContainsString('secret-key', $r->getContent());

        config(['services.ai.text_driver' => 'groq', 'services.ai.text_key' => null]);
        $this->getJson('/api/studio/config')->assertJsonPath('text.configured', false)->assertJsonPath('text.missing', ['AI_TEXT_API_KEY'])
            ->assertJsonPath('text.fallback', 'pollinations');
    }

    public function test_brand_kit_keeps_the_original_logo_untouched(): void
    {
        $logo = $this->png(300, 120);
        $this->post('/api/studio/brand', ['brand_name' => 'Maison Lina', 'handle' => '@maison.lina', 'colors' => ['primary' => '#6246EA', 'text' => '#111111'],
            'heading_font' => 'Playfair Display', 'logo' => UploadedFile::fake()->createWithContent('logo.png', $logo)], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('handle', 'maison.lina')->assertJsonPath('has_logo', true)->assertJsonPath('colors.primary', '#6246EA')
            ->assertJsonMissingPath('logo_path');
        $file = $this->get('/api/studio/brand/logo')->assertOk()->baseResponse->getFile();
        $this->assertSame($logo, file_get_contents($file->getPathname()), 'Le logo doit être conservé à l\'octet près.');

        $this->post('/api/studio/brand', ['colors' => ['primary' => 'violet']], ['Accept' => 'application/json'])->assertStatus(422);
        $this->post('/api/studio/brand', ['font' => UploadedFile::fake()->create('evil.php', 10)], ['Accept' => 'application/json'])->assertStatus(422);
        $this->post('/api/studio/brand', ['remove_logo' => '1'], ['Accept' => 'application/json'])->assertJsonPath('has_logo', false);
    }

    public function test_project_sources_upload_tryon_and_product_without_reupload(): void
    {
        $this->post('/api/studio/projects', ['source_type' => 'upload', 'format' => 'post'], ['Accept' => 'application/json'])
            ->assertStatus(422)->assertJsonValidationErrors('image');

        $p = $this->project(['format' => 'post']);
        $this->assertSame(['post', 'upload', [1080, 1350]], [$p['format'], $p['source_type'], $p['size']]);
        $this->assertArrayNotHasKey('source_path', $p);
        $this->get($p['media']['source'] ? '/api'.$p['media']['source'] : '')->assertOk();

        // Résultat d'essayage virtuel réutilisé directement
        Storage::disk('public')->put('generated/1/r.jpg', $this->jpeg(768, 1024));
        $gen = GeneratedImage::create(['garment_path' => 'garments/1/g.jpg', 'status' => 'completed', 'result_path' => 'generated/1/r.jpg', 'provider' => 'huggingface']);
        $t = $this->postJson('/api/studio/projects', ['source_type' => 'tryon', 'generated_image_id' => $gen->id, 'format' => 'story'])->assertCreated()->json();
        $this->assertSame([$gen->id, 'story'], [$t['generated_image_id'], $t['format']]);
        $this->getJson('/api/studio/sources')->assertOk()->assertJsonPath('tryon.0.id', $gen->id);

        // Essayage d'un autre commerçant : refusé
        $other = User::create(['name' => 'O', 'email' => 'o@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2]);
        $foreign = (new GeneratedImage)->forceFill(['merchant_id' => $other->id, 'garment_path' => 'x', 'status' => 'completed', 'result_path' => 'generated/1/r.jpg']);
        $foreign->save();
        $this->postJson('/api/studio/projects', ['source_type' => 'tryon', 'generated_image_id' => $foreign->id, 'format' => 'post'])->assertStatus(422);
    }

    public function test_ai_copy_generation_is_normalized_and_saved(): void
    {
        $p = $this->project();
        $this->fakeHttp(['text.pollinations.ai/openai' => Http::response($this->aiJson())]);
        $r = $this->postJson("/api/studio/projects/{$p['id']}/copy", ['brief' => ['product_name' => 'Veste en jean', 'offer' => '-20% ce week-end', 'language' => 'fr', 'slides_count' => 4]])->assertOk();

        $c = $r->json('content');
        $this->assertSame(['#VesteJean', '#StreetStyle', '#ModeCasa'], $c['hashtags'], 'Hashtags nettoyés et dédoublonnés');
        $this->assertCount(4, $c['slides'], 'Diapositives complétées jusqu\'au nombre demandé');
        $this->assertSame(['cover', 'benefit', 'benefit', 'cta'], array_column($c['slides'], 'kind'), 'Couverture, avantages, CTA final');
        $this->assertSame(['#112233', '#AABBCC'], $c['palette']);
        $this->assertSame(['provider' => 'pollinations', 'model' => 'gpt-oss-20b', 'vision' => false], array_intersect_key($c['meta'], array_flip(['provider', 'model', 'vision'])));
        Http::assertSent(fn (Request $req) => str_contains($req['messages'][1]['content'], '-20% ce week-end') && str_contains($req['messages'][1]['content'], '4 slides')
            && str_contains($req['messages'][1]['content'], 'Veste en jean') && $req['max_tokens'] === 6000);
        $this->assertSame('-20% ce week-end', StudioProject::find($p['id'])->brief['offer']);
    }

    public function test_primary_ai_failure_falls_back_and_vision_sends_the_image(): void
    {
        config(['services.ai.text_driver' => 'gemini', 'services.ai.text_key' => 'g-key']);
        $p = $this->project(['format' => 'post']);
        $this->fakeHttp([
            'generativelanguage.googleapis.com/*' => Http::response(['error' => ['message' => 'API key not valid']], 400),
            'text.pollinations.ai/openai' => Http::response($this->aiJson()),
        ]);
        $this->postJson("/api/studio/projects/{$p['id']}/copy")->assertOk()->assertJsonPath('content.meta.provider', 'pollinations');
        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'generativelanguage') && $r->hasHeader('Authorization', 'Bearer g-key')
            && str_starts_with($r['messages'][1]['content'][1]['image_url']['url'], 'data:image/jpeg;base64,'));
        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'pollinations') && is_string($r['messages'][1]['content'])); // repli texte seul

        // Tous les fournisseurs en échec : textes de secours signalés (modèles), quota rendu, aucune impasse
        $this->fakeHttp(['*' => Http::response(['error' => ['message' => 'down']], 500)]);
        $before = $this->getJson('/api/studio/config')->json('used_today');
        $this->postJson("/api/studio/projects/{$p['id']}/copy")->assertOk()->assertJsonPath('content.meta.source', 'templates')
            ->assertJsonPath('content.captions', fn ($c) => count($c) === 3);
        $this->assertSame($before, $this->getJson('/api/studio/config')->json('used_today'));
    }

    public function test_ai_backgrounds_are_generated_in_queue_and_rate_limits_are_respected(): void
    {
        $p = $this->project(['format' => 'story']);
        $this->postJson("/api/studio/projects/{$p['id']}/backgrounds")->assertStatus(422); // ni description ni contenu IA

        $this->fakeHttp(['image.pollinations.ai/*' => Http::response($this->jpeg(1080, 1920), 200, ['Content-Type' => 'image/jpeg'])]);
        $r = $this->postJson("/api/studio/projects/{$p['id']}/backgrounds", ['prompt' => 'rooftop terrace at sunset', 'count' => 2])->assertStatus(202);
        $this->assertSame(['completed', 'completed'], array_column($r->json('assets'), 'status'));
        Http::assertSent(fn (Request $req) => str_contains(urldecode($req->url()), 'rooftop terrace at sunset, professional advertising')
            && $req['width'] == 1080 && $req['height'] == 1920 && $req['nologo'] === 'true');
        $asset = $r->json('assets.0');
        $this->get('/api'.$this->getJson("/api/studio/projects/{$p['id']}")->json('assets.0.media'))->assertOk();

        // Limite gratuite (402 + Retry-After) : la tâche est remise en file, pas d'échec ni d'image de substitution
        $this->fakeHttp(['image.pollinations.ai/*' => Http::response(['error' => ['code' => 'FREE_LIMIT', 'message' => 'Free limit reached. Retry after 32s']], 402)]);
        $q = $this->postJson("/api/studio/projects/{$p['id']}/backgrounds", ['prompt' => 'beach'])->assertStatus(202)->json('assets.0');
        $this->assertSame('queued', $q['status']);
        $this->assertStringContainsString('file d\'attente', $q['message']);

        // Filtre de sécurité / erreur : échec explicite, relance possible
        $this->fakeHttp(['image.pollinations.ai/*' => Http::response('bad', 400)]);
        $f = $this->postJson("/api/studio/projects/{$p['id']}/backgrounds", ['prompt' => 'x'])->json('assets.0');
        $this->assertSame('failed', $f['status']);
        $this->fakeHttp(['image.pollinations.ai/*' => Http::response($this->jpeg(1080, 1920), 200, ['Content-Type' => 'image/jpeg'])]);
        $this->postJson("/api/studio/projects/{$p['id']}/backgrounds/{$f['id']}/retry")->assertOk()->assertJsonPath('assets.0.status', 'completed');
        $this->deleteJson("/api/studio/projects/{$p['id']}/backgrounds/{$asset['id']}")->assertOk();
    }

    public function test_cloudflare_and_huggingface_image_drivers(): void
    {
        $p = $this->project(['format' => 'post']);
        config(['services.ai.image_driver' => 'cloudflare', 'services.ai.cloudflare_account' => 'acc1', 'services.ai.cloudflare_token' => 'cf-tok']);
        $this->fakeHttp(['api.cloudflare.com/*' => Http::response(['result' => ['image' => base64_encode($this->jpeg(1024, 1024))], 'success' => true])]);
        $this->postJson("/api/studio/projects/{$p['id']}/backgrounds", ['prompt' => 'studio'])->assertJsonPath('assets.0.status', 'completed');
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/accounts/acc1/ai/run/@cf/black-forest-labs/flux-1-schnell') && $r->hasHeader('Authorization', 'Bearer cf-tok'));

        config(['services.ai.image_driver' => 'huggingface', 'services.ai.hf_image_space' => 'https://flux.hf.space']);
        $this->fakeHttp([
            'flux.hf.space/config' => Http::response(['api_prefix' => '/gradio_api', 'dependencies' => [['id' => 2, 'api_name' => 'infer']]]),
            'flux.hf.space/gradio_api/queue/join' => Http::response(['event_id' => 'e']),
            'flux.hf.space/gradio_api/queue/data*' => Http::response('data: '.json_encode(['msg' => 'process_completed', 'event_id' => 'e', 'success' => true,
                'output' => ['data' => [['path' => '/tmp/o.webp', 'url' => 'https://flux.hf.space/gradio_api/file=/tmp/o.webp'], 1]]])."\n\n"),
            'flux.hf.space/gradio_api/file=*' => Http::response($this->jpeg(1088, 1344)),
        ]);
        $this->postJson("/api/studio/projects/{$p['id']}/backgrounds", ['prompt' => 'studio'])->assertJsonPath('assets.0.status', 'completed');
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/queue/join') && $r['data'][3] % 32 === 0 && $r['data'][4] % 32 === 0);
    }

    public function test_cutout_exports_duplicate_and_delete(): void
    {
        $p = $this->project();
        $this->post("/api/studio/projects/{$p['id']}/cutout", ['cutout' => UploadedFile::fake()->createWithContent('c.png', $this->jpeg())], ['Accept' => 'application/json'])->assertStatus(422);
        $this->post("/api/studio/projects/{$p['id']}/cutout", ['cutout' => UploadedFile::fake()->createWithContent('c.png', $this->png(400, 500))], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('has_cutout', true);

        $files = array_map(fn ($i) => UploadedFile::fake()->createWithContent("s{$i}.png", $this->png(1080, 1350, false)), range(0, 3));
        $e = $this->post("/api/studio/projects/{$p['id']}/exports", ['files' => $files], ['Accept' => 'application/json'])->assertOk()
            ->assertJsonPath('status', 'ready')->assertJsonPath('exports_count', 4);
        $path = StudioProject::find($p['id'])->export_paths[0];
        $this->assertSame(IMAGETYPE_JPEG, getimagesizefromstring(Storage::disk('public')->get($path))[2], 'Export converti en JPEG (Instagram)');
        $this->get('/api'.$e->json('media.exports.3'))->assertOk();

        $this->putJson("/api/studio/projects/{$p['id']}", ['title' => 'Campagne été', 'design' => ['template' => 'bold', 'slides' => [['background' => ['assetId' => 5]]]]])
            ->assertOk()->assertJsonPath('design.template', 'bold');

        $copy = $this->postJson("/api/studio/projects/{$p['id']}/duplicate")->assertCreated()->json();
        $this->assertSame(['Campagne été (copie)', 'draft', 0, true], [$copy['title'], $copy['status'], $copy['exports_count'], $copy['has_cutout']]);
        $original = StudioProject::find($p['id']);
        $this->assertNotSame($original->source_path, StudioProject::find($copy['id'])->source_path);

        $this->deleteJson("/api/studio/projects/{$p['id']}")->assertNoContent();
        Storage::disk('public')->assertMissing($original->source_path);
        Storage::disk('public')->assertMissing($path);
        Storage::disk('public')->assertExists(StudioProject::find($copy['id'])->source_path);
        $this->getJson('/api/studio/projects')->assertJsonPath('total', 1);
    }

    public function test_projects_are_isolated_between_merchants(): void
    {
        $p = $this->project();
        Sanctum::actingAs(User::create(['name' => 'O', 'email' => 'o2@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2]));
        $this->getJson("/api/studio/projects/{$p['id']}")->assertNotFound();
        $this->get("/api/studio/projects/{$p['id']}/media/source")->assertNotFound();
        $this->getJson('/api/studio/projects')->assertJsonPath('total', 0);
    }

    public function test_carousel_publication_on_instagram_facebook_and_tiktok(): void
    {
        $p = $this->project();
        $files = array_map(fn ($i) => UploadedFile::fake()->createWithContent("s{$i}.png", $this->png(1080, 1350, false)), range(0, 2));
        $this->post("/api/studio/projects/{$p['id']}/exports", ['files' => $files], ['Accept' => 'application/json'])->assertOk();
        StudioProject::find($p['id'])->update(['content' => ['captions' => ['Légende IA'], 'hashtags' => ['#mode', '#denim']]]);

        foreach (['instagram' => 'instagram_login', 'facebook' => 'facebook_login'] as $pf => $auth) {
            SocialAccount::create(['platform' => $pf, 'auth_type' => $auth, 'account_name' => 'Acc', 'external_id' => '123', 'access_token' => 'tok',
                'status' => 'connected', 'token_expires_at' => now()->addDays(50)]);
        }
        $pub = $this->postJson("/api/studio/projects/{$p['id']}/publication")->assertCreated()
            ->assertJsonPath('caption', 'Légende IA')->assertJsonPath('hashtags', '#mode #denim')->json();
        $this->assertCount(3, $pub['media_urls']);
        $this->assertEqualsCanonicalizing(['instagram', 'facebook'], $pub['platforms']);

        $children = 0;
        $this->fakeHttp([
            'graph.instagram.com/*/123/media' => function (Request $r) use (&$children) {
                return Http::response(['id' => ($r->data()['media_type'] ?? null) === 'CAROUSEL' ? 'carousel1' : 'child'.(++$children)]);
            },
            'graph.instagram.com/*/123/media_publish' => Http::response(['id' => 'ig-carousel']),
            'graph.instagram.com/*' => Http::response(['status_code' => 'FINISHED']),
            'graph.facebook.com/*/123/photos' => Http::sequence()->push(['id' => 'ph1'])->push(['id' => 'ph2'])->push(['id' => 'ph3']),
            'graph.facebook.com/*/123/feed' => Http::response(['id' => '123_999']),
        ]);
        $this->postJson("/api/publications/{$pub['id']}/publish")->assertJsonPath('status', 'published')
            ->assertJsonPath('external_ids.instagram', 'ig-carousel')->assertJsonPath('external_ids.facebook', '123_999');
        Http::assertSent(fn (Request $r) => ($r['media_type'] ?? null) === 'CAROUSEL' && $r['children'] === 'child1,child2,child3' && str_contains($r['caption'], 'Légende IA'));
        Http::assertSent(fn (Request $r) => ($r['is_carousel_item'] ?? null) === 'true' && str_starts_with($r['image_url'], 'https://media.lookia.ma/storage/publications/'));
        Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/123/feed') && $r['attached_media[2]'] === '{"media_fbid":"ph3"}');

        // TikTok (mode photo) : toutes les images du carrousel
        SocialAccount::create(['platform' => 'tiktok', 'auth_type' => 'tiktok_login', 'account_name' => 'tt', 'external_id' => 'oid', 'access_token' => 'tt-tok',
            'status' => 'connected', 'token_expires_at' => now()->addDay()]);
        $tt = Publication::create(['image_path' => 'publications/x/a.jpg', 'media_paths' => ['publications/x/a.jpg', 'publications/x/b.jpg'],
            'platforms' => ['tiktok'], 'platform_options' => ['tiktok' => ['post_mode' => 'MEDIA_UPLOAD']], 'status' => 'draft']);
        $this->fakeHttp(['open.tiktokapis.com/v2/post/publish/content/init/' => Http::response(['data' => ['publish_id' => 'p1'], 'error' => ['code' => 'ok']]),
            'open.tiktokapis.com/v2/post/publish/status/fetch/' => Http::response(['data' => ['status' => 'SEND_TO_USER_INBOX'], 'error' => ['code' => 'ok']])]);
        $this->postJson("/api/publications/{$tt->id}/publish")->assertOk();
        Http::assertSent(fn (Request $r) => str_contains($r->url(), 'content/init') && $r['source_info']['photo_images'] === [
            'https://media.lookia.ma/storage/publications/x/a.jpg', 'https://media.lookia.ma/storage/publications/x/b.jpg']);
    }

    public function test_publication_suggestions_use_real_ai_then_labelled_fallback(): void
    {
        $this->fakeHttp(['text.pollinations.ai/openai' => Http::response($this->aiJson())]);
        $this->postJson('/api/publications/suggest')->assertOk()->assertJsonPath('source', 'ai')->assertJsonPath('captions.0', 'Légende 1 ✨')
            ->assertJsonPath('hashtags', '#VesteJean #StreetStyle #ModeCasa');

        $this->fakeHttp(['text.pollinations.ai/openai' => Http::response('oops', 500)]);
        $r = $this->postJson('/api/publications/suggest')->assertOk()->assertJsonPath('source', 'templates');
        $this->assertStringContainsString('momentanément indisponible', $r->json('notice'));
        $this->assertStringNotContainsString('500', $r->json('notice')); // aucun détail technique affiché
    }
}
