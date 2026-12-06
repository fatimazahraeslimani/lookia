<?php

namespace App\Jobs;

use App\Models\StudioAsset;
use App\Services\AI\AiException;
use App\Services\AI\ImageGenService;
use App\Services\AI\RateLimited;
use App\Services\ImageTools;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Génération d'un fond publicitaire par IA (file d'attente).
 * Limite gratuite atteinte (ex. Pollinations : 1 image / 45 s) : la tâche est remise en file
 * après le délai indiqué par le service, sans échec ni image de substitution.
 */
class GenerateStudioBackground implements ShouldQueue
{
    use Queueable;

    public const MAX_WAITS = 12;

    public int $tries = 14;
    public int $timeout = 300;

    public function __construct(public int $assetId) {}

    public function handle(ImageGenService $images): void
    {
        $asset = StudioAsset::withoutGlobalScopes()->find($this->assetId);
        if (! $asset || in_array($asset->status, ['completed', 'failed'], true)) {
            return;
        }
        $status = ImageGenService::status();
        if (! $status['configured']) {
            $asset->update(['status' => 'failed', 'message' => 'La création de fonds par IA n\'est pas activée sur votre LOOKIA.']);

            return;
        }
        $asset->update(['status' => 'processing', 'provider' => $status['driver'], 'attempts' => $asset->attempts + 1, 'message' => null]);

        try {
            $binary = $images->generate($asset->prompt, $asset->width, $asset->height, $asset->seed);
            $img = ImageTools::fromBinary($binary);
            $rel = "studio/{$asset->merchant_id}/bg/".Str::uuid().'.jpg';
            Storage::disk('public')->put($rel, ImageTools::jpeg($img, 92));
            $asset->update(['status' => 'completed', 'path' => $rel, 'width' => imagesx($img), 'height' => imagesy($img), 'message' => null]);
        } catch (RateLimited $e) {
            if ($asset->attempts >= self::MAX_WAITS) {
                $asset->update(['status' => 'failed', 'message' => 'Le service de création d\'images est saturé : réessayez plus tard.']);

                return;
            }
            $asset->update(['status' => 'queued', 'message' => $e->getMessage()]);
            $this->release($e->retryAfter + 2);
        } catch (AiException $e) {
            $asset->update(['status' => 'failed', 'message' => mb_substr($e->getMessage(), 0, 500)]);
        } catch (\Throwable $e) {
            Log::error('Studio background #'.$asset->id.' : '.$e->getMessage(), ['exception' => $e]);
            $asset->update(['status' => 'failed', 'message' => 'Erreur inattendue pendant la génération du fond. Réessayez.']);
        }
    }

    /** Tâche abandonnée (délai dépassé, worker arrêté) : le fond ne reste jamais « en cours » indéfiniment. */
    public function failed(?\Throwable $e): void
    {
        StudioAsset::withoutGlobalScopes()->whereKey($this->assetId)->whereNotIn('status', ['completed', 'failed'])
            ->update(['status' => 'failed', 'message' => 'Génération interrompue : relancez-la.']);
    }
}
