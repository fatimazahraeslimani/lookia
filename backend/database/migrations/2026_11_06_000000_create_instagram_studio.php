<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * AI Instagram Studio : identité de marque, projets (posts 4:5, stories 9:16, carrousels),
 * ressources générées (fonds IA, détourage, exports) et publications multi-images (carrousels).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('brand_kits', function (Blueprint $t) {
            $t->id();
            $t->foreignId('merchant_id')->unique()->constrained('users')->cascadeOnDelete();
            $t->string('brand_name', 120)->nullable();
            $t->string('handle', 60)->nullable();           // @compte Instagram
            $t->string('logo_path')->nullable();           // disque public, fichier d'origine (jamais retouché)
            $t->json('colors')->nullable();                // {primary, secondary, accent, text}
            $t->string('heading_font', 60)->nullable();
            $t->string('body_font', 60)->nullable();
            $t->string('font_path')->nullable();           // police de marque importée (woff2/ttf/otf)
            $t->string('tone', 60)->nullable();
            $t->string('language', 10)->default('fr');
            $t->timestamps();
        });

        Schema::create('studio_projects', function (Blueprint $t) {
            $t->id();
            $t->foreignId('merchant_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('title', 160);
            $t->string('format', 20)->default('post');      // post (4:5) | story (9:16) | carousel (4:5, n diapositives)
            $t->string('source_type', 20)->default('upload'); // upload | tryon | product
            $t->foreignId('product_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('generated_image_id')->nullable()->constrained('generated_images')->nullOnDelete();
            $t->string('source_path');                    // image produit (JPEG normalisé, disque public)
            $t->string('cutout_path')->nullable();        // détourage IA (PNG transparent)
            $t->json('brief')->nullable();                // infos optionnelles saisies (offre, prix, public, ton…)
            $t->json('content')->nullable();              // contenu marketing IA (accroches, légendes, hashtags, CTA, diapositives)
            $t->json('design')->nullable();               // état de l'éditeur (modèle, couleurs, polices, textes)
            $t->json('export_paths')->nullable();         // visuels finaux JPEG (1 par diapositive)
            $t->string('status', 20)->default('draft');   // draft | ready
            $t->timestamps();
            $t->index(['merchant_id', 'updated_at']);
        });

        Schema::create('studio_assets', function (Blueprint $t) {
            $t->id();
            $t->foreignId('merchant_id')->constrained('users')->cascadeOnDelete();
            $t->foreignId('studio_project_id')->constrained()->cascadeOnDelete();
            $t->string('kind', 20)->default('background'); // background
            $t->text('prompt')->nullable();
            $t->unsignedInteger('seed')->nullable();
            $t->unsignedSmallInteger('width')->nullable();
            $t->unsignedSmallInteger('height')->nullable();
            $t->string('provider', 30)->nullable();
            $t->string('status', 20)->default('pending');  // pending | processing | queued | completed | failed
            $t->string('path')->nullable();
            $t->string('message', 500)->nullable();
            $t->unsignedTinyInteger('attempts')->default(0);
            $t->timestamps();
        });

        Schema::table('publications', function (Blueprint $t) {
            $t->json('media_paths')->nullable()->after('image_path'); // carrousel : toutes les images (la 1re = image_path)
            $t->foreignId('studio_project_id')->nullable()->after('generated_image_id')->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('publications', function (Blueprint $t) {
            $t->dropConstrainedForeignId('studio_project_id');
            $t->dropColumn('media_paths');
        });
        Schema::dropIfExists('studio_assets');
        Schema::dropIfExists('studio_projects');
        Schema::dropIfExists('brand_kits');
    }
};
