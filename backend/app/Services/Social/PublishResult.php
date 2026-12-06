<?php

namespace App\Services\Social;

/**
 * Résultat d'une publication sur une plateforme.
 * state : published (en ligne, confirmé par l'API) | processing (en cours côté réseau, suivi par sync())
 *         | inbox (envoyée dans la boîte de réception TikTok, à finaliser par l'utilisateur).
 * kind  : type de référence à suivre (ig_container | fb_video | tt_publish).
 */
final class PublishResult
{
    public function __construct(public string $state, public ?string $id = null, public ?string $ref = null, public ?string $message = null,
        public ?string $url = null, public ?string $kind = null) {}

    public static function published(?string $id, ?string $url = null, ?string $message = null): self
    {
        return new self('published', $id, null, $message, $url);
    }

    public static function processing(string $ref, string $kind, string $message): self
    {
        return new self('processing', null, $ref, $message, null, $kind);
    }
}
