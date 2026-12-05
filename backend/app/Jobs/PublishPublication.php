<?php

namespace App\Jobs;

use App\Models\Publication;
use App\Services\Social\PublicationService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Envoi d'une publication vers les réseaux, en arrière-plan (file d'attente) : la page répond tout de suite,
 * l'envoi des vidéos peut prendre plusieurs minutes. La publication a été réservée avant (PublicationService::claim).
 */
class PublishPublication implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;          // jamais rejoué automatiquement : pas de double publication
    public int $timeout = 580;      // sous le --timeout=600 du worker (start-lookia)

    public function __construct(public int $publicationId) {}

    public function handle(PublicationService $service): void
    {
        $pub = Publication::withoutGlobalScopes()->find($this->publicationId);
        if ($pub && $pub->status === 'publishing') {
            $service->publish($pub);
        }
    }

    public function failed(?\Throwable $e): void
    {
        $pub = Publication::withoutGlobalScopes()->find($this->publicationId);
        if ($pub && $pub->status === 'publishing') {
            app(PublicationService::class)->interrupt($pub, 'l\'envoi a été interrompu, vous pouvez réessayer.');
        }
    }
}
