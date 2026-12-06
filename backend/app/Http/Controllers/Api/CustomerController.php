<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Sale;
use Illuminate\Http\Request;

class CustomerController extends Controller
{
    /** Clientes avec total acheté (net des retours), reste à payer et avoir disponible. */
    public function index(Request $request)
    {
        $sum = fn (string $expr, array $statuses) => Sale::selectRaw("COALESCE(SUM({$expr}), 0)")
            ->whereColumn('sales.customer_id', 'customers.id')->whereIn('status', $statuses);

        return Customer::query()->select('customers.*')->withCount('sales')
            ->addSelect([
                'sales_sum_total_amount' => $sum('total_amount - returned_amount', ['paid', 'partial', 'pending', 'returned']),
                'balance_due' => $sum('total_amount - returned_amount - paid_amount', ['partial', 'pending']),
            ])
            ->withCasts(['sales_sum_total_amount' => 'float', 'balance_due' => 'float'])
            ->when($request->q, fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")
                ->orWhere('phone', 'like', "%{$s}%")->orWhere('email', 'like', "%{$s}%")))
            ->when($request->boolean('due'), fn ($q) => $q->whereHas('sales', fn ($s) => $s->whereIn('status', ['partial', 'pending'])))
            ->orderBy('name')->get();
    }

    public function show(Customer $customer)
    {
        $customer->load(['sales' => fn ($q) => $q->with(['details.product:id,name,sku', 'payments'])->latest('sale_date')->latest('id')]);
        $customer->setAttribute('balance_due', round($customer->sales->sum('balance_due'), 2));

        return $customer;
    }

    public function store(Request $request)
    {
        return response()->json(Customer::create($this->validated($request)), 201);
    }

    public function update(Request $request, Customer $customer)
    {
        $customer->update($this->validated($request));

        return $customer;
    }

    public function destroy(Customer $customer)
    {
        // Une dette ou un avoir ne doit pas disparaître avec la fiche.
        $due = (float) $customer->sales()->whereIn('status', ['partial', 'pending'])
            ->sum(\DB::raw('total_amount - returned_amount - paid_amount'));
        if ($due > 0.005 || (float) $customer->credit_balance > 0.005) {
            return response()->json(['message' => 'Cette cliente a encore un reste à payer ou un avoir. Soldez-les avant de supprimer sa fiche.'], 422);
        }

        $customer->delete();

        return response()->noContent();
    }

    private function validated(Request $r): array
    {
        return $r->validate([
            'name' => 'required|string|max:150', 'phone' => 'nullable|string|max:30',
            'email' => 'nullable|email|max:190', 'address' => 'nullable|string|max:255', 'notes' => 'nullable|string|max:2000',
        ]);
    }
}
