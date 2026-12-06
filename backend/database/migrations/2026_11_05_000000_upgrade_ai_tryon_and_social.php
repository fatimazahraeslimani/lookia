<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Passage en production : essayage IA réel (catégorie de vêtement, format de sortie libre),
 * comptes sociaux OAuth (type d'authentification, portées, expirations, erreurs),
 * options et suivi de publication par plateforme, vitrine publique sur opt-in.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('generated_images', function (Blueprint $t) {
            $t->string('category', 20)->default('auto')->after('garment_path'); // auto | tops | bottoms | one-pieces
            $t->string('quality', 20)->default('balanced')->after('category');   // performance | balanced | quality
        });
        // Le format devient libre ("original" = sortie brute du modèle)
        Schema::table('generated_images', function (Blueprint $t) {
            $t->string('format', 20)->default('original')->change();
        });

        Schema::table('social_accounts', function (Blueprint $t) {
            $t->string('auth_type', 30)->default('manual')->after('platform'); // facebook_login | instagram_login | tiktok_login | manual
            $t->string('avatar_url', 1000)->nullable()->after('account_name');
            $t->text('scopes')->nullable()->after('refresh_token');
            $t->timestamp('refresh_expires_at')->nullable()->after('token_expires_at');
            $t->json('meta')->nullable()->after('status');
            $t->string('last_error', 500)->nullable()->after('meta');
            $t->timestamp('last_checked_at')->nullable()->after('last_error');
        });

        Schema::table('publications', function (Blueprint $t) {
            $t->json('platform_options')->nullable()->after('platforms'); // ex. {"tiktok":{"post_mode":"DIRECT_POST","privacy_level":"SELF_ONLY"}}
            $t->json('platform_status')->nullable()->after('external_ids'); // état détaillé par plateforme
        });

        Schema::table('users', function (Blueprint $t) {
            $t->boolean('showcase_opt_in')->default(false)->after('currency');
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('showcase_opt_in'));
        Schema::table('publications', fn (Blueprint $t) => $t->dropColumn(['platform_options', 'platform_status']));
        Schema::table('social_accounts', fn (Blueprint $t) => $t->dropColumn(['auth_type', 'avatar_url', 'scopes', 'refresh_expires_at', 'meta', 'last_error', 'last_checked_at']));
        Schema::table('generated_images', fn (Blueprint $t) => $t->dropColumn(['category', 'quality']));
    }
};
