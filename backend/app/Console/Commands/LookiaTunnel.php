<?php

namespace App\Console\Commands;

use App\Services\Tunnel;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

/**
 * Tunnel HTTPS Cloudflare (gratuit, sans compte : « Quick Tunnel » *.trycloudflare.com).
 *  - par défaut : expose UNIQUEMENT les images publiques (serveur de médias en lecture seule) et
 *    renseigne PUBLIC_MEDIA_URL -> Instagram et TikTok peuvent télécharger les visuels à publier ;
 *  - --full : expose toute l'application (port 8000) et renseigne aussi APP_URL -> nécessaire pour
 *    les retours OAuth Instagram / TikTok (URL HTTPS publique). L'adresse change à chaque lancement :
 *    pour une adresse fixe, utilisez un tunnel nommé (compte Cloudflare + domaine, voir README).
 *  - --app : expose TOUTE l'application (React compilé servi par « vite preview » sur le port 4173,
 *    qui relaie /api et /storage vers Laravel) sous UNE seule adresse HTTPS à partager.
 *    APP_URL et FRONTEND_URL suivent l'adresse du tunnel ; APP_DEBUG est coupé tant qu'il tourne.
 * Le .env n'est jamais modifié : l'adresse est publiée dans storage/app/tunnel.json avec un battement
 * de cœur ; LOOKIA ne l'utilise que tant que ce processus tourne (voir App\Services\Tunnel).
 */
class LookiaTunnel extends Command
{
    protected $signature = 'lookia:tunnel {--full : Expose toute l\'application (OAuth) au lieu des seules images} {--app : Expose l\'application complète (React + API) sous une seule adresse publique} {--app-port=4173 : Port local de vite preview} {--port=8090 : Port local du serveur de médias}';

    protected $description = 'Ouvre un tunnel HTTPS Cloudflare gratuit et configure PUBLIC_MEDIA_URL (et APP_URL avec --full)';

    private array $procs = [];
    private ?string $url = null;

    public function handle(): int
    {
        $cloudflared = $this->findCloudflared();
        if (! $cloudflared) {
            $this->error('cloudflared introuvable. Installez-le : winget install --id Cloudflare.cloudflared (ou CLOUDFLARED_PATH dans .env).');

            return self::FAILURE;
        }
        $app = (bool) $this->option('app');
        $full = $app || (bool) $this->option('full');
        if ($full && ! $app && config('app.debug')) {
            $this->warn('APP_DEBUG=true : les erreurs détaillées seraient visibles publiquement. Passez APP_DEBUG=false pendant le tunnel complet.');
        }

        $target = $app ? 'http://127.0.0.1:'.(int) $this->option('app-port') : 'http://127.0.0.1:8000';
        if (! $full) {
            $port = (int) $this->option('port');
            $target = "http://127.0.0.1:{$port}";
            $this->spawn('media', [PHP_BINARY, '-S', "127.0.0.1:{$port}", base_path('tunnel/media-router.php')]);
            $this->info("Serveur de médias (images publiques uniquement) : {$target}");
        }

        $this->info('Ouverture du tunnel Cloudflare…');
        $tunnel = $this->spawn('tunnel', [$cloudflared, 'tunnel', '--no-autoupdate', '--url', $target]);
        $url = $this->waitForUrl($tunnel['log'], 60);
        if (! $url) {
            $this->error('Le tunnel n\'a pas fourni d\'adresse publique (réseau bloqué ?).');
            $this->shutdown();

            return self::FAILURE;
        }
        $this->info("Adresse publique : {$url}");

        // Vérification réelle depuis Internet (propagation DNS : quelques secondes)
        $probe = $full ? "{$url}/api/health" : $this->probeUrl($url);
        $ok = false;
        for ($i = 0; $i < 20 && ! $ok; $i++) {
            sleep(3);
            try {
                $ok = Http::timeout(10)->get($probe)->successful();
            } catch (\Throwable) {
                $ok = false;
            }
        }
        $ok ? $this->info("Vérifié : {$probe} répond en HTTPS.") : $this->warn("Pas encore de réponse sur {$probe} (DNS en cours de propagation ?).");

        $this->url = $url;
        $started = time();
        Tunnel::write($url, $full, $started, $app);
        $this->newLine();
        $this->line('  LOOKIA utilise maintenant cette adresse pour les médias publics'.($full ? ' et les retours OAuth.' : '.'));
        if ($app) {
            @file_put_contents(base_path('../LOOKIA-URL-PUBLIQUE.txt'), $url.PHP_EOL);
            $this->newLine();
            $this->info("  >>> LOOKIA est en ligne : {$url}");
            $this->line('  Adresse à partager (copiée dans LOOKIA-URL-PUBLIQUE.txt). Elle change à chaque lancement.');
        }
        if (config('services.social.public_media_url') && config('services.social.public_media_url') !== $url) {
            $this->warn('  PUBLIC_MEDIA_URL est défini dans .env : cette valeur reste prioritaire. Videz-la pour utiliser le tunnel.');
        }
        if ($full) {
            $this->line('  URI de redirection OAuth à déclarer (valables tant que ce tunnel tourne) :');
            foreach (['facebook', 'instagram', 'tiktok'] as $p) {
                $this->line("    {$url}/api/social/oauth/{$p}/callback");
            }
        }
        $this->warn('Laissez cette fenêtre ouverte pendant les publications. Ctrl+C pour arrêter.');

        if (function_exists('sapi_windows_set_ctrl_handler')) {
            sapi_windows_set_ctrl_handler(function () {
                $this->shutdown();
                exit(0);
            });
        } elseif (function_exists('pcntl_signal')) {
            pcntl_async_signals(true);
            pcntl_signal(SIGINT, function () {
                $this->shutdown();
                exit(0);
            });
        }
        register_shutdown_function(fn () => $this->shutdown());

        $beat = 0;
        while (proc_get_status($tunnel['proc'])['running']) {
            usleep(500000);
            if (++$beat % 10 === 0) {
                Tunnel::write($url, $full, $started, $app); // battement de cœur (toutes les 5 s)
            }
        }
        $this->error('Le tunnel s\'est arrêté (journal : '.$tunnel['log'].').');
        $this->shutdown();

        return self::FAILURE;
    }

    private function findCloudflared(): ?string
    {
        foreach (array_filter([env('CLOUDFLARED_PATH'), 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe']) as $p) {
            if (is_file($p)) {
                return $p;
            }
        }
        $which = trim((string) @shell_exec(PHP_OS_FAMILY === 'Windows' ? 'where cloudflared 2>NUL' : 'command -v cloudflared'));

        return $which !== '' ? strtok($which, "\r\n") : null;
    }

    private function spawn(string $name, array $cmd): array
    {
        // Journaux dans des fichiers : sous Windows les tubes ne peuvent pas être lus sans bloquer,
        // et un tube jamais vidé finirait par figer le processus.
        $log = storage_path("logs/tunnel-{$name}.log");
        @file_put_contents($log, '');
        $proc = proc_open($cmd, [0 => ['pipe', 'r'], 1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']], $pipes, base_path());
        if (! is_resource($proc)) {
            throw new \RuntimeException("Impossible de lancer {$name}.");
        }

        return $this->procs[$name] = ['proc' => $proc, 'log' => $log];
    }

    private function waitForUrl(string $log, int $seconds): ?string
    {
        $end = time() + $seconds;
        while (time() < $end) {
            if (preg_match('#https://[a-z0-9-]+\.trycloudflare\.com#', (string) @file_get_contents($log), $m)) {
                return $m[0];
            }
            usleep(200000);
        }

        return null;
    }

    /** URL d'une image publique existante (preuve que les médias sont accessibles). */
    private function probeUrl(string $base): string
    {
        $file = collect(Storage::disk('public')->allFiles())->first(fn ($f) => preg_match('/\.(jpe?g|png|webp)$/i', $f));

        return $file ? "{$base}/storage/{$file}" : "{$base}/health";
    }

    private function shutdown(): void
    {
        if ($this->url) {
            Tunnel::clear();
            $this->url = null;
        }
        foreach ($this->procs as $p) {
            @proc_terminate($p['proc']);
        }
        if (PHP_OS_FAMILY === 'Windows') {
            foreach ($this->procs as $p) {
                $pid = proc_get_status($p['proc'])['pid'] ?? null;
                if ($pid) {
                    @exec("taskkill /F /T /PID {$pid} 2>NUL");
                }
            }
        }
        $this->procs = [];
    }
}
