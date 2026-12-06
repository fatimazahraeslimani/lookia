<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\PurchaseDetail;
use App\Models\SaleDetail;
use App\Services\ActivityLogger;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class ProductController extends Controller
{
    public function index(Request $request)
    {
        $q = Product::with(['category:id,name', 'supplier:id,name', 'mainImage'])
            ->when(! $request->boolean('archived'), fn ($q) => $q->active())
            ->when($request->boolean('archived'), fn ($q) => $q->where('is_archived', true))
            ->when($request->q, fn ($q, $s) => $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('sku', 'like', "%{$s}%")))
            // Lecteur de codes-barres à la caisse : correspondance exacte de la référence
            ->when($request->exact_sku, fn ($q, $s) => $q->where('sku', $s))
            ->when($request->category_id, fn ($q, $c) => $q->where('category_id', $c))
            ->when($request->supplier_id, fn ($q, $s) => $q->where('supplier_id', $s))
            ->when($request->stock === 'low', fn ($q) => $q->lowStock())
            ->when($request->stock === 'out', fn ($q) => $q->outOfStock());

        $sort = in_array($request->sort, ['name', 'sku', 'quantity', 'sale_price', 'created_at'], true) ? $request->sort : 'created_at';

        return $q->orderBy($sort, $request->dir === 'asc' ? 'asc' : ($sort === 'name' ? 'asc' : 'desc'))
            ->paginate(min((int) $request->per_page ?: 20, 100));
    }

    public function show(Product $product)
    {
        return $product->load(['category', 'supplier', 'images', 'variants', 'mainImage',
            'movements' => fn ($q) => $q->with('user:id,name')->limit(30)]);
    }

    public function store(Request $request, StockService $stock)
    {
        $data = $this->validated($request);
        $initial = (int) ($data['quantity'] ?? 0);

        $product = DB::transaction(function () use ($data, $request, $stock, $initial) {
            $product = Product::create(collect($data)->except(['variants', 'images', 'quantity'])->all() + ['quantity' => 0]);
            $this->syncVariants($product, $data['variants'] ?? []);
            $this->storeImages($product, $request);
            if ($initial > 0) {
                $stock->move($product, 'in', $initial, 'Stock initial');
            }

            return $product;
        });
        ActivityLogger::log('product.create', $product, ['sku' => $product->sku]);

        return response()->json($this->show($product->fresh()), 201);
    }

    public function update(Request $request, Product $product)
    {
        $data = $this->validated($request, $product->id);
        DB::transaction(function () use ($data, $request, $product) {
            // La quantité ne se modifie que via un mouvement de stock (traçabilité).
            $product->update(collect($data)->except(['variants', 'images', 'quantity'])->all());
            if (array_key_exists('variants', $data)) {
                $this->syncVariants($product, $data['variants'] ?? []);
            }
            $this->storeImages($product, $request);
        });
        ActivityLogger::log('product.update', $product);

        return $this->show($product->fresh());
    }

    public function archive(Product $product)
    {
        $product->update(['is_archived' => ! $product->is_archived]);
        ActivityLogger::log($product->is_archived ? 'product.archive' : 'product.restore', $product);

        return $product;
    }

    public function destroy(Product $product)
    {
        $used = SaleDetail::where('product_id', $product->id)->exists() || PurchaseDetail::where('product_id', $product->id)->exists();
        if ($used) {
            $product->update(['is_archived' => true]);

            return response()->json(['message' => 'Produit lié à des ventes ou achats : il a été archivé au lieu d\'être supprimé.', 'archived' => true]);
        }
        foreach ($product->images as $img) {
            Storage::disk('public')->delete($img->path);
        }
        ActivityLogger::log('product.delete', $product, ['sku' => $product->sku]);
        $product->delete();

        return response()->noContent();
    }

    public function destroyImage(Product $product, ProductImage $image)
    {
        abort_unless($image->product_id === $product->id, 404);
        Storage::disk('public')->delete($image->path);
        $image->delete();
        if (! $product->images()->where('is_main', true)->exists()) {
            $product->images()->first()?->update(['is_main' => true]);
        }

        return response()->noContent();
    }

    private function validated(Request $r, ?int $ignore = null): array
    {
        $mid = $r->user()->merchantId();

        return $r->validate([
            'sku' => ['required', 'string', 'max:60', Rule::unique('products')->where('merchant_id', $mid)->ignore($ignore)],
            'name' => 'required|string|max:190',
            'description' => 'nullable|string|max:5000',
            'category_id' => ['nullable', Rule::exists('categories', 'id')->where('merchant_id', $mid)],
            'supplier_id' => ['nullable', Rule::exists('suppliers', 'id')->where('merchant_id', $mid)],
            'purchase_price' => 'required|numeric|min:0',
            'sale_price' => 'required|numeric|min:0',
            'quantity' => 'nullable|integer|min:0',
            'min_threshold' => 'required|integer|min:0',
            'variants' => 'nullable|array',
            'variants.*.size' => 'nullable|string|max:30',
            'variants.*.color' => 'nullable|string|max:40',
            'variants.*.model' => 'nullable|string|max:80',
            'variants.*.sku' => 'nullable|string|max:60',
            'variants.*.quantity' => 'nullable|integer|min:0',
            'images' => 'nullable|array|max:8',
            'images.*' => 'image|mimes:jpg,jpeg,png,webp|max:5120',
        ]);
    }

    private function syncVariants(Product $product, array $variants): void
    {
        $product->variants()->delete();
        foreach ($variants as $v) {
            if (array_filter([$v['size'] ?? null, $v['color'] ?? null, $v['model'] ?? null])) {
                $product->variants()->create($v + ['merchant_id' => $product->merchant_id]);
            }
        }
    }

    private function storeImages(Product $product, Request $r): void
    {
        $hasMain = $product->images()->where('is_main', true)->exists();
        foreach ((array) $r->file('images', []) as $file) {
            $product->images()->create([
                'merchant_id' => $product->merchant_id,
                'path' => $file->store("products/{$product->merchant_id}", 'public'),
                'is_main' => ! $hasMain,
            ]);
            $hasMain = true;
        }
    }
}
