<?php

namespace App\Services\Social;

/**
 * Erreur passagère (réseau, limite de débit, panne 5xx de la plateforme) : on peut réessayer,
 * le compte n'est pas déconnecté et une publication en cours de traitement n'est pas abandonnée.
 */
class TransientApiException extends SocialApiException {}
