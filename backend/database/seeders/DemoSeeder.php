<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Notification;
use App\Models\Product;
use App\Models\Publication;
use App\Models\Purchase;
use App\Models\Role;
use App\Models\Sale;
use App\Models\Supplier;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\ReferenceGenerator;
use App\Services\SaleService;
use App\Services\StockService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Boutiques de démonstration : php artisan db:seed --class=DemoSeeder        (suppression : php artisan lookia:clear-demo)
 *
 * 90 jours d'activité rejoués dans l'ordre avec les vrais services (SaleService, StockService) : stock, paiements et avoirs
 * sont donc cohérents. Données fictives : les boutiques portent « (démo) », les numéros 0600 00 00 xx ne sont à personne,
 * rien n'apparaît dans la vitrine publique, et aucune publication n'est marquée « publiée » ni dotée de statistiques.
 * Une boutique qui a déjà des produits est laissée telle quelle.
 */
class DemoSeeder extends Seeder
{
    public const DAYS = 90;

    /** [e-mail, nom, boutique, ventes, nombre de clientes, articles, équipe] */
    public const SHOPS = [
        ['demo@lookia.ma', 'Yasmine Alaoui', 'Maison Yasmine (démo)', 120, 18,
            ['robe-terracotta', 'robe-moutarde', 'robe-fluide', 'manteau-marine', 'chemise-rayee', 'blouse-rouge', 'chemises-blanches',
                'caftan-violet', 'caftan-rouge', 'caftan-ivoire', 'ensemble-amande', 'ensemble-blanc'],
            [['stock@lookia.ma', 'Sara Bennis', true], ['ancienne@demo.lookia.ma', 'Hind Chraibi', false]]],
        ['salma@demo.lookia.ma', 'Salma Idrissi', 'Dar Salma Caftans (démo)', 45, 12,
            ['caftan-violet', 'caftan-rouge', 'caftan-ivoire', 'ensemble-amande', 'robe-fluide', 'robe-terracotta'],
            [['stock.salma@demo.lookia.ma', 'Meryem Tahiri', true]]],
        ['ines@demo.lookia.ma', 'Inès Berrada', 'Inès Prêt-à-porter (démo)', 50, 12,
            ['robe-terracotta', 'robe-moutarde', 'manteau-marine', 'chemise-rayee', 'blouse-rouge', 'chemises-blanches', 'ensemble-blanc', 'robe-fluide'], []],
        ['kenza@demo.lookia.ma', 'Kenza Amrani', 'Atelier Kenza (démo)', 25, 8,
            ['robe-moutarde', 'chemise-rayee', 'ensemble-blanc', 'ensemble-amande', 'chemises-blanches', 'robe-fluide'], []],
    ];

    /** photo => [nom, catégorie, prix d'achat, prix de vente, description, tailles, couleur] */
    private const ITEMS = [
        'robe-terracotta' => ['Robe chemise terracotta', 'Robes', 210, 449, 'Robe longue boutonnée, col montant et ceinture assortie.', ['S', 'M', 'L'], 'Terracotta'],
        'robe-moutarde' => ['Robe moutarde à petits pois', 'Robes', 165, 349, 'Robe à manches courtes, décolleté en V et taille marquée.', ['S', 'M', 'L'], 'Moutarde'],
        'robe-fluide' => ['Robe fluide en lin', 'Robes', 190, 390, 'Robe ample en lin clair, manches larges.', ['M', 'L', 'XL'], 'Écru'],
        'manteau-marine' => ['Manteau long marine', 'Manteaux', 420, 890, 'Manteau long ouvert, coupe droite.', ['S', 'M', 'L'], 'Marine'],
        'chemise-rayee' => ['Chemise rayée oversize', 'Hauts et chemises', 120, 279, 'Chemise ample à fines rayures.', ['M', 'L', 'XL'], 'Violet'],
        'blouse-rouge' => ['Blouse rouge à col en dentelle', 'Hauts et chemises', 130, 299, 'Blouse à col travaillé et manches longues.', ['S', 'M', 'L'], 'Rouge'],
        'chemises-blanches' => ['Chemise blanche en coton', 'Hauts et chemises', 95, 219, 'Chemise droite en coton, à porter rentrée ou ouverte.', ['S', 'M', 'L', 'XL'], 'Blanc'],
        'caftan-violet' => ['Caftan brodé violet', 'Caftans', 620, 1290, 'Caftan brodé au fil doré, manches longues.', ['M', 'L'], 'Violet'],
        'caftan-rouge' => ['Caftan velours rouge', 'Caftans', 700, 1450, 'Caftan en velours, broderie ton sur ton.', ['M', 'L'], 'Rouge'],
        'caftan-ivoire' => ['Caftan ivoire et or', 'Caftans', 890, 1850, 'Caftan de cérémonie ivoire, broderie dorée et ceinture.', ['S', 'M', 'L'], 'Ivoire'],
        'ensemble-amande' => ['Ensemble vert amande', 'Ensembles', 340, 690, 'Ensemble jupe longue et veste nouée.', ['S', 'M', 'L'], 'Vert amande'],
        'ensemble-blanc' => ['Ensemble blanc en coton', 'Ensembles', 230, 489, 'Haut et pantalon assortis, coupe souple.', ['S', 'M', 'L'], 'Blanc'],
    ];

    private const SUPPLIERS = [['Textile Atlas (démo)', 'Mme Filali'], ['Broderie Médina (démo)', 'M. Sqalli'], ['Confection Anfa (démo)', 'Mme Kettani']];

    private const CUSTOMERS = ['Nadia El Fassi', 'Imane Tazi', 'Khadija Mansouri', 'Loubna Cherkaoui', 'Soukaina Rami', 'Ghita Benjelloun', 'Houda Ziani',
        'Asmae Lahlou', 'Rim Saidi', 'Fatima Zahra Naciri', 'Zineb Hakimi', 'Oumaima Slaoui', 'Samira Ouazzani', 'Hajar Belkadi', 'Laila Sefrioui',
        'Nawal Guessous', 'Dounia Kabbaj', 'Siham Moutawakil'];

    private StockService $stock;

    private SaleService $sales;

    public function run(): void
    {
        $this->stock = app(StockService::class);
        $this->sales = app(SaleService::class);
        $realNow = Carbon::now()->toImmutable();
        try {
            foreach (self::SHOPS as $i => $shop) {
                mt_srand(2026 + $i); // même résultat à chaque lancement
                Carbon::setTestNow($realNow->subDays(self::DAYS)->setTime(9, 0));
                DB::transaction(fn () => $this->shop($shop, $i, $realNow));
            }
        } finally {
            Carbon::setTestNow();
            mt_srand();
            Auth::forgetGuards();
        }
    }

    /** E-mails de tous les comptes de démonstration (commerçantes puis équipes). */
    public static function emails(): array
    {
        return [...array_column(self::SHOPS, 0), ...array_merge(...array_map(fn ($s) => array_column($s[6], 0), self::SHOPS))];
    }

    private function shop(array $shop, int $index, \DateTimeInterface $realNow): void
    {
        [$email, $name, $shopName, $salesCount, $customersCount, $photos, $team] = $shop;
        $owner = User::firstOrCreate(['email' => $email], ['name' => $name, 'shop_name' => $shopName, 'password' => 'Demo12345',
            'phone' => $this->phone($index * 25), 'role_id' => Role::idFor(Role::MERCHANT), 'showcase_opt_in' => false]);
        foreach ($team as [$mail, $member, $active]) {
            User::firstOrCreate(['email' => $mail], ['name' => $member, 'password' => 'Stock12345', 'role_id' => Role::idFor(Role::STOCK_MANAGER),
                'merchant_id' => $owner->id, 'is_active' => $active]);
        }
        Auth::setUser($owner);
        if (Product::exists()) {
            return;
        }

        $products = $this->catalogue($owner, $photos);
        $end = Carbon::instance($realNow)->subMinutes(90);

        // Agenda : ventes, puis encaissements et retours ajoutés au fil des ventes. Toujours rejoué du plus ancien au plus récent.
        $agenda = [];
        $weights = [0 => 1, 1 => 2, 2 => 2, 3 => 3, 4 => 3, 5 => 4, 6 => 6]; // dimanche calme, samedi chargé
        $days = [];
        for ($d = self::DAYS - 2; $d >= 0; $d--) {
            $day = Carbon::instance($realNow)->subDays($d)->startOfDay();
            $days = [...$days, ...array_fill(0, $weights[$day->dayOfWeek], $day)];
        }
        for ($n = 0; $n < $salesCount; $n++) {
            $at = $this->pick($days)->copy()->setTime(mt_rand(10, 19), mt_rand(0, 59));
            $agenda[] = [($at->gt($end) ? $end->copy()->subMinutes(mt_rand(0, 240)) : $at)->timestamp, 'sale', null];
        }
        $first = Carbon::now()->timestamp;
        $customers = [];
        while ($agenda) {
            usort($agenda, fn ($a, $b) => $a[0] <=> $b[0]);
            [$at, $kind, $data] = array_shift($agenda);
            Carbon::setTestNow(Carbon::createFromTimestamp($at, config('app.timezone')));
            if ($kind === 'pay') {
                $sale = $this->sales->addPayment(Sale::findOrFail($data[0]), $data[1], $this->pick(['cash', 'cash', 'card', 'transfer']), null, $owner);
                ActivityLogger::log('sale.payment', $sale, ['amount' => $data[1]]);
            } elseif ($kind === 'return') {
                $sale = Sale::with('details')->findOrFail($data);
                $return = $this->sales->createReturn($sale, [['sale_detail_id' => $sale->details[0]->id, 'quantity' => 1]], 'credit', 'Taille non adaptée', $owner);
                ActivityLogger::log('sale.return', $sale, ['reference' => $return->reference, 'amount' => $return->return_amount, 'refund' => $return->refund_amount]);
            } else {
                // Les clientes arrivent peu à peu
                $known = (int) ceil($customersCount * min(1, .35 + ($at - $first) / (self::DAYS * 86400)));
                while (count($customers) < min($known, $customersCount)) {
                    $customers[] = Customer::create(['name' => self::CUSTOMERS[(count($customers) + $index * 5) % count(self::CUSTOMERS)],
                        'phone' => $this->phone($index * 25 + count($customers) + 1)]);
                }
                array_push($agenda, ...$this->sale($owner, $products, $customers, $at, $end->timestamp));
            }
        }

        Carbon::setTestNow($end);
        $this->finish($owner, $products, $realNow);
    }

    /** Catalogue, fournisseurs et stock de départ. @return Product[] */
    private function catalogue(User $owner, array $photos): array
    {
        $suppliers = array_map(fn ($s) => Supplier::create(['name' => $s[0], 'contact_name' => $s[1]]), self::SUPPLIERS);
        $categories = [];
        $products = [];
        foreach ($photos as $i => $photo) {
            [$name, $cat, $buy, $sell, $text, $sizes, $color] = self::ITEMS[$photo];
            $categories[$cat] ??= Category::create(['name' => $cat]);
            $p = Product::create(['sku' => strtoupper(substr($cat, 0, 3)).'-'.(101 + $i), 'name' => $name, 'description' => $text,
                'category_id' => $categories[$cat]->id, 'supplier_id' => $suppliers[$cat === 'Caftans' ? 1 : $i % 2 * 2]->id,
                'purchase_price' => $buy, 'sale_price' => $sell, 'quantity' => 0, 'min_threshold' => $cat === 'Caftans' ? 2 : 4]);
            $path = "products/{$owner->id}/demo-{$photo}.jpg";
            Storage::disk('public')->put($path, file_get_contents(database_path("seeders/demo/{$photo}.jpg")));
            $p->images()->create(['merchant_id' => $owner->id, 'path' => $path, 'is_main' => true]);
            foreach ($sizes as $size) {
                $p->variants()->create(['merchant_id' => $owner->id, 'size' => $size, 'color' => $color, 'quantity' => 0]);
            }
            $this->stock->move($p, 'in', $cat === 'Caftans' ? 6 : mt_rand(12, 18), 'Stock initial');
            ActivityLogger::log('product.create', $p, ['sku' => $p->sku]);
            $products[] = $p;
        }

        return $products;
    }

    /** Une vente à la caisse. Retourne les suites à rejouer plus tard (solde d'un acompte, retour). */
    private function sale(User $owner, array $products, array $customers, int $at, int $end): array
    {
        $items = [];
        $total = 0;
        foreach (range(1, $this->pick([1, 1, 1, 2, 2, 3])) as $_) {
            $p = $this->pick($products);
            if (isset($items[$p->id])) {
                continue;
            }
            $p->refresh();
            if ($p->quantity <= $p->min_threshold) {
                $this->purchase($owner, [$p], true);
                $p->refresh();
            }
            $items[$p->id] = ['product_id' => $p->id, 'quantity' => 1, 'unit_price' => $p->sale_price];
            $total += $p->sale_price;
        }
        $data = ['items' => array_values($items)];
        if (mt_rand(1, 100) <= 15) {
            $data += ['discount_type' => 'percent', 'discount_value' => $this->pick([5, 10, 10, 15])];
            $total = round($total - round($total * $data['discount_value'] / 100, 2), 2);
        }

        $later = [];
        $dice = mt_rand(1, 100);
        $deposit = $dice <= 14 || $total > 2500;
        $customer = $deposit || mt_rand(1, 100) <= 65 ? $this->pick($customers) : null;
        $data['customer_id'] = $customer?->id;
        $balance = 0;
        if ($deposit) {
            $paid = $dice <= 4 ? 0 : round($total * $this->pick([.3, .5, .5]) / 10) * 10;
            $data['payments'] = $paid ? [['method' => 'cash', 'amount' => $paid]] : [];
            $balance = round($total - $paid, 2);
        } elseif ($dice <= 22 && $total > 600) {
            $data['payments'] = [['method' => 'cash', 'amount' => 300], ['method' => 'card', 'amount' => round($total - 300, 2)]];
        } else {
            $method = $this->pick(['cash', 'cash', 'cash', 'card', 'card', 'transfer']);
            $data['payments'] = [['method' => $method, 'amount' => $total]];
            if ($method === 'cash') {
                $data['cash_received'] = ceil($total / 100) * 100;
            }
        }
        $sale = $this->sales->create($data, $owner);
        ActivityLogger::log('sale.create', $sale, ['total' => $sale->total_amount, 'paid' => $sale->paid_amount]);

        if ($balance > 0) {
            $when = $at + mt_rand(5, 21) * 86400;
            if ($when < $end) {
                $later[] = [$when, 'pay', [$sale->id, $balance]];
            }
        } elseif ($customer && mt_rand(1, 100) <= 8) {
            $when = $at + mt_rand(1, 6) * 86400;
            if ($when < $end) {
                $later[] = [$when, 'return', $sale->id];
            }
        }

        return $later;
    }

    private function purchase(User $owner, array $products, bool $receive): Purchase
    {
        $p = ReferenceGenerator::create(Purchase::class, 'A', ['supplier_id' => $products[0]->supplier_id, 'created_by' => $owner->id,
            'purchase_date' => now(), 'status' => 'pending']);
        $total = 0;
        foreach ($products as $product) {
            $qty = $product->purchase_price > 500 ? 5 : 12;
            $p->details()->create(['merchant_id' => $owner->id, 'product_id' => $product->id, 'quantity' => $qty,
                'unit_cost' => $product->purchase_price, 'line_total' => $qty * $product->purchase_price]);
            $total += $qty * $product->purchase_price;
            if ($receive) {
                $this->stock->move($product, 'in', $qty, "Achat {$p->reference}", ['purchase_id' => $p->id]);
            }
        }
        $p->update(['total_amount' => $total, 'status' => $receive ? 'received' : 'pending']);
        ActivityLogger::log('purchase.create', $p, ['total' => $total]);

        return $p;
    }

    /** État du jour : une rupture, deux stocks faibles, une commande en attente, des publications à relire. */
    private function finish(User $owner, array $products, \DateTimeInterface $realNow): void
    {
        foreach ([[1, 0], [2, 2], [4, 1]] as [$i, $left]) {
            $this->stock->move($products[$i], 'adjustment', $left, 'Inventaire');
        }
        $this->purchase($owner, [$products[1]->refresh()], false);

        // Les quantités par taille suivent le stock réel
        foreach ($products as $p) {
            $left = $p->refresh()->quantity;
            $variants = $p->variants()->get();
            foreach ($variants as $k => $v) {
                $share = intdiv($left, $variants->count()) + ($k < $left % $variants->count() ? 1 : 0);
                $v->update(['quantity' => $share]);
            }
        }

        // Brouillons et programmations seulement : sans compte connecté, LOOKIA les proposera « à publier vous-même »
        foreach ([[0, null], [3, null], [5, 2], [count($products) - 1, 5]] as [$i, $inDays]) {
            $p = $products[$i];
            $path = "publications/{$owner->id}/demo-{$p->sku}.jpg";
            Storage::disk('public')->copy($p->images()->value('path'), $path);
            $pub = new Publication(['content_type' => 'post', 'status' => $inDays ? 'scheduled' : 'draft', 'platforms' => ['instagram', 'facebook'],
                'image_path' => $path, 'ai_generated' => false, 'hashtags' => '#ModeMaroc #Boutique #NouvelleCollection',
                'caption' => "{$p->name}\n\n{$p->description}\nPrix : ".number_format($p->sale_price, 0, ',', ' ')." DH\n\nEn boutique ou par message.",
                'scheduled_at' => $inDays ? Carbon::instance($realNow)->addDays($inDays)->setTime(18, 30) : null]);
            $pub->save();
            ActivityLogger::log('publication.create', $pub);
        }
        Notification::where('created_at', '<', Carbon::instance($realNow)->subDays(3))->update(['is_read' => true]);
    }

    private function pick(array $from): mixed
    {
        return $from[mt_rand(0, count($from) - 1)];
    }

    private function phone(int $n): string
    {
        return sprintf('06000000%02d', $n % 100);
    }
}
