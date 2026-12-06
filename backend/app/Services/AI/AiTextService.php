<?php

namespace App\Services\AI;

use App\Support\Typography;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Génération de texte par IA via des API compatibles OpenAI (chat/completions), toutes avec offre gratuite :
 *  - pollinations : sans clé ni compte (limite : 1 requête / 30 s par IP, texte seul)
 *  - gemini       : clé gratuite Google AI Studio (comprend les images)
 *  - groq         : clé gratuite console.groq.com
 *  - openrouter   : clé gratuite openrouter.ai (modèles « :free »)
 *  - huggingface  : HF_TOKEN gratuit (router.huggingface.co, crédits mensuels)
 * Repli automatique sur AI_TEXT_FALLBACK (par défaut pollinations) si le fournisseur principal échoue.
 */
class AiTextService
{
    public const DRIVERS = [
        'pollinations' => ['label' => 'Pollinations (gratuit, sans clé)', 'url' => 'https://text.pollinations.ai/openai', 'model' => 'openai', 'key' => false, 'vision' => false],
        'gemini' => ['label' => 'Google Gemini (clé gratuite)', 'url' => 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'model' => 'gemini-3.5-flash-lite', 'key' => true, 'vision' => true],
        'groq' => ['label' => 'Groq (clé gratuite)', 'url' => 'https://api.groq.com/openai/v1/chat/completions', 'model' => 'openai/gpt-oss-20b', 'key' => true, 'vision' => false],
        'openrouter' => ['label' => 'OpenRouter (modèles gratuits)', 'url' => 'https://openrouter.ai/api/v1/chat/completions', 'model' => 'openai/gpt-oss-20b:free', 'key' => true, 'vision' => false],
        'huggingface' => ['label' => 'Hugging Face Inference (HF_TOKEN)', 'url' => 'https://router.huggingface.co/v1/chat/completions', 'model' => 'openai/gpt-oss-20b', 'key' => true, 'vision' => false],
    ];

    /** État de configuration, sans secret. */
    public static function status(): array
    {
        $driver = config('services.ai.text_driver');
        $def = self::DRIVERS[$driver] ?? null;
        $missing = match (true) {
            ! $def => ['AI_TEXT_DRIVER ('.implode(' | ', array_keys(self::DRIVERS)).')'],
            $def['key'] && ! self::key($driver) => [$driver === 'huggingface' ? 'HF_TOKEN ou AI_TEXT_API_KEY' : 'AI_TEXT_API_KEY'],
            default => [],
        };

        return ['configured' => ! $missing, 'driver' => $driver, 'label' => $def['label'] ?? $driver, 'model' => self::model($driver),
            'vision' => self::vision($driver), 'missing' => $missing, 'fallback' => self::fallbackDriver()];
    }

    public static function vision(?string $driver = null): bool
    {
        $driver ??= config('services.ai.text_driver');
        $flag = config('services.ai.text_vision');

        return $flag !== null && $flag !== '' ? filter_var($flag, FILTER_VALIDATE_BOOL) : (self::DRIVERS[$driver]['vision'] ?? false);
    }

    /**
     * @param  array<int, array{role: string, content: string}>  $messages
     * @param  string[]  $images  data URI JPEG (ignorées si le modèle ne les comprend pas)
     * @return array{text: string, provider: string, model: string, vision: bool}
     */
    public function chat(array $messages, array $images = [], bool $json = true, float $temperature = 0.8): array
    {
        $primary = config('services.ai.text_driver');
        $status = self::status();
        $errors = [];
        foreach (array_unique(array_filter([$status['configured'] ? $primary : null, self::fallbackDriver()])) as $driver) {
            try {
                return $this->request($driver, $messages, self::vision($driver) ? $images : [], $json, $temperature);
            } catch (AiException $e) {
                $errors[] = (self::DRIVERS[$driver]['label'] ?? $driver).' : '.$e->getMessage();
                Log::warning("IA texte ({$driver}) : ".$e->getMessage());
            }
        }
        throw new AiException($errors ? implode(' | ', $errors) : 'Aucun fournisseur d\'IA texte configuré ('.implode(', ', $status['missing']).').');
    }

    /** Demande un objet JSON et le décode (tolère les blocs ```json et le texte autour). */
    public function json(array $messages, array $images = [], float $temperature = 0.8): array
    {
        $r = $this->chat($messages, $images, true, $temperature);
        $data = self::decodeJson($r['text']);
        if (! is_array($data)) {
            throw new AiException('Réponse IA illisible (JSON attendu). Réessayez.');
        }

        return ['data' => $data] + $r;
    }

    public static function decodeJson(string $text): ?array
    {
        $text = trim(preg_replace('/^```(?:json)?\s*|\s*```$/m', '', trim($text)));
        $data = json_decode($text, true);
        if (! is_array($data) && ($a = strpos($text, '{')) !== false && ($b = strrpos($text, '}')) > $a) {
            $data = json_decode(substr($text, $a, $b - $a + 1), true);
        }

        return is_array($data) ? $data : null;
    }

    private function request(string $driver, array $messages, array $images, bool $json, float $temperature): array
    {
        $def = self::DRIVERS[$driver] ?? throw new AiException('Fournisseur inconnu.');
        $key = self::key($driver);
        $url = $def['url'];
        if ($driver === 'pollinations' && $key) {
            $url = 'https://gen.pollinations.ai/v1/chat/completions'; // clé Pollinations : sans limite par IP
        }
        if ($images) {
            $last = array_pop($messages);
            $messages[] = ['role' => $last['role'], 'content' => array_merge([['type' => 'text', 'text' => $last['content']]],
                array_map(fn ($uri) => ['type' => 'image_url', 'image_url' => ['url' => $uri]], $images))];
        }
        $model = self::model($driver);
        $body = ['model' => $model, 'messages' => $messages, 'temperature' => $temperature, 'max_tokens' => 6000];
        if (in_array($driver, ['pollinations', 'groq', 'gemini'], true)) {
            $body['reasoning_effort'] = 'low'; // modèles « raisonnants » : réserve les jetons à la réponse
        }
        if ($json && in_array($driver, ['groq', 'openrouter', 'huggingface'], true)) {
            $body['response_format'] = ['type' => 'json_object'];
        }

        for ($attempt = 1; ; $attempt++) {
            try {
                $res = Http::timeout((int) config('services.ai.text_timeout', 90))->acceptJson()
                    ->when($key, fn ($h) => $h->withToken($key))->post($url, $body);
            } catch (ConnectionException) {
                throw new AiException('service injoignable (réseau ou délai dépassé).');
            }
            // Limite gratuite (Pollinations : 402 + Retry-After ; autres : 429) : une nouvelle tentative courte
            if (in_array($res->status(), [402, 429], true) && $attempt < 3) {
                $wait = (int) ($res->header('Retry-After') ?: 0) ?: (int) ($res->json('error.retryAfter') ?? 0) ?: 10;
                if ($wait <= 35) {
                    sleep(max(1, $wait));

                    continue;
                }
            }
            break;
        }
        if (! $res->successful()) {
            $msg = $res->json('error.message') ?? $res->json('error') ?? $res->json('message') ?? '';
            $msg = is_string($msg) ? mb_substr($msg, 0, 200) : '';
            throw new AiException(match ($res->status()) {
                400 => 'requête refusée'.($msg ? " ({$msg})" : '').'.',
                401, 403 => 'clé d\'API refusée (vérifiez AI_TEXT_API_KEY).',
                402, 429 => 'quota gratuit atteint, réessayez dans un instant'.($msg ? " ({$msg})" : '').'.',
                404 => "modèle « {$model} » introuvable (vérifiez AI_TEXT_MODEL).",
                default => 'erreur HTTP '.$res->status().($msg ? " ({$msg})" : '').'.',
            });
        }
        $text = $res->json('choices.0.message.content');
        if (! is_string($text) || trim($text) === '') {
            throw new AiException('réponse vide.');
        }

        // Captions, hooks and hashtags never carry an em dash (house typography)
        return ['text' => Typography::withoutEmDash($text), 'provider' => $driver, 'model' => (string) ($res->json('model') ?: $model), 'vision' => (bool) $images];
    }

    private static function key(string $driver): ?string
    {
        return match ($driver) {
            'pollinations' => config('services.ai.pollinations_key') ?: null,
            'huggingface' => config('services.ai.text_key') ?: config('services.tryon.hf_token'),
            default => config('services.ai.text_key') ?: null,
        };
    }

    private static function model(?string $driver): string
    {
        $custom = $driver === config('services.ai.text_driver') ? config('services.ai.text_model') : null;

        return $custom ?: (self::DRIVERS[$driver]['model'] ?? '');
    }

    private static function fallbackDriver(): ?string
    {
        $f = config('services.ai.text_fallback');

        return $f && isset(self::DRIVERS[$f]) && (! self::DRIVERS[$f]['key'] || self::key($f)) ? $f : null;
    }
}
