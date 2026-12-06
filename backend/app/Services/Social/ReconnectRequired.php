<?php

namespace App\Services\Social;

/** Jeton expiré, révoqué ou permissions retirées : l'utilisateur doit reconnecter le compte. */
class ReconnectRequired extends \RuntimeException {}
