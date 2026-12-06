<?php

namespace App\Services\AI;

/** Limite gratuite atteinte : la tâche doit être relancée après $retryAfter secondes. */
class RateLimited extends AiException
{
    public function __construct(string $message, public int $retryAfter = 45)
    {
        parent::__construct($message);
    }
}
