<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\Product;
use App\Models\StockMovement;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Point unique de modification du stock : chaque variation de quantité passe
 * par un mouvement tracé (date, type, quantité, utilisateur responsable).
 */
class StockService
{
    /**
     * @param  string  $type  in | out | return | adjustment
     * @param  int  $quantity  > 0 pour in/out/return ; pour adjustment = nouvelle quantité absolue (inventaire)
     */
    public function move(Product $product, string $type, int $quantity, ?string $reason = null, array $links = []): StockMovement
    {
        return DB::transaction(function () use ($product, $type, $quantity, $reason, $links) {
            $locked = Product::whereKey($product->id)->lockForUpdate()->firstOrFail();
            $before = $locked->quantity;

            $after = match ($type) {
                'in', 'return' => $before + $quantity,
                'out' => $before - $quantity,
                'adjustment' => $quantity,
            };
            $delta = $type === 'adjustment' ? $after - $before : $quantity;

            if ($type !== 'adjustment' && $quantity <= 0) {
                throw ValidationException::withMessages(['quantity' => 'La quantité doit être supérieure à 0.']);
            }
            if ($after < 0) {
                throw ValidationException::withMessages([
                    'quantity' => "Stock insuffisant pour « {$locked->name} » (disponible : {$before}).",
                ]);
            }

            $locked->update(['quantity' => $after]);

            $movement = StockMovement::create([
                'merchant_id' => $locked->merchant_id,
                'product_id' => $locked->id,
                'user_id' => Auth::id(),
                'type' => $type,
                'quantity' => $delta,
                'quantity_before' => $before,
                'quantity_after' => $after,
                'reason' => $reason,
                'sale_id' => $links['sale_id'] ?? null,
                'purchase_id' => $links['purchase_id'] ?? null,
            ]);

            $this->checkAlert($locked, $before);
            $product->setRawAttributes($locked->getAttributes(), true);

            return $movement;
        });
    }

    /** Crée une notification lorsqu'un produit franchit le seuil minimal ou tombe à zéro. */
    private function checkAlert(Product $p, int $before): void
    {
        if ($p->quantity <= 0 && $before > 0) {
            Notification::create(['merchant_id' => $p->merchant_id, 'type' => 'out_of_stock',
                'title' => "Rupture de stock : {$p->name}", 'message' => "Le produit {$p->sku} n'est plus disponible.",
                'link' => "/produits/{$p->id}"]);
        } elseif ($p->quantity > 0 && $p->quantity <= $p->min_threshold && $before > $p->min_threshold) {
            Notification::create(['merchant_id' => $p->merchant_id, 'type' => 'low_stock',
                'title' => "Stock faible : {$p->name}", 'message' => "Il reste {$p->quantity} unité(s) (seuil : {$p->min_threshold}).",
                'link' => "/produits/{$p->id}"]);
        }
    }
}
