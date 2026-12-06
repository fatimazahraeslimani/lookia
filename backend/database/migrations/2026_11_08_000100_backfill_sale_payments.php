<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Ventes enregistrées avant la caisse : leur encaissement n'existait que sous forme de statut.
 * On crée le paiement correspondant (moyen inconnu à l'époque : espèces par défaut) pour que les
 * retours, annulations et soldes clients se calculent sur les mêmes bases que les nouvelles ventes.
 */
return new class extends Migration
{
    public function up(): void
    {
        $sales = DB::table('sales')->where('paid_amount', '>', 0)
            ->whereNotExists(fn ($q) => $q->select(DB::raw(1))->from('sale_payments')->whereColumn('sale_payments.sale_id', 'sales.id'))
            ->get(['id', 'merchant_id', 'customer_id', 'created_by', 'paid_amount', 'sale_date']);
        foreach ($sales as $s) {
            DB::table('sale_payments')->insert(['merchant_id' => $s->merchant_id, 'sale_id' => $s->id, 'customer_id' => $s->customer_id,
                'amount' => $s->paid_amount, 'method' => 'cash', 'note' => 'Encaissement enregistré avant la caisse',
                'paid_at' => $s->sale_date, 'created_by' => $s->created_by, 'created_at' => now(), 'updated_at' => now()]);
            DB::table('sales')->where('id', $s->id)->whereNull('payment_method')->update(['payment_method' => 'cash']);
        }
    }

    public function down(): void
    {
        DB::table('sale_payments')->where('note', 'Encaissement enregistré avant la caisse')->delete();
    }
};
