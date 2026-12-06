<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Services\ActivityLogger;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CategoryController extends Controller
{
    public function index(Request $request)
    {
        return Category::withCount('products')
            ->when($request->q, fn ($q, $s) => $q->where('name', 'like', "%{$s}%"))
            ->orderBy('name')->get();
    }

    public function store(Request $request)
    {
        $c = Category::create($this->validated($request));
        ActivityLogger::log('category.create', $c);

        return response()->json($c, 201);
    }

    public function update(Request $request, Category $category)
    {
        $category->update($this->validated($request, $category->id));

        return $category;
    }

    public function destroy(Category $category)
    {
        ActivityLogger::log('category.delete', $category, ['name' => $category->name]);
        $category->delete();

        return response()->noContent();
    }

    private function validated(Request $r, ?int $ignore = null): array
    {
        return $r->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('categories')
                ->where('merchant_id', $r->user()->merchantId())->ignore($ignore)],
            'description' => 'nullable|string|max:2000',
        ]);
    }
}
