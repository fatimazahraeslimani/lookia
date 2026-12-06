<?php

namespace App\Services\Social;

use App\Models\Publication;
use App\Models\SocialAccount;

interface SocialPublisher
{
    /**
     * Publie via l'API officielle de la plateforme.
     *
     * @throws ManualPublicationRequired publication automatique impossible (alternative manuelle)
     * @throws ReconnectRequired jeton expiré / révoqué
     * @throws SocialApiException erreur renvoyée par la plateforme
     */
    public function publish(SocialAccount $account, Publication $pub, string $text): PublishResult;

    /** Suit une publication en cours de traitement (state = processing ou inbox). */
    public function status(SocialAccount $account, Publication $pub, array $state): PublishResult;

    /** Statistiques (likes, commentaires, partages) si l'API les fournit. */
    public function insights(SocialAccount $account, string $postId): array;
}
