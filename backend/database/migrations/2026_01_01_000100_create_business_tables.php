<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tables métier LOOKIA. Règle d'isolation : chaque table porte merchant_id
 * (FK users.id) et le trait App\Models\Concerns\BelongsToMerchant filtre
 * automatiquement toutes les requêtes sur le commerçant connecté.
 */
return new class extends Migration
{
    private function merchant(Blueprint $t): void
    {
        $t->foreignId('merchant_id')->constrained('users')->cascadeOnDelete();
    }

    public function up(): void
    {
        Schema::create('categories', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->string('name', 120);
            $t->text('description')->nullable();
            $t->timestamps();
            $t->unique(['merchant_id', 'name']);
        });

        Schema::create('suppliers', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->string('name', 150);
            $t->string('contact_name', 120)->nullable();
            $t->string('phone', 30)->nullable();
            $t->string('email', 190)->nullable();
            $t->string('address')->nullable();
            $t->text('notes')->nullable();
            $t->timestamps();
        });

        Schema::create('products', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();
            $t->string('sku', 60);
            $t->string('name', 190);
            $t->text('description')->nullable();
            $t->decimal('purchase_price', 12, 2)->default(0);
            $t->decimal('sale_price', 12, 2)->default(0);
            $t->integer('quantity')->default(0);
            $t->integer('min_threshold')->default(5);
            $t->boolean('is_archived')->default(false);
            $t->timestamps();
            $t->unique(['merchant_id', 'sku']);
            $t->index(['merchant_id', 'is_archived']);
        });

        Schema::create('product_images', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('product_id')->constrained()->cascadeOnDelete();
            $t->string('path');
            $t->boolean('is_main')->default(false);
            $t->timestamps();
        });

        Schema::create('product_variants', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('product_id')->constrained()->cascadeOnDelete();
            $t->string('size', 30)->nullable();
            $t->string('color', 40)->nullable();
            $t->string('model', 80)->nullable();
            $t->string('sku', 60)->nullable();
            $t->integer('quantity')->default(0);
            $t->timestamps();
        });

        Schema::create('customers', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->string('name', 150);
            $t->string('phone', 30)->nullable();
            $t->string('email', 190)->nullable();
            $t->string('address')->nullable();
            $t->text('notes')->nullable();
            $t->timestamps();
            $t->index(['merchant_id', 'name']);
        });

        Schema::create('sales', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->string('reference', 30);
            $t->dateTime('sale_date');
            $t->decimal('total_amount', 12, 2)->default(0);
            $t->enum('status', ['paid', 'pending', 'cancelled'])->default('paid');
            $t->text('notes')->nullable();
            $t->timestamps();
            $t->unique(['merchant_id', 'reference']);
            $t->index(['merchant_id', 'sale_date']);
        });

        Schema::create('sale_details', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('sale_id')->constrained()->cascadeOnDelete();
            $t->foreignId('product_id')->constrained()->restrictOnDelete();
            $t->unsignedInteger('quantity');
            $t->decimal('unit_price', 12, 2);   // prix figé au moment de la vente
            $t->decimal('line_total', 12, 2);
        });

        Schema::create('purchases', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->string('reference', 30);
            $t->dateTime('purchase_date');
            $t->decimal('total_amount', 12, 2)->default(0);
            $t->enum('status', ['pending', 'received', 'cancelled'])->default('pending');
            $t->text('notes')->nullable();
            $t->timestamps();
            $t->unique(['merchant_id', 'reference']);
        });

        Schema::create('purchase_details', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('purchase_id')->constrained()->cascadeOnDelete();
            $t->foreignId('product_id')->constrained()->restrictOnDelete();
            $t->unsignedInteger('quantity');
            $t->decimal('unit_cost', 12, 2);
            $t->decimal('line_total', 12, 2);
        });

        Schema::create('stock_movements', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('product_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->enum('type', ['in', 'out', 'return', 'adjustment']);
            $t->integer('quantity');            // signé pour adjustment, > 0 sinon
            $t->integer('quantity_before');
            $t->integer('quantity_after');
            $t->string('reason')->nullable();
            $t->foreignId('sale_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('purchase_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
            $t->index(['merchant_id', 'created_at']);
        });

        Schema::create('personal_images', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->string('label', 120)->nullable();
            $t->string('path');                   // disque privé (jamais public)
            $t->string('mime_type', 40);
            $t->unsignedInteger('file_size');
            $t->boolean('consent_given')->default(false);
            $t->timestamp('consent_given_at')->nullable();
            $t->timestamps();
        });

        Schema::create('generated_images', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('product_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('personal_image_id')->nullable()->constrained()->nullOnDelete();
            $t->string('garment_path');           // image du produit utilisée
            $t->enum('style', ['portrait', 'full_body', 'lifestyle', 'fashion_editorial', 'studio'])->default('studio');
            $t->enum('background', ['studio', 'urban', 'nature', 'interior', 'custom'])->default('studio');
            $t->enum('format', ['square', 'portrait', 'vertical', 'landscape'])->default('square');
            $t->string('custom_background')->nullable();
            $t->string('provider', 60)->nullable();
            $t->string('provider_job_id', 190)->nullable();
            $t->boolean('is_demo')->default(false); // 1 = MODE DÉMO, aucun appel IA réel
            $t->enum('status', ['pending', 'processing', 'completed', 'failed'])->default('pending');
            $t->string('result_path')->nullable();
            $t->string('error_message', 500)->nullable();
            $t->timestamp('completed_at')->nullable();
            $t->timestamps();
            $t->index(['merchant_id', 'created_at']);
        });

        Schema::create('social_accounts', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->enum('platform', ['instagram', 'facebook', 'tiktok']);
            $t->string('account_name', 150)->nullable();
            $t->string('external_id', 120)->nullable();
            $t->text('access_token')->nullable();  // chiffré (cast encrypted)
            $t->text('refresh_token')->nullable(); // chiffré
            $t->timestamp('token_expires_at')->nullable();
            $t->enum('status', ['connected', 'expired', 'disconnected'])->default('connected');
            $t->timestamps();
        });

        Schema::create('publications', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('generated_image_id')->nullable()->constrained()->nullOnDelete();
            $t->string('image_path')->nullable();
            $t->text('caption')->nullable();
            $t->string('hashtags', 500)->nullable();
            $t->json('platforms');               // ["instagram","facebook",...]
            $t->dateTime('scheduled_at')->nullable();
            $t->dateTime('published_at')->nullable(); // UNIQUEMENT après publication réelle
            $t->enum('status', ['draft', 'scheduled', 'publishing', 'published', 'failed', 'manual_required'])->default('draft');
            $t->json('external_ids')->nullable();
            $t->string('error_message', 1000)->nullable();
            $t->unsignedInteger('views_count')->nullable();
            $t->unsignedInteger('likes_count')->nullable();
            $t->unsignedInteger('comments_count')->nullable();
            $t->unsignedInteger('shares_count')->nullable();
            $t->timestamps();
            $t->index(['merchant_id', 'scheduled_at']);
        });

        Schema::create('notifications', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->enum('type', ['low_stock', 'out_of_stock', 'sale', 'purchase', 'generation', 'publication', 'system'])->default('system');
            $t->string('title', 160);
            $t->string('message', 500)->nullable();
            $t->string('link')->nullable();
            $t->boolean('is_read')->default(false);
            $t->timestamps();
            $t->index(['merchant_id', 'is_read', 'created_at']);
        });

        Schema::create('activity_logs', function (Blueprint $t) {
            $t->id();
            $this->merchant($t);
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->string('action', 80);
            $t->string('entity_type', 60)->nullable();
            $t->unsignedBigInteger('entity_id')->nullable();
            $t->json('details')->nullable();
            $t->string('ip_address', 45)->nullable();
            $t->timestamps();
            $t->index(['merchant_id', 'created_at']);
        });

        Schema::create('settings', function (Blueprint $t) {
            $t->id();
            $t->string('key', 120)->unique();
            $t->text('value')->nullable();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['settings', 'activity_logs', 'notifications', 'publications', 'social_accounts', 'generated_images',
            'personal_images', 'stock_movements', 'purchase_details', 'purchases', 'sale_details', 'sales',
            'customers', 'product_variants', 'product_images', 'products', 'suppliers', 'categories'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
