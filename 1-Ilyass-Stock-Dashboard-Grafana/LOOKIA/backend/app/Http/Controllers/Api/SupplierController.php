<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Services\ActivityLogger;
use Illuminate\Http\Request;

class SupplierController extends Controller
{
    public function index(Request $request)
    {
        return Supplier::withCount('products')->withSum(['purchases' => fn ($q) => $q->where('status', 'received')], 'total_amount')
            ->when($request->q, fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('email', 'like', "%{$s}%")))
            ->orderBy('name')->get();
    }

    public function show(Supplier $supplier)
    {
        return $supplier->load(['purchases' => fn ($q) => $q->latest('purchase_date')->limit(50), 'products:id,supplier_id,name,sku,quantity']);
    }

    public function store(Request $request)
    {
        $s = Supplier::create($this->validated($request));
        ActivityLogger::log('supplier.create', $s);

        return response()->json($s, 201);
    }

    public function update(Request $request, Supplier $supplier)
    {
        $supplier->update($this->validated($request));

        return $supplier;
    }

    public function destroy(Supplier $supplier)
    {
        $supplier->delete();

        return response()->noContent();
    }

    private function validated(Request $r): array
    {
        return $r->validate([
            'name' => 'required|string|max:150', 'contact_name' => 'nullable|string|max:120',
            'phone' => 'nullable|string|max:30', 'email' => 'nullable|email|max:190',
            'address' => 'nullable|string|max:255', 'notes' => 'nullable|string|max:2000',
        ]);
    }
}
