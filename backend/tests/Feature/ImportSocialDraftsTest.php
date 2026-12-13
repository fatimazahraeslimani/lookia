<?php

namespace Tests\Feature;

use App\Models\Publication;
use App\Models\User;
use App\Services\Social\PlatformRules;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ImportSocialDraftsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        Storage::fake('public');
        Http::preventStrayRequests();
        Queue::fake();
        if (! is_file(base_path('../docs/social/posts.json'))) {
            $this->markTestSkipped('docs/social is not part of the backend image.');
        }
    }

    public function test_calendar_is_imported_once_as_publishable_drafts_only(): void
    {
        $shop = User::create(['name' => 'L', 'email' => 'l@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2, 'shop_name' => 'LOOKIA']);
        $other = User::create(['name' => 'O', 'email' => 'o@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2, 'shop_name' => 'Autre']);

        $this->artisan('lookia:import-drafts', ['email' => 'l@test.ma'])->assertSuccessful();
        $this->artisan('lookia:import-drafts', ['email' => 'l@test.ma'])->assertSuccessful();

        $pubs = Publication::withoutGlobalScopes()->get();
        $this->assertCount(12, $pubs, 'A second run adds nothing');
        $this->assertSame(0, $pubs->where('merchant_id', $other->id)->count());
        foreach ($pubs as $pub) {
            $this->assertSame($shop->id, $pub->merchant_id);
            $this->assertSame('draft', $pub->status);
            $this->assertNull($pub->scheduled_at);
            $this->assertStringNotContainsString("\u{2014}", $pub->caption);
            foreach ($pub->platforms as $p) {
                $this->assertSame([], PlatformRules::problems($pub, $p), $pub->caption);
            }
            foreach (array_filter([...$pub->mediaPaths(), $pub->video_path, $pub->cover_path]) as $path) {
                Storage::disk('public')->assertExists($path);
            }
        }
        Queue::assertNothingPushed();
    }

    public function test_only_a_merchant_account_can_receive_the_calendar(): void
    {
        $this->artisan('lookia:import-drafts', ['email' => 'admin@lookia.ma'])->assertFailed();
        $this->artisan('lookia:import-drafts', ['email' => 'inconnu@test.ma'])->assertFailed();
        $this->assertSame(0, Publication::withoutGlobalScopes()->count());
    }
}
