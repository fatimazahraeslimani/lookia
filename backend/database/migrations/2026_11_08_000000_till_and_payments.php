<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Caisse et paiements : remise, moyens de paiement (mixtes), paiement partiel / à crédit,
 * avoir client, retours et échanges liés à une vente, coût figé par ligne (marge future).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales', function (Blueprint $t) {
            $t->decimal('subtotal', 12, 2)->default(0)->after('sale_date');
            $t->string('discount_type', 10)->nullable()->after('subtotal');      // amount | percent
            $t->decimal('discount_value', 12, 2)->default(0)->after('discount_type');
            $t->decimal('discount_amount', 12, 2)->default(0)->after('discount_value');
            $t->decimal('paid_amount', 12, 2)->default(0)->after('total_amount');
            $t->decimal('returned_amount', 12, 2)->default(0)->after('paid_amount');
            $t->string('payment_method', 20)->nullable()->after('returned_amount'); // cash | card | transfer | cheque | credit | mixed
            $t->decimal('cash_received', 12, 2)->nullable()->after('payment_method');
            $t->decimal('change_given', 12, 2)->nullable()->after('cash_received');
        });
        // Statut libre : paid | partial | pending | cancelled
        Schema::table('sales', function (Blueprint $t) {
            $t->string('status', 20)->default('paid')->change();
        });

        Schema::table('sale_details', function (Blueprint $t) {
            $t->unsignedInteger('returned_quantity')->default(0)->after('quantity');
            $t->decimal('unit_cost', 12, 2)->nullable()->after('unit_price');
        });

        Schema::table('customers', function (Blueprint $t) {
            $t->decimal('credit_balance', 12, 2)->default(0)->after('notes'); // avoir disponible
        });

        Schema::create('sale_payments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('merchant_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('sale_id')->constrained()->cascadeOnDelete();
            $t->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $t->decimal('amount', 12, 2);              // négatif = remboursement
            $t->string('method', 20);                  // cash | card | transfer | cheque | credit
            $t->string('note', 255)->nullable();
            $t->dateTime('paid_at');
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
            $t->index(['merchant_id', 'paid_at']);
        });

        Schema::create('sale_returns', function (Blueprint $t) {
            $t->id();
            $t->foreignId('merchant_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('sale_id')->constrained()->cascadeOnDelete();
            $t->string('reference', 30);
            $t->decimal('return_amount', 12, 2);       // valeur des articles rendus (remise incluse)
            $t->decimal('refund_amount', 12, 2)->default(0);
            $t->string('refund_method', 20)->nullable();
            $t->string('reason', 255)->nullable();
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
            $t->unique(['merchant_id', 'reference']);
        });

        Schema::create('sale_return_items', function (Blueprint $t) {
            $t->id();
            $t->foreignId('sale_return_id')->constrained()->cascadeOnDelete();
            $t->foreignId('sale_detail_id')->constrained()->cascadeOnDelete();
            $t->foreignId('product_id')->constrained()->restrictOnDelete();
            $t->unsignedInteger('quantity');
            $t->decimal('unit_price', 12, 2);
            $t->decimal('line_total', 12, 2);
        });

        // Ventes existantes : sous-total = total ; une vente payée a été encaissée en totalité
        DB::table('sales')->update(['subtotal' => DB::raw('total_amount')]);
        DB::table('sales')->where('status', 'paid')->update(['paid_amount' => DB::raw('total_amount')]);
    }

    public function down(): void
    {
        Schema::dropIfExists('sale_return_items');
        Schema::dropIfExists('sale_returns');
        Schema::dropIfExists('sale_payments');
        Schema::table('customers', fn (Blueprint $t) => $t->dropColumn('credit_balance'));
        Schema::table('sale_details', fn (Blueprint $t) => $t->dropColumn(['returned_quantity', 'unit_cost']));
        Schema::table('sales', fn (Blueprint $t) => $t->dropColumn(['subtotal', 'discount_type', 'discount_value', 'discount_amount',
            'paid_amount', 'returned_amount', 'payment_method', 'cash_received', 'change_given']));
    }
};
