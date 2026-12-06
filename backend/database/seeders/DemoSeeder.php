<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Supplier;
use App\Models\User;
use App\Services\StockService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Auth;

/**
 * Données d'exemple (développement uniquement) : php artisan db:seed --class=DemoSeeder
 * Compte : demo@lookia.ma / Demo12345 · gestionnaire : stock@lookia.ma / Stock12345
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        $merchant = User::firstOrCreate(['email' => 'demo@lookia.ma'], [
            'name' => 'Yacine Commerçant', 'shop_name' => 'Boutique Lookia Demo', 'password' => 'Demo12345', 'role_id' => 2,
        ]);
        User::firstOrCreate(['email' => 'stock@lookia.ma'], [
            'name' => 'Sara Gestionnaire', 'password' => 'Stock12345', 'role_id' => 3, 'merchant_id' => $merchant->id,
        ]);
        Auth::setUser($merchant);
        if (Product::exists()) {
            return;
        }
        $stock = app(StockService::class);

        $cats = collect(['Vêtements', 'Chaussures', 'Montres', 'Lunettes', 'Accessoires'])
            ->mapWithKeys(fn ($n) => [$n => Category::create(['name' => $n])]);
        $sup = Supplier::create(['name' => 'Atlas Textile', 'contact_name' => 'M. Benali', 'phone' => '0522000000', 'email' => 'contact@atlas-textile.ma']);
        $sup2 = Supplier::create(['name' => 'Casa Shoes Import', 'phone' => '0522111111']);

        $items = [
            ['VET-001', 'Veste en jean oversize', 'Vêtements', 250, 499, 24, $sup],
            ['VET-002', 'Robe satinée lilas', 'Vêtements', 180, 390, 4, $sup],
            ['VET-003', 'T-shirt coton bio blanc', 'Vêtements', 45, 129, 60, $sup],
            ['CHA-001', 'Sneakers cuir blanches', 'Chaussures', 320, 690, 12, $sup2],
            ['CHA-002', 'Bottines daim camel', 'Chaussures', 400, 850, 0, $sup2],
            ['MON-001', 'Montre minimaliste acier', 'Montres', 300, 750, 7, null],
            ['LUN-001', 'Lunettes de soleil aviateur', 'Lunettes', 90, 260, 3, null],
            ['ACC-001', 'Sac bandoulière cuir', 'Accessoires', 210, 480, 15, null],
        ];
        $products = [];
        foreach ($items as [$sku, $name, $cat, $buy, $sell, $qty, $s]) {
            $p = Product::create(['sku' => $sku, 'name' => $name, 'category_id' => $cats[$cat]->id, 'supplier_id' => $s?->id,
                'purchase_price' => $buy, 'sale_price' => $sell, 'quantity' => 0, 'min_threshold' => 5,
                'description' => "{$name}, sélection LOOKIA."]);
            if ($qty > 0) {
                $stock->move($p, 'in', $qty + 10, 'Stock initial');
            }
            $products[] = $p;
        }
        $customers = collect(['Salma El Idrissi', 'Omar Tazi', 'Nadia Berrada'])->map(fn ($n) => Customer::create(['name' => $n, 'phone' => '06'.rand(10000000, 99999999)]));

        for ($i = 0; $i < 18; $i++) {
            $p = collect($products)->filter(fn ($p) => $p->fresh()->quantity > 2)->random();
            $q = rand(1, 2);
            $sale = Sale::create(['customer_id' => $customers->random()->id, 'created_by' => $merchant->id,
                'reference' => sprintf('V-%d-%04d', now()->year, $i + 1), 'sale_date' => now()->subDays(rand(0, 28))->setTime(rand(9, 20), rand(0, 59)), 'status' => 'paid']);
            $sale->details()->create(['merchant_id' => $merchant->id, 'product_id' => $p->id, 'quantity' => $q, 'unit_price' => $p->sale_price, 'line_total' => $p->sale_price * $q]);
            $stock->move($p, 'out', $q, "Vente {$sale->reference}", ['sale_id' => $sale->id]);
            $sale->update(['total_amount' => $p->sale_price * $q]);
        }
    }
}
