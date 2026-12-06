<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class LookiaTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    private function merchant(string $email = 'm@test.ma'): User
    {
        return User::create(['name' => 'M', 'email' => $email, 'password' => 'Passw0rd1', 'role_id' => 2, 'shop_name' => 'Shop']);
    }

    private function product(array $over = []): array
    {
        return $this->postJson('/api/products', $over + ['sku' => 'P1', 'name' => 'Veste', 'purchase_price' => 100,
            'sale_price' => 250, 'quantity' => 10, 'min_threshold' => 3])->assertCreated()->json();
    }

    public function test_register_and_login(): void
    {
        $this->postJson('/api/auth/register', ['name' => 'A', 'shop_name' => 'S', 'email' => 'a@a.ma',
            'password' => 'Passw0rd1', 'password_confirmation' => 'Passw0rd1'])->assertCreated()->assertJsonPath('user.role', 'merchant');
        $this->postJson('/api/auth/login', ['email' => 'a@a.ma', 'password' => 'bad'])->assertStatus(422);
        $this->postJson('/api/auth/login', ['email' => 'a@a.ma', 'password' => 'Passw0rd1'])->assertOk()->assertJsonStructure(['token']);
    }

    public function test_initial_stock_creates_movement(): void
    {
        Sanctum::actingAs($this->merchant());
        $p = $this->product();
        $this->assertSame(10, $p['quantity']);
        $this->getJson('/api/stock/movements')->assertJsonPath('data.0.type', 'in')->assertJsonPath('data.0.quantity_after', 10);
    }

    public function test_sale_decreases_stock_and_rejects_overselling(): void
    {
        Sanctum::actingAs($this->merchant());
        $p = $this->product();
        $sale = $this->postJson('/api/sales', ['items' => [['product_id' => $p['id'], 'quantity' => 8]]])->assertCreated()->json();
        $this->assertEquals(2000, $sale['total_amount']);
        $this->assertSame(2, Product::find($p['id'])->quantity);
        $this->assertDatabaseHas('notifications', ['type' => 'low_stock']);

        $this->postJson('/api/sales', ['items' => [['product_id' => $p['id'], 'quantity' => 5]]])->assertStatus(422);
        $this->assertSame(2, Product::find($p['id'])->quantity);

        $this->postJson("/api/sales/{$sale['id']}/cancel")->assertOk();
        $this->assertSame(10, Product::find($p['id'])->quantity);
    }

    public function test_purchase_increases_stock_on_reception(): void
    {
        Sanctum::actingAs($this->merchant());
        $p = $this->product();
        $pur = $this->postJson('/api/purchases', ['items' => [['product_id' => $p['id'], 'quantity' => 5, 'unit_cost' => 90]]])->assertCreated()->json();
        $this->assertSame(10, Product::find($p['id'])->quantity);
        $this->postJson("/api/purchases/{$pur['id']}/receive")->assertOk();
        $this->assertSame(15, Product::find($p['id'])->quantity);
    }

    public function test_inventory_adjustment_sets_absolute_quantity(): void
    {
        Sanctum::actingAs($this->merchant());
        $p = $this->product();
        $this->postJson('/api/stock/movements', ['product_id' => $p['id'], 'type' => 'adjustment', 'quantity' => 4])->assertCreated()
            ->assertJsonPath('quantity', -6);
        $this->assertSame(4, Product::find($p['id'])->quantity);
    }

    public function test_merchants_are_isolated(): void
    {
        Sanctum::actingAs($this->merchant());
        $p = $this->product();
        Sanctum::actingAs($this->merchant('other@test.ma'));
        $this->getJson("/api/products/{$p['id']}")->assertNotFound();
        $this->getJson('/api/products')->assertJsonCount(0, 'data');
        $this->postJson('/api/sales', ['items' => [['product_id' => $p['id'], 'quantity' => 1]]])->assertStatus(422);
    }

    public function test_stock_manager_permissions(): void
    {
        $m = $this->merchant();
        Sanctum::actingAs($m);
        $p = $this->product();
        $sm = User::create(['name' => 'S', 'email' => 's@test.ma', 'password' => 'Passw0rd1', 'role_id' => 3, 'merchant_id' => $m->id]);
        Sanctum::actingAs($sm);
        $this->getJson("/api/products/{$p['id']}")->assertOk();
        $this->postJson('/api/stock/movements', ['product_id' => $p['id'], 'type' => 'out', 'quantity' => 1])->assertCreated();
        $this->getJson('/api/sales')->assertForbidden();
        $this->getJson('/api/tryon/config')->assertForbidden();
        $this->getJson('/api/admin/stats')->assertForbidden();
    }

    public function test_personal_photo_requires_consent(): void
    {
        Sanctum::actingAs($this->merchant());
        \Illuminate\Support\Facades\Storage::fake('local'); // aucune photo de test laissée dans le vrai dossier storage
        $file = \Illuminate\Http\UploadedFile::fake()->image('p.jpg', 400, 600);
        $this->postJson('/api/tryon/personal', ['photo' => $file])->assertStatus(422)->assertJsonValidationErrors('consent');
        $this->postJson('/api/tryon/personal', ['photo' => $file, 'consent' => '1'])->assertCreated();
    }

    public function test_publication_without_account_is_never_marked_published(): void
    {
        Sanctum::actingAs($this->merchant());
        \Illuminate\Support\Facades\Storage::fake('public');
        $pub = $this->postJson('/api/publications', ['caption' => 'Hello', 'platforms' => ['instagram'],
            'image' => \Illuminate\Http\UploadedFile::fake()->image('a.png', 1080, 1080)])->assertCreated()->json();
        $this->assertStringEndsWith('.jpg', $pub['image_path']); // converti en JPEG pour Instagram
        $this->postJson("/api/publications/{$pub['id']}/publish")->assertOk()
            ->assertJsonPath('status', 'manual_required')->assertJsonPath('published_at', null);
    }
}
