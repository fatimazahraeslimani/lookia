<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Product;
use App\Models\Purchase;
use App\Services\ActivityLogger;
use App\Services\ReferenceGenerator;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class PurchaseController extends Controller
{
    public function index(Request $request)
    {
        return Purchase::with(['supplier:id,name', 'author:id,name'])->withCount('details')
            ->when($request->status, fn ($q, $s) => $q->where('status', $s))
            ->when($request->supplier_id, fn ($q, $s) => $q->where('supplier_id', $s))
            ->when($request->q, fn ($q, $s) => $q->where('reference', 'like', "%{$s}%"))
            ->latest('purchase_date')->paginate(min((int) $request->per_page ?: 20, 100));
    }

    public function show(Purchase $purchase)
    {
        return $purchase->load(['supplier', 'author:id,name', 'details.product:id,name,sku']);
    }

    /** Enregistre un approvisionnement ; le stock augmente à la réception (validation). */
    public function store(Request $request, StockService $stock)
    {
        $mid = $request->user()->merchantId();
        $data = $request->validate([
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('merchant_id', $mid)],
            'purchase_date' => 'nullable|date',
            'receive_now' => 'boolean',
            'notes' => 'nullable|string|max:2000',
            'items' => 'required|array|min:1',
            'items.*.product_id' => ['required', 'distinct', Rule::exists('products', 'id')->where('merchant_id', $mid)],
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.unit_cost' => 'nullable|numeric|min:0',
        ]);

        $purchase = DB::transaction(function () use ($data, $request, $stock) {
            $p = ReferenceGenerator::create(Purchase::class, 'A', [
                'supplier_id' => $data['supplier_id'] ?? null, 'created_by' => $request->user()->id,
                'purchase_date' => $data['purchase_date'] ?? now(), 'status' => 'pending', 'notes' => $data['notes'] ?? null,
            ]);
            $total = 0;
            foreach ($data['items'] as $item) {
                $product = Product::findOrFail($item['product_id']);
                $cost = (float) ($item['unit_cost'] ?? $product->purchase_price);
                $line = round($cost * $item['quantity'], 2);
                $p->details()->create(['merchant_id' => $p->merchant_id, 'product_id' => $product->id,
                    'quantity' => $item['quantity'], 'unit_cost' => $cost, 'line_total' => $line]);
                $total += $line;
            }
            $p->update(['total_amount' => $total]);
            if (! empty($data['receive_now'])) {
                $this->doReceive($p, $stock);
            }

            return $p;
        });
        ActivityLogger::log('purchase.create', $purchase, ['total' => $purchase->total_amount]);

        return response()->json($this->show($purchase->fresh()), 201);
    }

    public function receive(Purchase $purchase, StockService $stock)
    {
        abort_unless($purchase->status === 'pending', 422, 'Seul un achat en attente peut être réceptionné.');
        DB::transaction(fn () => $this->doReceive($purchase, $stock));
        ActivityLogger::log('purchase.receive', $purchase);

        return $this->show($purchase->fresh());
    }

    public function cancel(Purchase $purchase)
    {
        abort_unless($purchase->status === 'pending', 422, 'Un achat réceptionné ne peut pas être annulé (faites une sortie de stock).');
        $purchase->update(['status' => 'cancelled']);

        return $purchase;
    }

    private function doReceive(Purchase $p, StockService $stock): void
    {
        foreach ($p->details as $d) {
            $product = Product::findOrFail($d->product_id);
            $stock->move($product, 'in', $d->quantity, "Achat {$p->reference}", ['purchase_id' => $p->id]);
            $product->update(['purchase_price' => $d->unit_cost]);
        }
        $p->update(['status' => 'received']);
        Notification::create(['merchant_id' => $p->merchant_id, 'type' => 'purchase', 'title' => "Achat {$p->reference} réceptionné",
            'message' => 'Le stock a été mis à jour.', 'link' => '/achats']);
    }
}
