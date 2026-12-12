<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DemoSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_shops_are_coherent_repeatable_and_removable(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        Http::preventStrayRequests();
        $this->seed(DatabaseSeeder::class);
        $real = User::create(['name' => 'R', 'email' => 'r@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2, 'shop_name' => 'Vraie']);
        $category = DB::table('categories')->insertGetId(['merchant_id' => $real->id, 'name' => 'Robes']);
        Storage::disk('public')->put("products/{$real->id}/a.jpg", 'x');

        $this->seed(DemoSeeder::class);
        $counts = fn () => collect(['users', 'products', 'sales', 'customers', 'purchases', 'publications', 'stock_movements'])
            ->mapWithKeys(fn ($t) => [$t => DB::table($t)->count()])->all();
        $before = $counts();
        $this->seed(DemoSeeder::class);
        $this->assertSame($before, $counts(), 'A second run adds nothing');
        $this->assertSame(7, User::whereIn('email', DemoSeeder::emails())->count());
        $this->assertSame(240, $before['sales']);

        // Stock and money add up
        foreach (DB::table('products')->get() as $p) {
            $last = DB::table('stock_movements')->where('product_id', $p->id)->orderByDesc('id')->first();
            $this->assertSame((int) $p->quantity, (int) $last->quantity_after);
            $this->assertSame((int) $p->quantity, (int) DB::table('product_variants')->where('product_id', $p->id)->sum('quantity'));
            $this->assertGreaterThanOrEqual(0, $p->quantity);
        }
        foreach (DB::table('sales')->get() as $s) {
            $this->assertEqualsWithDelta($s->paid_amount, DB::table('sale_payments')->where('sale_id', $s->id)->sum('amount'), .01);
            $this->assertEqualsWithDelta($s->subtotal, DB::table('sale_details')->where('sale_id', $s->id)->sum('line_total'), .01);
            $this->assertLessThanOrEqual(now()->toDateTimeString(), $s->sale_date);
        }
        $this->assertGreaterThan(0, DB::table('sales')->where('status', 'partial')->count());
        $this->assertGreaterThan(0, DB::table('sale_returns')->count());
        foreach (['sale_payments' => 'paid_at', 'stock_movements' => 'created_at', 'activity_logs' => 'created_at', 'users' => 'created_at'] as $t => $col) {
            $this->assertSame(0, DB::table($t)->where($col, '>', now())->count(), $t);
        }
        // Every row stays in its own shop
        $this->assertSame(0, DB::table('sale_details')->join('products', 'products.id', '=', 'sale_details.product_id')
            ->whereColumn('products.merchant_id', '!=', 'sale_details.merchant_id')->count());

        // Nothing pretends to be real: no published post, no statistics, no public showcase
        $this->assertSame(0, DB::table('publications')->whereNotIn('status', ['draft', 'scheduled'])->count());
        $this->assertSame(0, DB::table('publications')->whereNotNull('views_count')->count());
        $this->assertSame(0, DB::table('social_accounts')->count());
        $this->assertSame([], $this->getJson('/api/public/showcase')->json('products'));

        $this->postJson('/api/auth/login', ['email' => 'demo@lookia.ma', 'password' => 'Demo12345'])->assertOk();

        $this->artisan('lookia:clear-demo', ['--force' => true])->assertSuccessful();
        $this->assertSame(0, User::whereIn('email', DemoSeeder::emails())->count());
        foreach (['products', 'sales', 'customers', 'publications', 'sale_returns'] as $t) {
            $this->assertSame(0, DB::table($t)->count(), $t);
        }
        $this->assertNotNull($real->fresh());
        $this->assertSame(1, DB::table('categories')->where('id', $category)->count());
        $this->assertSame(["products/{$real->id}/a.jpg"], Storage::disk('public')->allFiles());
    }
}
