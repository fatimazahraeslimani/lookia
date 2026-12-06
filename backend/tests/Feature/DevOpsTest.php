<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Points de terminaison utilisés par l'outillage DevOps :
 *  - /api/health et /up : sondes Docker (healthcheck) et Kubernetes (readiness / liveness) ;
 *  - /api/metrics : lu par Prometheus et affiché dans Grafana.
 */
class DevOpsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_health_endpoint_reports_the_database(): void
    {
        $this->getJson('/api/health')->assertOk()->assertExactJson([
            'app' => 'LOOKIA', 'status' => 'ok', 'database' => 'ok',
        ]);
    }

    public function test_laravel_liveness_route_answers(): void
    {
        $this->get('/up')->assertOk();
    }

    public function test_metrics_use_the_prometheus_text_format(): void
    {
        $response = $this->get('/api/metrics')->assertOk();

        $this->assertStringStartsWith('text/plain; version=0.0.4', $response->headers->get('Content-Type'));
        $body = $response->getContent();
        foreach (explode("\n", trim($body)) as $line) {
            $this->assertMatchesRegularExpression(
                '/^(# (HELP|TYPE) [a-z_]+ .+|[a-z_]+(\{[a-z_]+="[^"]*"(,[a-z_]+="[^"]*")*\})? -?[0-9.eE+]+)$/',
                $line,
                "Ligne invalide pour Prometheus : {$line}",
            );
        }
        $this->assertStringContainsString('lookia_database_up 1', $body);
        $this->assertStringContainsString('lookia_users{role="admin"} 1', $body);
        $this->assertStringContainsString('lookia_tryon_generations{status="failed"} 0', $body);
    }

    public function test_metrics_reflect_stock_and_sales_without_cancelled_ones(): void
    {
        $merchant = User::create(['name' => 'Boutique', 'email' => 'shop@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2]);
        $now = now();
        DB::table('products')->insert([
            ['merchant_id' => $merchant->id, 'sku' => 'A', 'name' => 'Caftan', 'purchase_price' => 100, 'sale_price' => 250, 'quantity' => 10, 'min_threshold' => 2, 'is_archived' => false, 'created_at' => $now, 'updated_at' => $now],
            ['merchant_id' => $merchant->id, 'sku' => 'B', 'name' => 'Djellaba', 'purchase_price' => 50, 'sale_price' => 120, 'quantity' => 1, 'min_threshold' => 3, 'is_archived' => false, 'created_at' => $now, 'updated_at' => $now],
            ['merchant_id' => $merchant->id, 'sku' => 'C', 'name' => 'Archivé', 'purchase_price' => 999, 'sale_price' => 999, 'quantity' => 0, 'min_threshold' => 1, 'is_archived' => true, 'created_at' => $now, 'updated_at' => $now],
        ]);
        $sale = fn (string $ref, float $total, float $returned, string $status) => [
            'merchant_id' => $merchant->id, 'created_by' => $merchant->id, 'reference' => $ref, 'sale_date' => $now,
            'subtotal' => $total, 'total_amount' => $total, 'paid_amount' => $total, 'returned_amount' => $returned,
            'status' => $status, 'created_at' => $now, 'updated_at' => $now,
        ];
        DB::table('sales')->insert([$sale('V-1', 500, 0, 'completed'), $sale('V-2', 300, 100, 'completed'), $sale('V-3', 900, 0, 'cancelled')]);

        $body = $this->get('/api/metrics')->assertOk()->getContent();

        $this->assertStringContainsString("lookia_products 2\n", $body);
        $this->assertStringContainsString("lookia_stock_units 11\n", $body);
        $this->assertStringContainsString("lookia_stock_value_mad 1050\n", $body);
        $this->assertStringContainsString("lookia_products_low_stock 1\n", $body);
        $this->assertStringContainsString("lookia_sales_total 2\n", $body);
        $this->assertStringContainsString("lookia_revenue_mad_total 700\n", $body);
        $this->assertStringContainsString('lookia_users{role="merchant"} 1', $body);
    }

    public function test_metrics_require_the_token_when_one_is_configured(): void
    {
        config(['services.metrics.token' => 'secret-prometheus']);

        $this->get('/api/metrics')->assertUnauthorized();
        $this->withToken('mauvais')->get('/api/metrics')->assertUnauthorized();
        $this->withToken('secret-prometheus')->get('/api/metrics')->assertOk();
    }
}
