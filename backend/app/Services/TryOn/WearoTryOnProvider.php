<?php

namespace App\Services\TryOn;

use App\Models\GeneratedImage;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;

class WearoTryOnProvider implements TryOnProvider
{
    public function name(): string
    {
        return 'wearo';
    }

    public function label(): string
    {
        return 'Wearo Virtual Try-On';
    }

    public function generate(GeneratedImage $job, string $personJpeg, string $garmentJpeg): string
    {
        try {
            $response = Http::withHeaders([
                'X-API-Key' => config('services.tryon.wearo_key'),
            ])
                ->withHeaders([
                    'Origin' => 'http://localhost:8082',
                ])
                ->acceptJson()
                ->timeout(180)
                ->post(config('services.tryon.wearo_base'), [
                    'userPhoto' => \App\Services\ImageTools::dataUri($personJpeg),
                    'productImage' => \App\Services\ImageTools::dataUri($garmentJpeg),
                    'clothingType' => $job->category ?: 'clothing',
                    'locale' => 'fr',
                ]);

            if (! $response->successful() || ! $response->json('success')) {
                $message = $response->json('error') ?: 'Erreur Wearo (HTTP '.$response->status().').';
                throw new TryOnException($message);
            }

            $resultUrl = $response->json('resultUrl');

            if (! is_string($resultUrl) || ! filter_var($resultUrl, FILTER_VALIDATE_URL)) {
                throw new TryOnException('Wearo n’a pas renvoyé une URL de résultat valide.');
            }

            $job->update([
                'provider_job_id' => $response->json('tryOnId'),
            ]);

            return Http::timeout(60)->retry(2, 1000)->get($resultUrl)->throw()->body();

        } catch (ConnectionException) {
            throw new TryOnException('Impossible de joindre Wearo (connexion réseau).');
        } catch (RequestException $e) {
            throw new TryOnException('Téléchargement du résultat Wearo impossible (HTTP '.$e->response->status().').');
        }
    }
}
