<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Security and localisation rules of the authentication API. */
class SecurityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_forgot_password_gives_the_same_answer_for_unknown_emails(): void
    {
        User::create(['name' => 'M', 'email' => 'known@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2]);
        $known = $this->postJson('/api/auth/forgot-password', ['email' => 'known@test.ma'])->assertOk()->json();
        $unknown = $this->postJson('/api/auth/forgot-password', ['email' => 'nobody@test.ma'])->assertOk()->json();

        $this->assertSame($known, $unknown, 'The response must not reveal whether an account exists.');
        $this->assertArrayNotHasKey('status', $known);
    }

    public function test_login_tokens_expire(): void
    {
        config(['sanctum.expiration' => 60]);
        User::create(['name' => 'M', 'email' => 'm@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2]);
        $token = $this->postJson('/api/auth/login', ['email' => 'm@test.ma', 'password' => 'Passw0rd1'])->assertOk()->json('token');

        $this->withToken($token)->getJson('/api/auth/me')->assertOk();
        $this->app['auth']->forgetGuards();
        $this->travel(61)->minutes();
        $this->withToken($token)->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_validation_messages_are_in_french(): void
    {
        config(['app.locale' => 'fr']);
        app()->setLocale('fr');
        $this->postJson('/api/auth/register', ['email' => 'not-an-email'])
            ->assertStatus(422)
            ->assertJsonPath('errors.email.0', 'Le champ adresse e-mail doit être une adresse e-mail valide.')
            ->assertJsonPath('errors.name.0', 'Le champ nom est obligatoire.');
    }
}
