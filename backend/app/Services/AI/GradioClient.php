<?php

namespace App\Services\AI;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Client de l'API officielle des applications Gradio (Spaces Hugging Face), protocole « queue » :
 *   GET  {base}/config                         -> préfixe d'API (Gradio 5 : /gradio_api) et fn_index par api_name
 *   POST {base}{prefix}/upload                 -> chemins des fichiers envoyés
 *   POST {base}{prefix}/queue/join             -> event_id
 *   GET  {base}{prefix}/queue/data?session_hash -> flux SSE jusqu'à « process_completed »
 * Contrairement à /call/{api}, ce protocole renvoie le message d'erreur réel
 * (ex. « You have exceeded your ZeroGPU quota … Try again in 0:12:00 »).
 * Le jeton HF (compte gratuit) augmente le quota ZeroGPU : il est transmis en Authorization.
 */
class GradioClient
{
    public function __construct(private string $base, private ?string $token = null, private int $timeout = 300)
    {
        $this->base = rtrim($base, '/');
    }

    private function http(int $timeout = 60): PendingRequest
    {
        return Http::timeout($timeout)->acceptJson()->when($this->token, fn ($h, $t) => $h->withToken($t));
    }

    /** @return array{prefix: string, fns: array<string, int>, unnamed?: array<int, int>} */
    public function config(): array
    {
        return Cache::remember('gradio:v2:'.md5($this->base), 600, function () {
            $res = $this->call(fn () => $this->http(30)->get("{$this->base}/config"));
            $fns = [];
            $unnamed = []; // fonctions sans api_name (appelables par index, comme le fait l'interface web) => nb d'entrées
            foreach ($res->json('dependencies') ?? [] as $i => $dep) {
                if (! empty($dep['api_name'])) {
                    $fns[ltrim($dep['api_name'], '/')] = (int) ($dep['id'] ?? $i);
                } else {
                    $unnamed[(int) ($dep['id'] ?? $i)] = count($dep['inputs'] ?? []);
                }
            }

            return ['prefix' => (string) ($res->json('api_prefix') ?? ''), 'fns' => $fns, 'unnamed' => $unnamed];
        });
    }

    /** Index de la première fonction sans api_name ayant exactement $inputs entrées (ex. Space Kolors). */
    public function unnamedFunction(int $inputs): int
    {
        foreach ($this->config()['unnamed'] ?? [] as $id => $count) {
            if ($count === $inputs) {
                return $id;
            }
        }
        throw new GradioException('Fonction d\'essayage introuvable sur le service IA (Space modifié ?).');
    }

    /** @param array<string, string> $files nom => contenu binaire ; renvoie les chemins côté serveur Gradio. */
    public function upload(array $files): array
    {
        $req = $this->http(120);
        foreach ($files as $name => $binary) {
            $req = $req->attach('files', $binary, $name);
        }
        $res = $this->call(fn () => $req->post($this->url('/upload')));
        $paths = $res->json();
        if (! is_array($paths) || count($paths) !== count($files)) {
            throw new GradioException('Le service IA n\'a pas accepté les fichiers envoyés.');
        }

        return $paths;
    }

    public static function file(string $path): array
    {
        return ['path' => $path, 'meta' => ['_type' => 'gradio.FileData']];
    }

    /** Exécute un point d'API et renvoie output.data. */
    public function predict(string $apiName, array $data): array
    {
        $fn = $this->config()['fns'][ltrim($apiName, '/')]
            ?? throw new GradioException("Point d'API « {$apiName} » introuvable sur le service IA (Space modifié ?).");

        return $this->predictIndex($fn, $data);
    }

    /** Exécute la fonction d'index $fn (protocole queue) et renvoie output.data. */
    public function predictIndex(int $fn, array $data): array
    {
        $session = Str::lower(Str::random(11));

        $join = $this->call(fn () => $this->http()->post($this->url('/queue/join'), [
            'data' => $data, 'fn_index' => $fn, 'session_hash' => $session, 'event_data' => null, 'trigger_id' => null,
        ]));
        $eventId = $join->json('event_id') ?? throw new GradioException('Le service IA n\'a pas accepté la demande.');

        $stream = $this->call(fn () => $this->http($this->timeout)->accept('text/event-stream')
            ->get($this->url('/queue/data'), ['session_hash' => $session]));

        return $this->parseStream($stream->body(), $eventId);
    }

    /** Analyse le flux SSE du protocole queue ; public pour les tests. */
    public function parseStream(string $sse, ?string $eventId = null): array
    {
        foreach (preg_split('/\r?\n/', $sse) as $line) {
            if (! str_starts_with($line, 'data:')) {
                continue;
            }
            $msg = json_decode(trim(substr($line, 5)), true);
            if (! is_array($msg) || ($eventId && isset($msg['event_id']) && $msg['event_id'] !== $eventId)) {
                continue;
            }
            if (($msg['msg'] ?? '') === 'unexpected_error') {
                throw new GradioException($msg['message'] ?? 'Erreur du service IA.');
            }
            if (($msg['msg'] ?? '') !== 'process_completed') {
                continue;
            }
            if (! empty($msg['success'])) {
                return $msg['output']['data'] ?? [];
            }
            $error = $msg['output']['error'] ?? null;
            throw new GradioException(is_string($error) && $error !== '' ? $error : ($msg['title'] ?? 'Le service IA a échoué sans message.'));
        }
        throw new GradioException('Le service IA n\'a pas terminé dans le délai imparti (file d\'attente trop longue). Réessayez.');
    }

    /** URL de téléchargement d'un FileData renvoyé par Gradio. */
    public function fileUrl(mixed $fileData): string
    {
        if (is_array($fileData) && ! empty($fileData['url'])) {
            return $fileData['url'];
        }
        $path = is_array($fileData) ? ($fileData['path'] ?? null) : $fileData;
        if (! is_string($path) || $path === '') {
            throw new GradioException('Le service IA n\'a pas renvoyé d\'image.');
        }

        return $this->url('/file='.$path);
    }

    public function download(string $url): string
    {
        return $this->call(fn () => $this->http(120)->retry(2, 1000, throw: false)->get($url))->body();
    }

    private function url(string $path): string
    {
        return $this->base.$this->config()['prefix'].$path;
    }

    private function call(\Closure $fn)
    {
        try {
            $res = $fn();
        } catch (ConnectionException) {
            throw new GradioException('Service IA gratuit injoignable ou trop lent. Réessayez dans quelques minutes.');
        }
        if (! $res->successful()) {
            throw new GradioException(match ($res->status()) {
                401, 403 => 'Jeton Hugging Face (HF_TOKEN) refusé.',
                404 => 'Service IA introuvable (Space supprimé ou renommé).',
                429 => 'Service IA gratuit saturé (trop de requêtes). Réessayez dans quelques minutes.',
                502, 503 => 'Le Space Hugging Face est en veille ou redémarre. Réessayez dans une minute.',
                default => 'Service IA indisponible (HTTP '.$res->status().').',
            });
        }

        return $res;
    }
}
