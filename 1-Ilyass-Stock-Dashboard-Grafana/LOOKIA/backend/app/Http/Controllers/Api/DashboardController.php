<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\GeneratedImage;
use App\Models\Product;
use App\Models\Publication;
use App\Models\Sale;
use App\Models\SaleDetail;
use App\Models\StockMovement;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function index()
    {
        $valid = fn ($q) => $q->where('status', '!=', 'cancelled');

        return [
            'kpis' => [
                'products' => Product::active()->count(),
                'stock_value' => (float) Product::active()->sum(DB::raw('quantity * purchase_price')),
                'revenue_month' => (float) Sale::where($valid)->where('sale_date', '>=', now()->startOfMonth())->sum(DB::raw('total_amount - returned_amount')),
                'revenue_prev_month' => (float) Sale::where($valid)->whereBetween('sale_date', [now()->subMonthNoOverflow()->startOfMonth(), now()->subMonthNoOverflow()->endOfMonth()])->sum(DB::raw('total_amount - returned_amount')),
                'sales_month' => Sale::where($valid)->where('sale_date', '>=', now()->startOfMonth())->count(),
                'publications' => Publication::where('status', 'published')->count(),
                'scheduled' => Publication::where('status', 'scheduled')->count(),
                'views' => (int) Publication::sum('views_count'),
                // Interactions réellement collectées par les API (j'aime + commentaires + partages) ; les vues demandent des autorisations supplémentaires
                'interactions' => (int) Publication::sum(DB::raw('COALESCE(likes_count, 0) + COALESCE(comments_count, 0) + COALESCE(shares_count, 0)')),
                'todo' => Publication::query()->tab('todo')->count(),
                'generations' => GeneratedImage::where('status', 'completed')->count(),
            ],
            'alerts' => [
                'low' => Product::lowStock()->orderBy('quantity')->limit(8)->get(['id', 'name', 'sku', 'quantity', 'min_threshold']),
                'out' => Product::outOfStock()->limit(8)->get(['id', 'name', 'sku', 'quantity', 'min_threshold']),
                'low_count' => Product::lowStock()->count(),
                'out_count' => Product::outOfStock()->count(),
            ],
            'recent_sales' => Sale::with('customer:id,name')->latest('sale_date')->limit(6)->get(),
            'recent_movements' => StockMovement::with(['product:id,name,sku', 'user:id,name'])->latest()->limit(6)->get(),
            'recent_generations' => GeneratedImage::with('product:id,name')->latest()->limit(4)->get(),
            'sales_chart' => $this->salesSeries(30),
            'marketing_chart' => $this->marketingSeries(6),
        ];
    }

    public function stats(Request $request)
    {
        $days = min(max((int) $request->days ?: 30, 7), 365);
        $from = now()->subDays($days - 1)->startOfDay();
        $valid = fn ($q) => $q->where('status', '!=', 'cancelled');

        $top = SaleDetail::query()->select('product_id', DB::raw('SUM(quantity) as qty'), DB::raw('SUM(line_total) as revenue'))
            ->whereHas('sale', fn ($q) => $q->where('status', '!=', 'cancelled')->where('sale_date', '>=', $from))
            ->groupBy('product_id')->orderByDesc('qty')->limit(10)->with('product:id,name,sku')->get();

        $byCategory = Product::active()->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->select(DB::raw("COALESCE(categories.name, 'Sans catégorie') as name"), DB::raw('COUNT(*) as products'),
                DB::raw('SUM(products.quantity * products.purchase_price) as value'))
            ->groupBy('categories.name')->get();

        $pubs = Publication::where('status', 'published');
        $views = (int) (clone $pubs)->sum('views_count');
        $likes = (int) (clone $pubs)->sum('likes_count');
        $comments = (int) (clone $pubs)->sum('comments_count');
        $shares = (int) (clone $pubs)->sum('shares_count');

        return [
            'commercial' => [
                'products' => Product::active()->count(),
                'stock_value' => (float) Product::active()->sum(DB::raw('quantity * purchase_price')),
                'stock_sale_value' => (float) Product::active()->sum(DB::raw('quantity * sale_price')),
                'sales_count' => Sale::where($valid)->where('sale_date', '>=', $from)->count(),
                'revenue' => (float) Sale::where($valid)->where('sale_date', '>=', $from)->sum(DB::raw('total_amount - returned_amount')),
                'purchases_total' => (float) DB::table('purchases')->where('merchant_id', $request->user()->merchantId())
                    ->where('status', 'received')->where('purchase_date', '>=', $from)->sum('total_amount'),
                'top_products' => $top,
                'by_category' => $byCategory,
                'sales_chart' => $this->salesSeries($days),
            ],
            'marketing' => [
                'publications' => (clone $pubs)->count(),
                'views' => $views, 'likes' => $likes, 'comments' => $comments, 'shares' => $shares,
                'engagement_rate' => $views > 0 ? round(($likes + $comments + $shares) / $views * 100, 2) : null,
                'by_platform' => collect(['instagram', 'facebook', 'tiktok'])->mapWithKeys(fn ($p) => [$p => (clone $pubs)->whereJsonContains('platforms', $p)->count()]),
                'chart' => $this->marketingSeries(6),
            ],
            'activity' => ActivityLog::with('user:id,name')->latest()->limit(20)->get(),
        ];
    }

    private function salesSeries(int $days): array
    {
        $from = now()->subDays($days - 1)->startOfDay();
        $rows = Sale::where('status', '!=', 'cancelled')->where('sale_date', '>=', $from)
            ->select(DB::raw('DATE(sale_date) as d'), DB::raw('SUM(total_amount - returned_amount) as total'), DB::raw('COUNT(*) as n'))
            ->groupBy('d')->pluck('total', 'd');
        $labels = $values = [];
        for ($i = 0; $i < $days; $i++) {
            $d = $from->copy()->addDays($i)->toDateString();
            $labels[] = $d;
            $values[] = (float) ($rows[$d] ?? 0);
        }

        return ['labels' => $labels, 'values' => $values];
    }

    private function marketingSeries(int $months): array
    {
        $labels = $pubs = $views = $likes = [];
        for ($i = $months - 1; $i >= 0; $i--) {
            $m = Carbon::now()->startOfMonth()->subMonthsNoOverflow($i);
            $q = Publication::where('status', 'published')->whereBetween('published_at', [$m, $m->copy()->endOfMonth()]);
            $labels[] = $m->format('Y-m');
            $pubs[] = (clone $q)->count();
            $views[] = (int) (clone $q)->sum('views_count');
            $likes[] = (int) (clone $q)->sum('likes_count');
        }

        return compact('labels', 'pubs', 'views', 'likes');
    }
}
