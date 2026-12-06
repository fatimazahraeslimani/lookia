<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Sale;
use App\Services\ActivityLogger;
use App\Services\SaleService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SaleController extends Controller
{
    public function __construct(private SaleService $sales) {}

    public function index(Request $request)
    {
        return Sale::with(['customer:id,name,phone', 'author:id,name'])->withCount('details')
            ->when($request->status, fn ($q, $s) => $q->where('status', $s))
            ->when($request->boolean('due'), fn ($q) => $q->whereIn('status', ['pending', 'partial']))
            ->when($request->customer_id, fn ($q, $c) => $q->where('customer_id', $c))
            ->when($request->q, fn ($q, $s) => $q->where(fn ($w) => $w->where('reference', 'like', "%{$s}%")
                ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$s}%")->orWhere('phone', 'like', "%{$s}%"))))
            ->when($request->from, fn ($q, $d) => $q->whereDate('sale_date', '>=', $d))
            ->when($request->to, fn ($q, $d) => $q->whereDate('sale_date', '<=', $d))
            ->latest('sale_date')->latest('id')->paginate(min((int) $request->per_page ?: 20, 100));
    }

    public function show(Sale $sale)
    {
        return $sale->load(['customer', 'author:id,name', 'details.product:id,name,sku',
            'payments.author:id,name', 'returns.items.product:id,name,sku', 'returns.author:id,name']);
    }

    /** Vente en caisse : remise, paiements (mixtes, partiels ou à crédit), stock mis à jour. */
    public function store(Request $request)
    {
        $mid = $request->user()->merchantId();
        $data = $request->validate([
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->where('merchant_id', $mid)],
            'sale_date' => 'nullable|date',
            'status' => 'nullable|in:paid,pending',
            'notes' => 'nullable|string|max:2000',
            'items' => 'required|array|min:1',
            'items.*.product_id' => ['required', 'distinct', Rule::exists('products', 'id')->where('merchant_id', $mid)],
            'items.*.quantity' => 'required|integer|min:1',
            'items.*.unit_price' => 'nullable|numeric|min:0',
            'discount_type' => 'nullable|in:amount,percent',
            'discount_value' => 'nullable|numeric|min:0',
            'payments' => 'nullable|array|max:5',
            'payments.*.method' => ['required', Rule::in(SaleService::METHODS)],
            'payments.*.amount' => 'required|numeric|min:0',
            'cash_received' => 'nullable|numeric|min:0',
        ], ['payments.*.method.in' => 'Moyen de paiement inconnu.']);

        $sale = $this->sales->create($data, $request->user());
        ActivityLogger::log('sale.create', $sale, ['total' => $sale->total_amount, 'paid' => $sale->paid_amount]);
        Notification::create(['merchant_id' => $sale->merchant_id, 'type' => 'sale', 'title' => "Nouvelle vente {$sale->reference}",
            'message' => 'Montant : '.number_format($sale->total_amount, 2, ',', ' ')
                .($sale->balance_due > 0 ? ' · reste à payer : '.number_format($sale->balance_due, 2, ',', ' ') : ''),
            'link' => "/ventes/{$sale->id}"]);

        return response()->json($this->show($sale), 201);
    }

    /** Encaisser tout ou partie du reste à payer. */
    public function addPayment(Request $request, Sale $sale)
    {
        $data = $request->validate([
            'amount' => 'required|numeric|min:0.01',
            'method' => ['required', Rule::in(SaleService::METHODS)],
            'note' => 'nullable|string|max:255',
        ]);
        $sale = $this->sales->addPayment($sale, (float) $data['amount'], $data['method'], $data['note'] ?? null, $request->user());
        ActivityLogger::log('sale.payment', $sale, ['amount' => (float) $data['amount'], 'method' => $data['method']]);

        return $this->show($sale);
    }

    /** Retour (ou échange) d'articles : remise en stock et remboursement / avoir. */
    public function storeReturn(Request $request, Sale $sale)
    {
        $data = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.sale_detail_id' => 'required|integer',
            'items.*.quantity' => 'required|integer|min:0',
            'refund_method' => ['nullable', Rule::in(SaleService::REFUND_METHODS)],
            'reason' => 'nullable|string|max:255',
        ]);
        $return = $this->sales->createReturn($sale, $data['items'], $data['refund_method'] ?? null, $data['reason'] ?? null, $request->user());
        ActivityLogger::log('sale.return', $sale, ['reference' => $return->reference, 'amount' => $return->return_amount, 'refund' => $return->refund_amount]);

        return response()->json(['return' => $return, 'sale' => $this->show($sale->fresh())], 201);
    }

    /** Compatibilité : « Marquer payée » encaisse le reste à payer (espèces par défaut). */
    public function updateStatus(Request $request, Sale $sale)
    {
        $data = $request->validate(['status' => 'required|in:paid', 'method' => ['nullable', Rule::in(SaleService::METHODS)]]);
        abort_if($sale->status === 'cancelled', 422, 'Vente annulée.');
        if ($sale->balance_due > 0) {
            $sale = $this->sales->addPayment($sale, $sale->balance_due, $data['method'] ?? 'cash', null, $request->user());
        }

        return $this->show($sale);
    }

    /** Annulation : remise en stock et remboursement de ce qui a été encaissé. */
    public function cancel(Request $request, Sale $sale)
    {
        $data = $request->validate(['refund_method' => ['nullable', Rule::in(SaleService::REFUND_METHODS)]]);
        $sale = $this->sales->cancel($sale, $data['refund_method'] ?? null, $request->user());
        ActivityLogger::log('sale.cancel', $sale);

        return $this->show($sale);
    }
}
