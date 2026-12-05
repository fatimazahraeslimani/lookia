<?php

namespace App\Services\Social;

/** Publication automatique impossible (ex. image non publique) : le commerçant publie lui-même. */
class ManualPublicationRequired extends \RuntimeException {}
