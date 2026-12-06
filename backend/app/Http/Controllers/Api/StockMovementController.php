<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\StockMovement;
use App\Services\ActivityLogger;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StockMovementController extends Controller
{
    public function index(Request $request)
    {
        return StockMovement::with(['product:id,name,sku', 'user:id,name'])
            ->when($request->type, fn ($q, $t) => $q->where('type', $t))
            ->when($request->product_id, fn ($q, $p) => $q->where('product_id', $p))
            ->when($request->from, fn ($q, $d) => $q->whereDate('created_at', '>=', $d))
            ->when($request->to, fn ($q, $d) => $q->whereDate('created_at', '<=', $d))
            ->latest()->paginate(min((int) $request->per_page ?: 25, 100));
    }

    public function store(Request $request, StockService $stock)
    {
        $data = $request->validate([
            'product_id' => ['required', Rule::exists('products', 'id')->where('merchant_id', $request->user()->merchantId())],
            'type' => 'required|in:in,out,return,adjustment',
            'quantity' => 'required|integer|min:'.($request->type === 'adjustment' ? 0 : 1),
            'reason' => 'nullable|string|max:255',
        ]);
        $product = Product::findOrFail($data['product_id']);
        $m = $stock->move($product, $data['type'], (int) $data['quantity'], $data['reason'] ?? null);
        ActivityLogger::log('stock.'.$data['type'], $m, ['product' => $product->sku, 'quantity' => $m->quantity]);

        return response()->json($m->load('product:id,name,sku,quantity'), 201);
    }

    public function alerts()
    {
        return [
            'low' => Product::lowStock()->orderBy('quantity')->get(['id', 'name', 'sku', 'quantity', 'min_threshold']),
            'out' => Product::outOfStock()->orderBy('name')->get(['id', 'name', 'sku', 'quantity', 'min_threshold']),
        ];
    }
}
