<?php

namespace App\Services\TryOn;

use App\Models\GeneratedImage;
use App\Services\AI\GradioClient;
use App\Services\AI\GradioException;
use App\Services\ImageTools;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Essayage virtuel réel et GRATUIT via des Spaces Hugging Face (API Gradio, protocole queue : voir GradioClient).
 *
 * 1. Principal : « yisol/IDM-VTON » (ZeroGPU). Quota GPU journalier par utilisateur, bien plus élevé avec un
 *    HF_TOKEN gratuit (sans jeton : petit quota anonyme partagé par adresse IP). Hauts uniquement.
 *    Licence CC BY-NC-SA 4.0 (usage non commercial).
 * 2. Secours automatique : « Kwai-Kolors/Kolors-Virtual-Try-On » (modèle Kolors de Kuaishou, exécuté sur leurs
 *    serveurs : ne consomme PAS de quota ZeroGPU). Utilisé quand IDM-VTON échoue (quota épuisé, saturé, en veille)
 *    et pour les bas / robes. Peut répondre « Too many users » aux heures de pointe : quelques nouvelles tentatives.
 * Quand ZeroGPU annonce « Try again in … », IDM-VTON est sauté jusqu'à cette échéance (pas d'attente inutile).
 * Aucun résultat simulé : si les deux services échouent, la génération échoue avec les deux raisons.
 * Variables : TRYON_DRIVER=huggingface, HF_TOKEN (recommandé), HF_TRYON_SPACE_URL, HF_TRYON_FALLBACK_URL (« none » = désactivé).
 */
class HuggingFaceTryOnProvider implements TryOnProvider
{
    private const STEPS = ['performance' => 20, 'balanced' => 30, 'quality' => 40];

    /** Budget total (s) : le job dispose de 600 s, marge pour l'encodage et l'enregistrement. */
    private const BUDGET = 540;

    private const FALLBACK_ATTEMPTS = 3;

    public function name(): string
    {
        return 'huggingface';
    }

    public function label(): string
    {
        return self::fallbackUrl() ? 'Hugging Face · IDM-VTON + Kolors (gratuit)' : 'Hugging Face · IDM-VTON (gratuit)';
    }

    public static function fallbackUrl(): ?string
    {
        $url = trim((string) config('services.tryon.hf_fallback_url'));

        return $url === '' || strtolower($url) === 'none' ? null : $url;
    }

    /** Clé de cache « quota ZeroGPU épuisé » (propre au jeton utilisé, sans jamais le stocker en clair). */
    private static function quotaKey(): string
    {
        return 'tryon:hf:quota:'.md5((string) config('services.tryon.hf_space_url').'|'.config('services.tryon.hf_token'));
    }

    public function generate(GeneratedImage $job, string $personJpeg, string $garmentJpeg): string
    {
        $start = time();
        $fallback = self::fallbackUrl();
        $topsOnly = in_array($job->category, ['bottoms', 'one-pieces'], true);
        $primaryError = null;

        if ($topsOnly && ! $fallback) {
            throw new TryOnException('Le service gratuit (IDM-VTON) ne gère que les hauts (t-shirts, chemises, vestes…). Choisissez la catégorie « Haut » ou un autre fournisseur.');
        }

        if (! $topsOnly) {
            if ($until = Cache::get(self::quotaKey())) {
                $primaryError = 'Quota GPU gratuit Hugging Face épuisé (IDM-VTON, de nouveau disponible vers '
                    .now()->setTimestamp($until)->timezone(config('app.timezone'))->format('H:i').')';
            } else {
                try {
                    return $this->idmVton($job, $personJpeg, $garmentJpeg);
                } catch (GradioException $e) {
                    if ($e->isQuota()) {
                        $wait = $e->retrySeconds() ?? 900;
                        Cache::put(self::quotaKey(), time() + $wait, $wait);
                    }
                    if (! $fallback) {
                        throw new TryOnException($e->friendly('L\'essayage gratuit'));
                    }
                    $primaryError = $e->isQuota() ? rtrim($e->friendly('IDM-VTON'), '.') : 'IDM-VTON indisponible ('.mb_substr($e->getMessage(), 0, 160).')';
                    Log::info("Try-on #{$job->id} : IDM-VTON a échoué, bascule vers Kolors. ".$e->getMessage());
                }
            }
        }

        try {
            return $this->kolors($personJpeg, $garmentJpeg, $start);
        } catch (GradioException $e) {
            $reason = $e->isBusy()
                ? 'le service de secours gratuit (Kolors) est saturé, réessayez dans quelques minutes'
                : 'le service de secours (Kolors) a échoué : '.mb_substr($e->getMessage(), 0, 160);
            throw new TryOnException(($primaryError ? $primaryError.' ; ' : 'Essayage gratuit indisponible : ').$reason.'.');
        }
    }

    /** IDM-VTON : upload des 2 images -> tryon (masque et recadrage 3:4 automatiques) -> téléchargement. */
    private function idmVton(GeneratedImage $job, string $personJpeg, string $garmentJpeg): string
    {
        $client = new GradioClient(config('services.tryon.hf_space_url'), config('services.tryon.hf_token'),
            (int) config('services.tryon.timeout', 300));
        [$personPath, $garmentPath] = $client->upload(['person.jpg' => $personJpeg, 'garment.jpg' => $garmentJpeg]);

        $img = ImageTools::fromBinary($personJpeg);
        $needsCrop = abs(imagesx($img) / imagesy($img) - 0.75) > 0.02;
        $out = $client->predict('tryon', [
            ['background' => GradioClient::file($personPath), 'layers' => [], 'composite' => null],
            GradioClient::file($garmentPath),
            $job->product?->name ?: 'garment',
            true,
            $needsCrop,
            self::STEPS[$job->quality] ?? 30,
            random_int(0, 2 ** 31),
        ]);

        return $client->download($client->fileUrl($out[0] ?? null));
    }

    /**
     * Kolors Virtual Try-On : entrées (personne, vêtement, graine, graine aléatoire) -> (image, graine, message).
     * Nouvelles tentatives espacées si le service est saturé, dans la limite du budget du job.
     */
    private function kolors(string $personJpeg, string $garmentJpeg, int $start): string
    {
        $last = null;
        for ($attempt = 1; $attempt <= self::FALLBACK_ATTEMPTS; $attempt++) {
            $left = self::BUDGET - (time() - $start);
            if ($left < 60) {
                break;
            }
            $client = new GradioClient(self::fallbackUrl(), config('services.tryon.hf_token'),
                min((int) config('services.tryon.timeout', 300), $left - 20));
            try {
                [$personPath, $garmentPath] = $client->upload(['person.jpg' => $personJpeg, 'garment.jpg' => $garmentJpeg]);
                $out = $client->predictIndex($client->unnamedFunction(4),
                    [GradioClient::file($personPath), GradioClient::file($garmentPath), 0, true]);
                if (empty($out[0])) {
                    throw new GradioException(is_string($out[2] ?? null) && $out[2] !== '' ? $out[2] : 'Aucune image renvoyée.');
                }

                return $client->download($client->fileUrl($out[0]));
            } catch (GradioException $e) {
                $last = $e;
                if (! $e->isBusy() || $attempt === self::FALLBACK_ATTEMPTS) {
                    break;
                }
                sleep(app()->runningUnitTests() ? 0 : 8 * $attempt);
            }
        }

        throw $last ?? new GradioException('Too many users, please try again later');
    }
}
