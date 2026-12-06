<?php

namespace App\Services\TryOn;

use App\Models\GeneratedImage;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;

/**
 * Essayage virtuel réel via l'API FASHN (https://docs.fashn.ai), licence commerciale.
 * POST /v1/run {model_name, inputs} puis GET /v1/status/{id} jusqu'à "completed" | "failed".
 * Variables : TRYON_DRIVER=fashn, FASHN_API_KEY, FASHN_MODEL (défaut tryon-v1.6).
 */
class FashnTryOnProvider implements TryOnProvider
{
    private const ERRORS = [
        'ImageLoadError' => "Une des images n'a pas pu être chargée par le service IA.",
        'PoseError' => "Aucune personne (pose) n'a été détectée. Utilisez une photo de face, corps visible, bien éclairée.",
        'ContentModerationError' => 'Image refusée par la modération du service IA.',
        'InputValidationError' => 'Paramètres refusés par le service IA.',
        'OutOfCreditsError' => 'Crédits FASHN épuisés : rechargez votre compte FASHN.',
        'ThirdPartyError' => 'Service IA temporairement indisponible. Réessayez.',
        'PipelineError' => 'Erreur interne du service IA. Réessayez.',
    ];

    public function name(): string
    {
        return 'fashn';
    }

    public function label(): string
    {
        return 'FASHN AI · '.config('services.tryon.fashn_model');
    }

    public function generate(GeneratedImage $job, string $personJpeg, string $garmentJpeg): string
    {
        $base = rtrim(config('services.tryon.fashn_base'), '/');
        $http = fn () => Http::withToken(config('services.tryon.fashn_key'))->acceptJson()->timeout(60)->retry(2, 1500, throw: false);

        try {
            $run = $http()->post("{$base}/run", [
                'model_name' => config('services.tryon.fashn_model'),
                'inputs' => [
                    'model_image' => \App\Services\ImageTools::dataUri($personJpeg),
                    'garment_image' => \App\Services\ImageTools::dataUri($garmentJpeg),
                    'category' => $job->category ?: 'auto',
                    'mode' => $job->quality ?: 'balanced',
                    'garment_photo_type' => 'auto',
                    'num_samples' => 1,
                    'output_format' => 'jpeg',
                    'seed' => random_int(0, 2 ** 31),
                ],
            ]);
            $this->guard($run);
            $id = $run->json('id') ?: throw new TryOnException('Réponse FASHN invalide (identifiant manquant).');
            $job->update(['provider_job_id' => $id]);

            $deadline = time() + (int) config('services.tryon.timeout', 300);
            do {
                usleep((int) config('services.tryon.poll_ms', 2500) * 1000);
                $st = $http()->get("{$base}/status/{$id}");
                $this->guard($st);
                $status = $st->json('status');
                if ($status === 'failed') {
                    $err = $st->json('error') ?? [];
                    throw new TryOnException(self::ERRORS[$err['name'] ?? ''] ?? ('Échec FASHN : '.($err['message'] ?? 'erreur inconnue')));
                }
                if (time() > $deadline) {
                    throw new TryOnException('Délai dépassé : le service IA n\'a pas répondu à temps. Réessayez.');
                }
            } while ($status !== 'completed');

            $out = $st->json('output.0') ?: throw new TryOnException('FASHN n\'a renvoyé aucune image.');
            if (str_starts_with($out, 'data:')) {
                return base64_decode(substr($out, strpos($out, ',') + 1));
            }

            return Http::timeout(60)->retry(2, 1000)->get($out)->throw()->body();
        } catch (ConnectionException) {
            throw new TryOnException('Impossible de joindre le service IA (connexion réseau).');
        } catch (RequestException $e) {
            throw new TryOnException('Téléchargement du résultat impossible (HTTP '.$e->response->status().').');
        }
    }

    private function guard($res): void
    {
        if ($res->successful() && ! $res->json('error')) {
            return;
        }
        $msg = match ($res->status()) {
            401, 403 => 'Clé FASHN_API_KEY refusée par FASHN.',
            402 => self::ERRORS['OutOfCreditsError'],
            429 => 'Trop de requêtes vers le service IA. Réessayez dans une minute.',
            default => null,
        };
        $err = $res->json('error');
        $name = is_array($err) ? ($err['name'] ?? '') : '';
        throw new TryOnException($msg ?? self::ERRORS[$name] ?? ('Erreur FASHN : '.(is_array($err) ? ($err['message'] ?? '') : ($err ?: 'HTTP '.$res->status()))));
    }
}
