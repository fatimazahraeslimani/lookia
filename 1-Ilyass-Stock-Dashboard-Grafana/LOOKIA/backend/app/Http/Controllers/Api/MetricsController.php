<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * Métriques de LOOKIA au format texte de Prometheus (GET /api/metrics).
 *
 * Prometheus interroge cette adresse toutes les 15 s ; Grafana affiche ensuite les courbes.
 * Les valeurs portent sur toute la plateforme (toutes boutiques confondues).
 * Si METRICS_TOKEN est défini, l'appel doit fournir « Authorization: Bearer <METRICS_TOKEN> ».
 */
class MetricsController extends Controller
{
    /** @var list<string> */
    private array $lines = [];

    public function __invoke(Request $request): Response
    {
        $token = (string) config('services.metrics.token');
        if ($token !== '' && ! hash_equals($token, (string) $request->bearerToken())) {
            abort(401, 'Jeton de métriques invalide.');
        }

        $this->gauge('lookia_info', 'Informations sur la version déployée.', 1, [
            'app_version' => (string) config('app.version'),
            'laravel' => app()->version(),
            'php' => PHP_VERSION,
        ]);

        try {
            DB::select('select 1');
            $dbUp = 1;
        } catch (\Throwable) {
            $dbUp = 0;
        }
        $this->gauge('lookia_database_up', 'La base de données répond (1) ou non (0).', $dbUp);

        if ($dbUp === 1) {
            $this->business();
        }

        return response(implode("\n", $this->lines)."\n", 200, [
            'Content-Type' => 'text/plain; version=0.0.4; charset=utf-8',
        ]);
    }

    private function business(): void
    {
        $roles = DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')
            ->select('roles.code', DB::raw('count(*) as n'))->groupBy('roles.code')->pluck('n', 'code');
        $this->header('lookia_users', 'Nombre de comptes utilisateurs par rôle.');
        foreach (['admin', 'merchant', 'stock_manager'] as $role) {
            $this->sample('lookia_users', (int) ($roles[$role] ?? 0), ['role' => $role]);
        }

        $products = DB::table('products')->where('is_archived', false);
        $this->gauge('lookia_products', 'Produits actifs (non archivés).', (clone $products)->count());
        $this->gauge('lookia_stock_units', 'Unités en stock, tous produits actifs.', (int) (clone $products)->sum('quantity'));
        $this->gauge('lookia_stock_value_mad', 'Valeur du stock au prix d\'achat (MAD).', (float) (clone $products)->sum(DB::raw('quantity * purchase_price')));
        $this->gauge('lookia_products_low_stock', 'Produits sous le seuil d\'alerte (stock > 0).',
            (clone $products)->whereColumn('quantity', '<=', 'min_threshold')->where('quantity', '>', 0)->count());
        $this->gauge('lookia_products_out_of_stock', 'Produits en rupture de stock.', (clone $products)->where('quantity', '<=', 0)->count());

        $sales = DB::table('sales')->where('status', '!=', 'cancelled');
        $this->counter('lookia_sales_total', 'Ventes enregistrées (hors annulées).', (clone $sales)->count());
        $this->counter('lookia_revenue_mad_total', 'Chiffre d\'affaires cumulé net des retours (MAD).',
            (float) (clone $sales)->sum(DB::raw('total_amount - returned_amount')));
        $this->gauge('lookia_revenue_today_mad', 'Chiffre d\'affaires du jour net des retours (MAD).',
            (float) (clone $sales)->where('sale_date', '>=', now()->startOfDay())->sum(DB::raw('total_amount - returned_amount')));

        $this->byStatus('lookia_tryon_generations', 'Générations d\'essayage virtuel par statut.',
            'generated_images', ['pending', 'processing', 'completed', 'failed']);
        $this->byStatus('lookia_publications', 'Publications réseaux sociaux par statut.', 'publications',
            ['draft', 'scheduled', 'publishing', 'published', 'partial', 'failed', 'manual_required']);

        $this->gauge('lookia_queue_jobs_pending', 'Tâches en attente dans la file (queue:work).', DB::table('jobs')->count());
        $this->gauge('lookia_queue_jobs_failed', 'Tâches de la file en échec.', DB::table('failed_jobs')->count());
    }

    /** @param list<string> $known statuts toujours exportés (à 0 si absents), pour des courbes continues */
    private function byStatus(string $name, string $help, string $table, array $known): void
    {
        $counts = DB::table($table)->select('status', DB::raw('count(*) as n'))->groupBy('status')->pluck('n', 'status');
        $this->header($name, $help);
        foreach (array_unique([...$known, ...$counts->keys()->all()]) as $status) {
            $this->sample($name, (int) ($counts[$status] ?? 0), ['status' => (string) $status]);
        }
    }

    private function gauge(string $name, string $help, int|float $value, array $labels = []): void
    {
        $this->header($name, $help);
        $this->sample($name, $value, $labels);
    }

    private function counter(string $name, string $help, int|float $value): void
    {
        $this->lines[] = "# HELP {$name} {$help}";
        $this->lines[] = "# TYPE {$name} counter";
        $this->sample($name, $value);
    }

    private function header(string $name, string $help): void
    {
        $this->lines[] = "# HELP {$name} {$help}";
        $this->lines[] = "# TYPE {$name} gauge";
    }

    private function sample(string $name, int|float $value, array $labels = []): void
    {
        $pairs = [];
        foreach ($labels as $k => $v) {
            $pairs[] = $k.'="'.addcslashes($v, "\\\"\n").'"';
        }
        $this->lines[] = $name.($pairs ? '{'.implode(',', $pairs).'}' : '').' '.$value;
    }
}
