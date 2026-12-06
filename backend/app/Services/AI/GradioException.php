<?php

namespace App\Services\AI;

/** Erreur renvoyée par un Space Gradio (message d'origine conservé). */
class GradioException extends \RuntimeException
{
    public function isQuota(): bool
    {
        return (bool) preg_match('/quota/i', $this->getMessage());
    }

    /** Service saturé (file pleine, « Too many users », HTTP 429). */
    public function isBusy(): bool
    {
        return (bool) preg_match('/too many users|saturé|try again later|busy/i', $this->getMessage());
    }

    /** Délai indiqué par ZeroGPU, en secondes (null si absent). */
    public function retrySeconds(): ?int
    {
        return preg_match('/Try again in (\d+):(\d{2}):(\d{2})/i', $this->getMessage(), $m)
            ? (int) $m[1] * 3600 + (int) $m[2] * 60 + (int) $m[3] : null;
    }

    /** Délai indiqué par ZeroGPU (« Try again in 0:12:34 »), en texte lisible. */
    public function retryIn(): ?string
    {
        if (preg_match('/Try again in (\d+):(\d{2}):(\d{2})/i', $this->getMessage(), $m)) {
            $min = (int) $m[1] * 60 + (int) $m[2] + ((int) $m[3] > 0 ? 1 : 0);

            return $min <= 1 ? 'environ 1 minute' : "environ {$min} minutes";
        }

        return null;
    }

    /** Message utilisateur en français, avec le détail d'origine. */
    public function friendly(string $what = 'Le service IA gratuit'): string
    {
        if ($this->isQuota()) {
            $when = $this->retryIn();

            return "Quota GPU gratuit Hugging Face atteint pour {$what}".($when ? " (réessayez dans {$when})" : '')
                .'. Ajoutez un HF_TOKEN gratuit (huggingface.co/settings/tokens) dans backend/.env pour un quota plus élevé.';
        }

        return "{$what} a échoué : ".mb_substr($this->getMessage(), 0, 250);
    }
}
