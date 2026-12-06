<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Product;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Caisse : remise, paiements mixtes / partiels / à crédit, avoir, retours, échanges, annulation. */
class TillTest extends TestCase
{
    use RefreshDatabase;

    private User $merchant;
    private array $robe;
    private array $caftan;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->merchant = User::create(['name' => 'Salma', 'email' => 'salma@test.ma', 'password' => 'Passw0rd1', 'role_id' => 2, 'shop_name' => 'Dar Salma']);
        Sanctum::actingAs($this->merchant);
        $this->robe = $this->product('RB-1', 'Robe lin', 200, 80);
        $this->caftan = $this->product('CF-1', 'Caftan brodé', 500, 220);
    }

    private function product(string $sku, string $name, float $price, float $cost): array
    {
        return $this->postJson('/api/products', ['sku' => $sku, 'name' => $name, 'purchase_price' => $cost,
            'sale_price' => $price, 'quantity' => 10, 'min_threshold' => 1])->assertCreated()->json();
    }

    private function customer(): array
    {
        return $this->postJson('/api/customers', ['name' => 'Nadia', 'phone' => '0612345678'])->assertCreated()->json();
    }

    private function stock(array $p): int
    {
        return Product::find($p['id'])->quantity;
    }

    public function test_discount_mixed_payment_and_change_are_computed_by_the_server(): void
    {
        $sale = $this->postJson('/api/sales', [
            'items' => [['product_id' => $this->robe['id'], 'quantity' => 2], ['product_id' => $this->caftan['id'], 'quantity' => 1]],
            'discount_type' => 'percent', 'discount_value' => 10,
            'payments' => [['method' => 'card', 'amount' => 300], ['method' => 'cash', 'amount' => 510]],
            'cash_received' => 600,
        ])->assertCreated()->json();

        $this->assertEquals(900, $sale['subtotal']);
        $this->assertEquals(90, $sale['discount_amount']);
        $this->assertEquals(810, $sale['total_amount']);
        $this->assertEquals(810, $sale['paid_amount']);
        $this->assertEquals(0, $sale['balance_due']);
        $this->assertSame('paid', $sale['status']);
        $this->assertSame('mixed', $sale['payment_method']);
        $this->assertEquals(600, $sale['cash_received']);
        $this->assertEquals(90, $sale['change_given']);
        $this->assertCount(2, $sale['payments']);
        $this->assertEquals(80, $sale['details'][0]['unit_cost'], 'Coût figé à la vente (marge)');
        $this->assertSame(8, $this->stock($this->robe));

        // Remise en montant, plafonnée au sous-total
        $free = $this->postJson('/api/sales', ['items' => [['product_id' => $this->robe['id'], 'quantity' => 1]],
            'discount_type' => 'amount', 'discount_value' => 999, 'payments' => []])->assertCreated()->json();
        $this->assertEquals(200, $free['discount_amount']);
        $this->assertEquals(0, $free['total_amount']);
        $this->assertSame('paid', $free['status']);
    }

    public function test_credit_sale_then_later_payments_and_customer_balance(): void
    {
        $c = $this->customer();
        $sale = $this->postJson('/api/sales', ['customer_id' => $c['id'], 'items' => [['product_id' => $this->caftan['id'], 'quantity' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 200]]])->assertCreated()->json();
        $this->assertSame('partial', $sale['status']);
        $this->assertEquals(300, $sale['balance_due']);

        $list = collect($this->getJson('/api/customers')->json())->firstWhere('id', $c['id']);
        $this->assertEquals(300, $list['balance_due']);
        $this->assertEquals(500, $list['sales_sum_total_amount']);
        $this->getJson('/api/sales?due=1')->assertJsonCount(1, 'data');
        $this->getJson('/api/sales?q=Nadia')->assertJsonCount(1, 'data');

        // Pas plus que le reste à payer
        $this->postJson("/api/sales/{$sale['id']}/payments", ['amount' => 301, 'method' => 'cash'])->assertStatus(422);
        // Une fiche avec un reste à payer ne peut pas être supprimée
        $this->deleteJson("/api/customers/{$c['id']}")->assertStatus(422);
        $sale = $this->postJson("/api/sales/{$sale['id']}/payments", ['amount' => 100, 'method' => 'transfer'])->assertOk()->json();
        $this->assertSame('partial', $sale['status']);
        $sale = $this->patchJson("/api/sales/{$sale['id']}/status", ['status' => 'paid'])->assertOk()->json(); // « Marquer payée »
        $this->assertSame('paid', $sale['status']);
        $this->assertEquals(500, $sale['paid_amount']);
        $this->assertSame('mixed', $sale['payment_method']);
        $this->assertEquals(0, $this->getJson("/api/customers/{$c['id']}")->json('balance_due'));
    }

    public function test_return_refunds_only_what_was_paid_and_restocks(): void
    {
        $sale = $this->postJson('/api/sales', ['items' => [['product_id' => $this->robe['id'], 'quantity' => 3]],
            'discount_type' => 'amount', 'discount_value' => 60, 'payments' => [['method' => 'cash', 'amount' => 540]]])->assertCreated()->json();
        $detail = $sale['details'][0]['id'];

        $this->postJson("/api/sales/{$sale['id']}/returns", ['items' => [['sale_detail_id' => $detail, 'quantity' => 4]]])->assertStatus(422);
        $res = $this->postJson("/api/sales/{$sale['id']}/returns", ['items' => [['sale_detail_id' => $detail, 'quantity' => 1]], 'refund_method' => 'cash', 'reason' => 'Taille'])
            ->assertCreated()->json();
        $this->assertEquals(180, $res['return']['return_amount'], 'Remise répartie au prorata');
        $this->assertEquals(180, $res['return']['refund_amount']);
        $this->assertStringStartsWith('R-', $res['return']['reference']);
        $this->assertEquals(360, $res['sale']['paid_amount']);
        $this->assertEquals(0, $res['sale']['balance_due']);
        $this->assertSame(8, $this->stock($this->robe));

        // Vente à crédit : rendre un article réduit la dette, sans remboursement
        $credit = $this->postJson('/api/sales', ['items' => [['product_id' => $this->robe['id'], 'quantity' => 2]], 'status' => 'pending'])->assertCreated()->json();
        $r = $this->postJson("/api/sales/{$credit['id']}/returns", ['items' => [['sale_detail_id' => $credit['details'][0]['id'], 'quantity' => 1]]])->assertCreated()->json();
        $this->assertEquals(0, $r['return']['refund_amount']);
        $this->assertEquals(200, $r['sale']['balance_due']);

        // Tout rendre : statut « retournée »
        $r = $this->postJson("/api/sales/{$credit['id']}/returns", ['items' => [['sale_detail_id' => $credit['details'][0]['id'], 'quantity' => 1]]])->assertCreated()->json();
        $this->assertSame('returned', $r['sale']['status']);
    }

    public function test_exchange_with_store_credit_then_paying_with_it(): void
    {
        $c = $this->customer();
        $sale = $this->postJson('/api/sales', ['customer_id' => $c['id'], 'items' => [['product_id' => $this->robe['id'], 'quantity' => 1]],
            'payments' => [['method' => 'card', 'amount' => 200]]])->assertCreated()->json();
        $this->postJson("/api/sales/{$sale['id']}/returns", ['items' => [['sale_detail_id' => $sale['details'][0]['id'], 'quantity' => 1]], 'refund_method' => 'credit'])
            ->assertCreated();
        $this->assertEquals(200, Customer::find($c['id'])->credit_balance);

        // Nouvelle vente (échange) : avoir + complément en espèces
        $new = $this->postJson('/api/sales', ['customer_id' => $c['id'], 'items' => [['product_id' => $this->caftan['id'], 'quantity' => 1]],
            'payments' => [['method' => 'credit', 'amount' => 200], ['method' => 'cash', 'amount' => 300]]])->assertCreated()->json();
        $this->assertSame('paid', $new['status']);
        $this->assertEquals(0, Customer::find($c['id'])->credit_balance);

        // Avoir insuffisant, ou sans cliente : refusé
        $this->postJson('/api/sales', ['customer_id' => $c['id'], 'items' => [['product_id' => $this->robe['id'], 'quantity' => 1]],
            'payments' => [['method' => 'credit', 'amount' => 50]]])->assertStatus(422)->assertJsonValidationErrors('payments');
        $this->postJson('/api/sales', ['items' => [['product_id' => $this->robe['id'], 'quantity' => 1]],
            'payments' => [['method' => 'credit', 'amount' => 50]]])->assertStatus(422);
        $this->assertSame(10, $this->stock($this->robe), 'Vente refusée : stock inchangé (transaction annulée)');
    }

    public function test_overpayment_is_rejected_and_cancel_refunds_everything(): void
    {
        $this->postJson('/api/sales', ['items' => [['product_id' => $this->robe['id'], 'quantity' => 1]],
            'payments' => [['method' => 'card', 'amount' => 250]]])->assertStatus(422)->assertJsonValidationErrors('payments');
        $this->postJson('/api/sales', ['items' => [['product_id' => $this->robe['id'], 'quantity' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 200]], 'cash_received' => 150])->assertStatus(422)->assertJsonValidationErrors('cash_received');

        $c = $this->customer();
        Customer::find($c['id'])->forceFill(['credit_balance' => 100])->save();
        $sale = $this->postJson('/api/sales', ['customer_id' => $c['id'], 'items' => [['product_id' => $this->robe['id'], 'quantity' => 2]],
            'payments' => [['method' => 'credit', 'amount' => 100], ['method' => 'cash', 'amount' => 150]]])->assertCreated()->json();
        $this->postJson("/api/sales/{$sale['id']}/returns", ['items' => [['sale_detail_id' => $sale['details'][0]['id'], 'quantity' => 1]]])->assertCreated();

        $done = $this->postJson("/api/sales/{$sale['id']}/cancel", ['refund_method' => 'cash'])->assertOk()->json();
        $this->assertSame('cancelled', $done['status']);
        $this->assertEquals(0, $done['paid_amount']);
        $this->assertEquals(100, Customer::find($c['id'])->credit_balance, 'Avoir utilisé restitué');
        $this->assertSame(10, $this->stock($this->robe));
        $this->postJson("/api/sales/{$sale['id']}/cancel")->assertStatus(422);
        $this->postJson("/api/sales/{$sale['id']}/payments", ['amount' => 10, 'method' => 'cash'])->assertStatus(422);
    }

    public function test_references_stay_unique_and_exact_sku_lookup(): void
    {
        $refs = collect(range(1, 3))->map(fn () => $this->postJson('/api/sales', ['items' => [['product_id' => $this->robe['id'], 'quantity' => 1]]])
            ->assertCreated()->json('reference'));
        $this->assertSame(3, $refs->unique()->count());
        $this->assertSame('V-'.now()->year.'-0003', $refs->last());

        $this->getJson('/api/products?exact_sku=CF-1')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Caftan brodé');
        $this->getJson('/api/products?exact_sku=CF')->assertJsonCount(0, 'data');
    }
}
