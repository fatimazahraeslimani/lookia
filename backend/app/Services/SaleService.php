<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleDetail;
use App\Models\SalePayment;
use App\Models\SaleReturn;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Caisse : vente avec remise, paiements (mixtes, partiels ou à crédit), encaissements ultérieurs,
 * retours / échanges et annulation. Les montants sont toujours recalculés côté serveur.
 *
 * Conventions :
 *  - total_amount = sous-total − remise (montant net à payer à la création) ;
 *  - reste à payer = total_amount − returned_amount − paid_amount ;
 *  - paid_amount = somme des paiements (un remboursement est un paiement négatif) ;
 *  - l'avoir client (customers.credit_balance) diminue quand on paie « avec l'avoir »
 *    et augmente quand un retour ou une annulation est remboursé « en avoir ».
 */
class SaleService
{
    public const METHODS = ['cash', 'card', 'transfer', 'cheque', 'credit'];
    public const REFUND_METHODS = ['cash', 'card', 'transfer', 'credit'];

    public function __construct(private StockService $stock) {}

    /** @param array{customer_id?:?int, sale_date?:?string, notes?:?string, items:array, discount_type?:?string, discount_value?:?float, payments?:?array, cash_received?:?float, status?:?string} $data */
    public function create(array $data, User $user): Sale
    {
        return DB::transaction(function () use ($data, $user) {
            $customer = ! empty($data['customer_id']) ? Customer::lockForUpdate()->findOrFail($data['customer_id']) : null;

            $sale = ReferenceGenerator::create(Sale::class, 'V', [
                'customer_id' => $customer?->id, 'created_by' => $user->id, 'status' => 'pending',
                'sale_date' => $data['sale_date'] ?? now(), 'notes' => $data['notes'] ?? null,
            ]);

            $subtotal = 0.0;
            foreach ($data['items'] as $item) {
                $product = Product::findOrFail($item['product_id']);
                if ($product->is_archived) {
                    throw ValidationException::withMessages(['items' => "Le produit « {$product->name} » est archivé."]);
                }
                $price = round((float) ($item['unit_price'] ?? $product->sale_price), 2);
                $line = round($price * $item['quantity'], 2);
                $sale->details()->create(['merchant_id' => $sale->merchant_id, 'product_id' => $product->id,
                    'quantity' => $item['quantity'], 'unit_price' => $price, 'unit_cost' => $product->purchase_price, 'line_total' => $line]);
                $this->stock->move($product, 'out', (int) $item['quantity'], "Vente {$sale->reference}", ['sale_id' => $sale->id]);
                $subtotal += $line;
            }
            $subtotal = round($subtotal, 2);

            // Remise globale (montant ou pourcentage), jamais supérieure au sous-total
            $type = $data['discount_type'] ?? null;
            $value = round((float) ($data['discount_value'] ?? 0), 2);
            $discount = match ($type) {
                'percent' => round($subtotal * min($value, 100) / 100, 2),
                'amount' => min($value, $subtotal),
                default => 0.0,
            };
            $total = round($subtotal - $discount, 2);
            $sale->update(['subtotal' => $subtotal, 'discount_type' => $discount > 0 ? $type : null,
                'discount_value' => $discount > 0 ? $value : 0, 'discount_amount' => $discount, 'total_amount' => $total]);

            // Paiements : liste explicite, ou comportement historique (« payée » = encaissée en espèces)
            $payments = $data['payments'] ?? null;
            if ($payments === null) {
                $payments = ($data['status'] ?? 'paid') === 'pending' ? [] : [['method' => 'cash', 'amount' => $total]];
            }
            $payments = array_values(array_filter($payments, fn ($p) => round((float) $p['amount'], 2) > 0));
            $sum = round(array_sum(array_map(fn ($p) => (float) $p['amount'], $payments)), 2);
            if ($sum > $total + 0.005) {
                throw ValidationException::withMessages(['payments' => 'Le montant encaissé dépasse le total de la vente. Pour les espèces, indiquez le montant reçu : la monnaie sera calculée.']);
            }
            foreach ($payments as $p) {
                $this->record($sale, $customer, (float) $p['amount'], $p['method'], null, $user);
            }

            // Espèces : montant remis par la cliente et monnaie rendue (pour le reçu)
            $cash = round(array_sum(array_map(fn ($p) => $p['method'] === 'cash' ? (float) $p['amount'] : 0, $payments)), 2);
            if (isset($data['cash_received']) && $cash > 0) {
                $received = round((float) $data['cash_received'], 2);
                if ($received + 0.005 < $cash) {
                    throw ValidationException::withMessages(['cash_received' => 'Le montant reçu est inférieur au montant payé en espèces.']);
                }
                $sale->update(['cash_received' => $received, 'change_given' => round($received - $cash, 2)]);
            }
            $methods = array_values(array_unique(array_column($payments, 'method')));
            $sale->update(['payment_method' => count($methods) > 1 ? 'mixed' : ($methods[0] ?? null)]);

            return $this->refresh($sale);
        });
    }

    /** Encaissement ultérieur (vente partiellement payée ou à crédit). */
    public function addPayment(Sale $sale, float $amount, string $method, ?string $note, User $user): Sale
    {
        return DB::transaction(function () use ($sale, $amount, $method, $note, $user) {
            $sale = Sale::lockForUpdate()->findOrFail($sale->id);
            if ($sale->status === 'cancelled') {
                throw ValidationException::withMessages(['amount' => 'Cette vente est annulée.']);
            }
            $amount = round($amount, 2);
            if ($amount > $sale->balance_due + 0.005) {
                throw ValidationException::withMessages(['amount' => 'Le montant dépasse le reste à payer ('.number_format($sale->balance_due, 2, ',', ' ').').']);
            }
            $customer = $sale->customer_id ? Customer::lockForUpdate()->find($sale->customer_id) : null;
            $this->record($sale, $customer, $amount, $method, $note, $user);
            if ($sale->payment_method && $sale->payment_method !== $method) {
                $sale->update(['payment_method' => 'mixed']);
            } elseif (! $sale->payment_method) {
                $sale->update(['payment_method' => $method]);
            }

            return $this->refresh($sale);
        });
    }

    /**
     * Retour d'articles : remise en stock, valeur rendue (remise incluse au prorata) et remboursement
     * limité à ce qui a été payé en trop. Le remboursement peut être versé en avoir client (échange).
     *
     * @param array<int, array{sale_detail_id:int, quantity:int}> $items
     */
    public function createReturn(Sale $sale, array $items, ?string $refundMethod, ?string $reason, User $user): SaleReturn
    {
        return DB::transaction(function () use ($sale, $items, $refundMethod, $reason, $user) {
            $sale = Sale::lockForUpdate()->with('details')->findOrFail($sale->id);
            if ($sale->status === 'cancelled') {
                throw ValidationException::withMessages(['items' => 'Cette vente est annulée.']);
            }
            $ratio = $sale->subtotal > 0 ? ($sale->total_amount / $sale->subtotal) : 1.0; // part de la remise
            $lines = [];
            $value = 0.0;
            foreach ($items as $i => $row) {
                $qty = (int) $row['quantity'];
                if ($qty <= 0) {
                    continue;
                }
                /** @var SaleDetail|null $detail */
                $detail = $sale->details->firstWhere('id', (int) $row['sale_detail_id']);
                if (! $detail) {
                    throw ValidationException::withMessages(["items.$i.sale_detail_id" => 'Article introuvable dans cette vente.']);
                }
                $left = $detail->quantity - $detail->returned_quantity;
                if ($qty > $left) {
                    throw ValidationException::withMessages(["items.$i.quantity" => "Quantité à rendre trop élevée ({$left} au maximum)."]);
                }
                $unit = round($detail->unit_price * $ratio, 2);
                $lineTotal = round($detail->unit_price * $qty * $ratio, 2);
                $lines[] = [$detail, $qty, $unit, $lineTotal];
                $value += $lineTotal;
            }
            if (! $lines) {
                throw ValidationException::withMessages(['items' => 'Indiquez au moins un article à rendre.']);
            }
            $value = round($value, 2);
            $returned = round($sale->returned_amount + $value, 2);
            $overpaid = round($sale->paid_amount - ($sale->total_amount - $returned), 2);
            $refund = round(max(0, min($value, $overpaid)), 2);

            $customer = $sale->customer_id ? Customer::lockForUpdate()->find($sale->customer_id) : null;
            if ($refund > 0) {
                $refundMethod = $refundMethod ?: 'cash';
                if ($refundMethod === 'credit' && ! $customer) {
                    throw ValidationException::withMessages(['refund_method' => 'L\'avoir nécessite une cliente enregistrée sur la vente.']);
                }
            }

            $return = ReferenceGenerator::create(SaleReturn::class, 'R', [
                'sale_id' => $sale->id, 'return_amount' => $value, 'refund_amount' => $refund,
                'refund_method' => $refund > 0 ? $refundMethod : null, 'reason' => $reason, 'created_by' => $user->id,
            ]);
            foreach ($lines as [$detail, $qty, $unit, $lineTotal]) {
                $return->items()->create(['sale_detail_id' => $detail->id, 'product_id' => $detail->product_id,
                    'quantity' => $qty, 'unit_price' => $unit, 'line_total' => $lineTotal]);
                $detail->increment('returned_quantity', $qty);
                $this->stock->move(Product::findOrFail($detail->product_id), 'return', $qty, "Retour {$return->reference} ({$sale->reference})", ['sale_id' => $sale->id]);
            }
            $sale->update(['returned_amount' => $returned]);
            if ($refund > 0) {
                $this->record($sale, $customer, -$refund, $refundMethod, "Remboursement {$return->reference}", $user);
            }
            $this->refresh($sale);

            return $return->load('items.product:id,name,sku');
        });
    }

    /** Annulation : remise en stock de ce qui n'a pas été rendu et remboursement de ce qui a été payé. */
    public function cancel(Sale $sale, ?string $refundMethod, User $user): Sale
    {
        return DB::transaction(function () use ($sale, $refundMethod, $user) {
            $sale = Sale::lockForUpdate()->with(['details', 'payments'])->findOrFail($sale->id);
            if ($sale->status === 'cancelled') {
                throw ValidationException::withMessages(['status' => 'Vente déjà annulée.']);
            }
            foreach ($sale->details as $d) {
                $left = $d->quantity - $d->returned_quantity;
                if ($left > 0) {
                    $this->stock->move(Product::findOrFail($d->product_id), 'return', $left, "Annulation {$sale->reference}", ['sale_id' => $sale->id]);
                }
            }
            $customer = $sale->customer_id ? Customer::lockForUpdate()->find($sale->customer_id) : null;
            // Ce qui a été payé avec l'avoir retourne sur l'avoir ; le reste est remboursé selon le moyen choisi
            $byCredit = round($sale->payments->where('method', 'credit')->sum('amount'), 2);
            if ($byCredit > 0 && $customer) {
                $this->record($sale, $customer, -$byCredit, 'credit', 'Annulation : avoir restitué', $user);
            }
            $other = round($sale->paid_amount - max(0, $byCredit), 2);
            if ($other > 0) {
                $method = $refundMethod ?: 'cash';
                if ($method === 'credit' && ! $customer) {
                    $method = 'cash';
                }
                $this->record($sale, $customer, -$other, $method, 'Remboursement (annulation)', $user);
            }
            $sale->update(['status' => 'cancelled', 'paid_amount' => round($sale->payments()->sum('amount'), 2)]);

            return $sale->fresh();
        });
    }

    /** Enregistre un mouvement d'argent et met l'avoir client à jour quand il est concerné. */
    private function record(Sale $sale, ?Customer $customer, float $amount, string $method, ?string $note, User $user): SalePayment
    {
        if (! in_array($method, self::METHODS, true)) {
            throw ValidationException::withMessages(['method' => 'Moyen de paiement inconnu.']);
        }
        if ($method === 'credit') {
            if (! $customer) {
                throw ValidationException::withMessages(['payments' => 'Le paiement par avoir nécessite une cliente enregistrée.']);
            }
            if ($amount > 0 && $amount > $customer->credit_balance + 0.005) {
                throw ValidationException::withMessages(['payments' => 'Avoir insuffisant : '.number_format($customer->credit_balance, 2, ',', ' ').' disponible.']);
            }
            // credit_balance n'est volontairement pas « fillable » : seul ce service le modifie
            $customer->credit_balance = round($customer->credit_balance - $amount, 2);
            $customer->save();
        }

        return SalePayment::create(['merchant_id' => $sale->merchant_id, 'sale_id' => $sale->id, 'customer_id' => $customer?->id,
            'amount' => round($amount, 2), 'method' => $method, 'note' => $note, 'paid_at' => now(), 'created_by' => $user->id]);
    }

    /** Montant encaissé et statut toujours déduits des paiements enregistrés. */
    private function refresh(Sale $sale): Sale
    {
        $paid = round((float) SalePayment::where('sale_id', $sale->id)->sum('amount'), 2);
        $net = round($sale->total_amount - $sale->returned_amount, 2);
        $status = match (true) {
            $sale->returned_amount > 0 && $net <= 0.005 => 'returned',
            $net - $paid <= 0.005 => 'paid',
            $paid > 0.005 => 'partial',
            default => 'pending',
        };
        $sale->update(['paid_amount' => $paid, 'status' => $status]);

        return $sale->fresh();
    }
}
