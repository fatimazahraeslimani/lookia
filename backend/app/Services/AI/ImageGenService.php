<?php

namespace App\Services\AI;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Génération d'images (fonds publicitaires) par IA, fournisseurs gratuits :
 *  - pollinations : FLUX sans clé (1 image / 45 s par IP ; POLLINATIONS_API_KEY supprime la limite)
 *  - cloudflare   : Workers AI FLUX.1 [schnell] (10 000 neurones/jour gratuits, CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN)
 *  - huggingface  : Space « black-forest-labs/FLUX.1-schnell » (quota ZeroGPU, HF_TOKEN conseillé)
 * FLUX.1 [schnell] : licence Apache-2.0 (usage commercial autorisé).
 */
class ImageGenService
{
    public const DRIVERS = [
        'pollinations' => 'Pollinations · FLUX (gratuit, sans clé)',
        'cloudflare' => 'Cloudflare Workers AI · FLUX.1 schnell (gratuit)',
        'huggingface' => 'Hugging Face · FLUX.1 schnell (gratuit)',
    ];

    public static function status(): array
    {
        $driver = config('services.ai.image_driver');
        $missing = match ($driver) {
            'pollinations' => [],
            'cloudflare' => array_keys(array_filter(['CLOUDFLARE_ACCOUNT_ID' => ! config('services.ai.cloudflare_account'),
                'CLOUDFLARE_API_TOKEN' => ! config('services.ai.cloudflare_token')])),
            'huggingface' => array_keys(array_filter(['HF_IMAGE_SPACE_URL' => ! config('services.ai.hf_image_space')])),
            default => ['AI_IMAGE_DRIVER ('.implode(' | ', array_keys(self::DRIVERS)).')'],
        };

        // Offre anonyme Pollinations (constaté) : image réduite (~690 px) et filigrane « pollinations.ai » en bas à droite
        $notice = $driver === 'pollinations' && ! config('services.ai.pollinations_key')
            ? 'Mode gratuit sans clé : fonds en ~690 px avec un petit filigrane « pollinations.ai ». Pour des fonds HD sans filigrane, ajoutez une clé gratuite (POLLINATIONS_API_KEY) ou utilisez Cloudflare Workers AI (gratuit).'
            : null;

        return ['configured' => ! $missing, 'driver' => $driver, 'label' => self::DRIVERS[$driver] ?? $driver, 'missing' => $missing, 'notice' => $notice];
    }

    /** @return string image binaire (JPEG ou PNG) */
    public function generate(string $prompt, int $width, int $height, int $seed): string
    {
        $prompt = mb_substr(trim($prompt), 0, 1500);

        return match (config('services.ai.image_driver')) {
            'cloudflare' => $this->cloudflare($prompt, $seed),
            'huggingface' => $this->huggingface($prompt, $width, $height, $seed),
            default => $this->pollinations($prompt, $width, $height, $seed),
        };
    }

    private function pollinations(string $prompt, int $w, int $h, int $seed): string
    {
        $key = config('services.ai.pollinations_key');
        $base = $key ? 'https://gen.pollinations.ai/image/' : 'https://image.pollinations.ai/prompt/';
        try {
            $res = Http::timeout((int) config('services.ai.image_timeout', 180))->when($key, fn ($r) => $r->withToken($key))
                ->get($base.rawurlencode($prompt), ['width' => $w, 'height' => $h, 'seed' => $seed, 'model' => 'flux', 'nologo' => 'true', 'safe' => 'true']);
        } catch (ConnectionException) {
            throw new AiException('Pollinations injoignable (réseau ou délai dépassé).');
        }
        if (in_array($res->status(), [402, 429], true)) {
            $wait = (int) ($res->header('Retry-After') ?: 0);
            if (! $wait && preg_match('/Retry after (\d+)s/i', (string) $res->json('error.message'), $m)) {
                $wait = (int) $m[1];
            }
            throw new RateLimited('Limite gratuite Pollinations (1 image / 45 s) : en file d\'attente.', max(5, $wait ?: 45));
        }
        $this->guard($res, 'Pollinations');

        return $res->body();
    }

    private function cloudflare(string $prompt, int $seed): string
    {
        $url = 'https://api.cloudflare.com/client/v4/accounts/'.config('services.ai.cloudflare_account').'/ai/run/@cf/black-forest-labs/flux-1-schnell';
        try {
            $res = Http::timeout(120)->acceptJson()->withToken(config('services.ai.cloudflare_token'))
                ->post($url, ['prompt' => $prompt, 'steps' => 6, 'seed' => $seed]);
        } catch (ConnectionException) {
            throw new AiException('Cloudflare Workers AI injoignable.');
        }
        if ($res->status() === 429) {
            throw new RateLimited('Cloudflare Workers AI : limite atteinte, nouvelle tentative.', 60);
        }
        $this->guard($res, 'Cloudflare Workers AI', $res->json('errors.0.message'));
        $b64 = $res->json('result.image') ?? throw new AiException('Cloudflare Workers AI n\'a pas renvoyé d\'image.');

        return base64_decode($b64);
    }

    private function huggingface(string $prompt, int $w, int $h, int $seed): string
    {
        $client = new GradioClient(config('services.ai.hf_image_space'), config('services.tryon.hf_token'), 240);
        // Taille max 1440 px (proportions conservées), multiples de 32 (exigence FLUX)
        $r = min(1, 1440 / max($w, $h));
        $w = (int) (round($w * $r / 32) * 32);
        $h = (int) (round($h * $r / 32) * 32);
        try {
            $out = $client->predict('infer', [$prompt, $seed, false, $w, $h, 4]);

            return $client->download($client->fileUrl($out[0] ?? null));
        } catch (GradioException $e) {
            throw new AiException($e->friendly('La génération d\'image gratuite'));
        }
    }

    private function guard($res, string $name, ?string $detail = null): void
    {
        if ($res->successful()) {
            if (str_contains((string) $res->header('Content-Type'), 'json') || @getimagesizefromstring($res->body()) !== false) {
                return; // JSON (Cloudflare) ou image valide
            }
            throw new AiException("{$name} a renvoyé un fichier qui n'est pas une image.");
        }
        $detail ??= is_string($res->json('error.message')) ? $res->json('error.message') : null;
        throw new AiException(match ($res->status()) {
            400 => "{$name} a refusé la demande".($detail ? " ({$detail})" : ' (description refusée par le filtre de sécurité ?)').'.',
            401, 403 => "{$name} : clé d'API refusée.",
            default => "{$name} indisponible (HTTP {$res->status()})".($detail ? " : {$detail}" : '').'.',
        });
    }
}
