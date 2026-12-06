<?php

namespace App\Jobs;

use App\Models\GeneratedImage;
use App\Models\Notification;
use App\Models\PersonalImage;
use App\Services\ImageTools;
use App\Services\TryOn\TryOnException;
use App\Services\TryOn\TryOnFormatter;
use App\Services\TryOn\TryOnManager;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** Génération asynchrone d'un essayage virtuel par un fournisseur IA réel. */
class GenerateTryOnImage implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;
    public int $timeout = 600;

    public function __construct(public int $generatedImageId) {}

    public function handle(): void
    {
        $job = GeneratedImage::withoutGlobalScopes()->with('product')->find($this->generatedImageId);
        if (! $job || $job->status === 'completed') {
            return;
        }
        $provider = TryOnManager::provider();
        if (! $provider) {
            $this->markFailed($job, 'Service d\'essayage IA non configuré sur le serveur.');

            return;
        }
        $job->update(['status' => 'processing', 'stage' => 'analysis', 'provider' => $provider->name(), 'is_demo' => false, 'error_message' => null]);

        try {
            // 1. Analyse de la photo : contrôle du consentement, orientation, taille
            $person = PersonalImage::withoutGlobalScopes()->findOrFail($job->personal_image_id);
            if (! $person->consent_given) {
                throw new TryOnException('Consentement de la personne non enregistré.');
            }
            $max = (int) config('services.tryon.max_input_px', 1536);
            $personPath = Storage::disk('local')->path($person->path);
            [$srcW, $srcH] = ImageTools::dimensions($personPath) ?? [null, null];
            $personJpeg = ImageTools::normalizedJpeg($personPath, $max);
            $garmentJpeg = ImageTools::normalizedJpeg(Storage::disk('public')->path($job->garment_path), $max);

            // 2. Ajustement du vêtement : seul appel au fournisseur IA
            $job->update(['stage' => 'garment', 'source_width' => $srcW, 'source_height' => $srcH]);
            $binary = $provider->generate($job, $personJpeg, $garmentJpeg);

            // 3. Finalisation : la sortie brute est conservée une seule fois, les formats en sont dérivés
            $job->update(['stage' => 'finalizing']);
            $raw = ImageTools::fromBinary($binary);
            $orig = 'generated/'.$job->merchant_id.'/'.Str::uuid().'-orig.jpg';
            Storage::disk('public')->put($orig, ImageTools::jpeg($raw, 95)); // JPEG exigé par Instagram
            $job->update(['original_path' => $orig, 'original_width' => imagesx($raw), 'original_height' => imagesy($raw)]);
            $rel = TryOnFormatter::store($job, $job->format ?: 'original', $job->fill ?: 'blur');

            $job->update(['status' => 'completed', 'stage' => null, 'result_path' => $rel, 'completed_at' => now(), 'error_message' => null]);
            Notification::create(['merchant_id' => $job->merchant_id, 'type' => 'generation', 'title' => 'Essayage IA prêt',
                'message' => 'Votre image d\'essayage virtuel'.($job->product ? ' ('.$job->product->name.')' : '').' est prête.',
                'link' => '/essayage-virtuel']);
        } catch (TryOnException $e) {
            $this->markFailed($job, $e->getMessage());
        } catch (\Throwable $e) {
            Log::error('Try-on #'.$job->id.' : '.$e->getMessage(), ['exception' => $e]);
            $this->markFailed($job, 'Erreur inattendue pendant la génération. Réessayez ; si le problème persiste, contactez le support.');
        }
    }

    private function markFailed(GeneratedImage $job, string $message): void
    {
        $job->update(['status' => 'failed', 'stage' => null, 'error_message' => mb_substr($message, 0, 500)]);
        Notification::create(['merchant_id' => $job->merchant_id, 'type' => 'generation',
            'title' => 'Échec de la génération', 'message' => mb_substr($message, 0, 300), 'link' => '/essayage-virtuel']);
    }
}
