<?php

namespace App\Services\TryOn;

use App\Models\GeneratedImage;
use App\Services\ImageTools;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Essayage virtuel réel via Replicate, modèle communautaire cuuupid/idm-vton.
 * ATTENTION : IDM-VTON est publié sous licence CC BY-NC-SA 4.0 (usage NON commercial).
 * Pour une boutique en production, préférer TRYON_DRIVER=fashn.
 * Variables : TRYON_DRIVER=replicate, REPLICATE_API_TOKEN, REPLICATE_TRYON_VERSION.
 */
class ReplicateTryOnProvider implements TryOnProvider
{
    /** Catégories LOOKIA -> catégories IDM-VTON. */
    private const CATEGORIES = ['auto' => 'upper_body', 'tops' => 'upper_body', 'bottoms' => 'lower_body', 'one-pieces' => 'dresses'];

    public function name(): string
    {
        return 'replicate';
    }

    public function label(): string
    {
        return 'Replicate · IDM-VTON';
    }

    public function generate(GeneratedImage $job, string $personJpeg, string $garmentJpeg): string
    {
        $http = fn () => Http::withToken(config('services.tryon.replicate_token'))->acceptJson()->timeout(90);

        try {
            $res = $http()->withHeaders(['Prefer' => 'wait=60'])->post('https://api.replicate.com/v1/predictions', [
                'version' => config('services.tryon.replicate_version'),
                'input' => [
                    // Data URI : images normalisées (≤ 1024 px) pour rester sous ~1 Mo
                    'human_img' => ImageTools::dataUri($this->shrink($personJpeg)),
                    'garm_img' => ImageTools::dataUri($this->shrink($garmentJpeg)),
                    'garment_des' => $job->product?->name ?: 'garment',
                    'category' => self::CATEGORIES[$job->category] ?? 'upper_body',
                ],
            ]);
            if ($res->status() === 401) {
                throw new TryOnException('Jeton REPLICATE_API_TOKEN refusé par Replicate.');
            }
            if ($res->status() === 402) {
                throw new TryOnException('Crédit Replicate insuffisant : ajoutez un moyen de paiement sur replicate.com.');
            }
            if ($res->failed()) {
                throw new TryOnException('Erreur Replicate : '.($res->json('detail') ?? 'HTTP '.$res->status()));
            }
            $pred = $res->json();
            $job->update(['provider_job_id' => $pred['id'] ?? null]);

            $deadline = time() + (int) config('services.tryon.timeout', 300);
            while (! in_array($pred['status'] ?? '', ['succeeded', 'failed', 'canceled'], true)) {
                if (time() > $deadline) {
                    if ($cancel = $pred['urls']['cancel'] ?? null) {
                        $http()->post($cancel);
                    }
                    throw new TryOnException('Délai dépassé : le modèle IA n\'a pas répondu à temps (démarrage à froid possible). Réessayez.');
                }
                usleep((int) config('services.tryon.poll_ms', 2500) * 1000);
                $pred = $http()->get($pred['urls']['get'])->throw()->json();
            }
            if ($pred['status'] !== 'succeeded') {
                throw new TryOnException('Échec du modèle IA : '.mb_substr((string) ($pred['error'] ?? $pred['status']), 0, 300));
            }
            $out = is_array($pred['output']) ? ($pred['output'][0] ?? null) : $pred['output'];
            if (! $out) {
                throw new TryOnException('Replicate n\'a renvoyé aucune image.');
            }

            return Http::timeout(60)->retry(2, 1000)->get($out)->throw()->body();
        } catch (ConnectionException) {
            throw new TryOnException('Impossible de joindre Replicate (connexion réseau).');
        }
    }

    private function shrink(string $jpeg): string
    {
        $img = ImageTools::fromBinary($jpeg);
        $w = imagesx($img);
        $h = imagesy($img);
        if (max($w, $h) > 1024) {
            $r = 1024 / max($w, $h);
            $img = imagescale($img, (int) ($w * $r), (int) ($h * $r), IMG_BICUBIC);
        }

        return ImageTools::jpeg($img, 88);
    }
}
