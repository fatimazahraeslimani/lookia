<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Essayage IA : la sortie brute du modèle est conservée une seule fois (original_path),
 * les formats réseaux sociaux en sont dérivés par post-traitement, sans nouvelle génération.
 * "stage" expose l'étape réelle du traitement (analysis, garment, finalizing).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('generated_images', function (Blueprint $t) {
            $t->string('original_path')->nullable()->after('result_path');
            $t->unsignedInteger('original_width')->nullable()->after('original_path');
            $t->unsignedInteger('original_height')->nullable()->after('original_width');
            $t->unsignedInteger('source_width')->nullable()->after('original_height');
            $t->unsignedInteger('source_height')->nullable()->after('source_width');
            $t->string('fill', 10)->default('blur')->after('format'); // blur | solid
            $t->string('stage', 20)->nullable()->after('status');      // analysis | garment | finalizing
        });
    }

    public function down(): void
    {
        Schema::table('generated_images', function (Blueprint $t) {
            $t->dropColumn(['original_path', 'original_width', 'original_height', 'source_width', 'source_height', 'fill', 'stage']);
        });
    }
};
