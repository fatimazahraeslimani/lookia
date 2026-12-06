<?php

use App\Http\Controllers\Api\SocialUploadController;
use App\Jobs\PublishPublication;
use App\Models\Publication;
use App\Services\Social\PublicationService;
use App\Services\Social\TokenManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

/**
 * Publie les publications programmées arrivées à échéance (php artisan schedule:work).
 * Chaque publication est réservée de façon atomique puis envoyée par la file d'attente (queue:work) :
 * un clic « Publier maintenant » simultané ne peut pas provoquer de doublon.
 */
Artisan::command('lookia:publish-scheduled', function () {
    $due = Publication::withoutGlobalScopes()->where('status', 'scheduled')->where('scheduled_at', '<=', now())->pluck('id');
    $n = 0;
    foreach ($due as $id) {
        try {
            if (PublicationService::claim($id, ['scheduled'])) {
                PublishPublication::dispatch($id);
                $n++;
            }
        } catch (\Throwable $e) {
            report($e);
        }
    }
    $this->info("{$n} publication(s) envoyée(s).");
})->purpose('Publier les contenus programmés');

/** Suit les publications en cours côté réseaux (vidéos, conteneurs Instagram, TikTok : traitement, boîte de réception). */
Artisan::command('lookia:sync-publications', function (PublicationService $service) {
    $pending = Publication::withoutGlobalScopes()->whereIn('status', ['publishing', 'manual_required', 'partial', 'failed'])
        ->where('updated_at', '>=', now()->subDays(3))->get()
        ->filter(fn ($p) => collect($p->platform_status ?? [])->contains(fn ($s) => in_array($s['state'] ?? '', PublicationService::PENDING, true)));
    foreach ($pending as $pub) {
        try {
            $service->sync($pub);
        } catch (\Throwable $e) {
            report($e);
        }
    }
    $this->info($pending->count().' publication(s) suivie(s).');
})->purpose('Synchroniser l\'état des publications en cours');

/**
 * Publications restées « en cours » (worker arrêté, envoi interrompu) : après 20 minutes sans réseau en traitement,
 * elles repassent « à traiter » ; les réseaux déjà en ligne sont conservés (aucun doublon au nouvel essai).
 */
Artisan::command('lookia:recover-publications', function (PublicationService $service) {
    $stuck = Publication::withoutGlobalScopes()->where('status', 'publishing')
        ->where(fn ($q) => $q->where('locked_at', '<', now()->subMinutes(20))->orWhere(fn ($w) => $w->whereNull('locked_at')->where('updated_at', '<', now()->subMinutes(20))))
        ->get()->reject(fn ($p) => collect($p->platform_status ?? [])->contains(fn ($s) => ($s['state'] ?? '') === 'processing'
            && \Illuminate\Support\Carbon::parse($s['at'] ?? now())->gt(now()->subDay())));
    foreach ($stuck as $pub) {
        $states = collect($pub->platform_status ?? [])->map(fn ($s, $platform) => ($s['state'] ?? '') === 'processing'
            ? ['state' => 'failed', 'message' => (PublicationService::NAMES[$platform] ?? 'Réseau').' : traitement trop long, vous pouvez réessayer.', 'at' => now()->toIso8601String()] + $s
            : $s)->all();
        $pub->platform_status = $states;
        $service->interrupt($pub);
    }
    $this->info($stuck->count().' publication(s) reprise(s).');
})->purpose('Débloquer les publications interrompues');

/** Statistiques des publications des 30 derniers jours. */
Artisan::command('lookia:refresh-publication-stats', function (PublicationService $service) {
    $pubs = Publication::withoutGlobalScopes()->whereIn('status', ['published', 'partial'])->where('published_at', '>=', now()->subDays(30))->get();
    foreach ($pubs as $pub) {
        $service->refreshInsights($pub);
    }
    $this->info($pubs->count().' publication(s) actualisée(s).');
})->purpose('Actualiser les statistiques des publications récentes');

/** Rafraîchit les jetons TikTok / Instagram avant expiration. */
Artisan::command('lookia:refresh-social-tokens', function (TokenManager $tokens) {
    $this->info($tokens->refreshDue().' compte(s) vérifié(s).');
})->purpose('Rafraîchir les jetons des réseaux sociaux');

/** Supprime les envois de fichiers inachevés de plus de 24 h. */
Artisan::command('lookia:purge-uploads', function () {
    $this->info(SocialUploadController::purge().' fichier(s) supprimé(s).');
})->purpose('Nettoyer les envois inachevés');

Schedule::command('lookia:publish-scheduled')->everyMinute()->withoutOverlapping(10)->runInBackground();
Schedule::command('lookia:sync-publications')->everyMinute()->withoutOverlapping(10)->runInBackground();
Schedule::command('lookia:recover-publications')->everyFiveMinutes()->withoutOverlapping(10);
Schedule::command('lookia:refresh-social-tokens')->hourly()->withoutOverlapping(30);
Schedule::command('lookia:refresh-publication-stats')->dailyAt('04:00')->withoutOverlapping(60);
Schedule::command('lookia:purge-uploads')->dailyAt('03:30');
// Supprime les jetons de connexion expirés (SANCTUM_EXPIRATION) de la base
Schedule::command('sanctum:prune-expired --hours=24')->daily();
