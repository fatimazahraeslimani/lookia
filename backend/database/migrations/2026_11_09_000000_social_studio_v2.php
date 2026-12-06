<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Studio réseaux sociaux v2 :
 * - publications : type de contenu (post | story | video), vidéo + couverture, étiquette IA, verrou de publication,
 *   statut libre (ajout de « partial »), hashtags sans limite de 500 caractères ;
 * - comptes sociaux : un seul enregistrement par (commerçant, réseau, identifiant).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('publications', function (Blueprint $t) {
            $t->string('content_type', 20)->default('post')->after('studio_project_id'); // post (photo / carrousel) | story | video
            $t->string('video_path')->nullable()->after('media_paths');
            $t->string('cover_path')->nullable()->after('video_path');
            $t->json('video_meta')->nullable()->after('cover_path');   // {duration, width, height, size, mime}
            $t->boolean('ai_generated')->default(false)->after('video_meta');
            $t->timestamp('locked_at')->nullable()->after('published_at');
        });
        Schema::table('publications', function (Blueprint $t) {
            $t->string('status', 20)->default('draft')->change(); // draft | scheduled | publishing | published | partial | failed | manual_required
            $t->text('hashtags')->nullable()->change();
            $t->index(['status', 'scheduled_at']);
        });
        // Les images d'essayage IA étaient déjà étiquetées « contenu IA » sur TikTok
        DB::table('publications')->whereNotNull('generated_image_id')->update(['ai_generated' => true]);

        // Doublons éventuels (connexions simultanées) : on garde la connexion la plus récente
        $groups = DB::table('social_accounts')->select('merchant_id', 'platform', 'external_id', DB::raw('MAX(id) as keep_id'))
            ->groupBy('merchant_id', 'platform', 'external_id')->havingRaw('COUNT(*) > 1')->get();
        foreach ($groups as $g) {
            DB::table('social_accounts')->where('merchant_id', $g->merchant_id)->where('platform', $g->platform)
                ->where('external_id', $g->external_id)->where('id', '<>', $g->keep_id)->delete();
        }
        Schema::table('social_accounts', function (Blueprint $t) {
            $t->unique(['merchant_id', 'platform', 'external_id']);
        });
    }

    public function down(): void
    {
        Schema::table('social_accounts', function (Blueprint $t) {
            $t->dropUnique(['merchant_id', 'platform', 'external_id']);
        });
        Schema::table('publications', function (Blueprint $t) {
            $t->dropIndex(['status', 'scheduled_at']);
            $t->dropColumn(['content_type', 'video_path', 'cover_path', 'video_meta', 'ai_generated', 'locked_at']);
        });
    }
};
