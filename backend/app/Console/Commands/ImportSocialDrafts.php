<?php

namespace App\Console\Commands;

use App\Models\Publication;
use App\Models\Role;
use App\Models\User;
use App\Services\ImageTools;
use App\Services\Social\Mp4Probe;
use App\Services\Social\PlatformRules;
use App\Services\Social\PublicationService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Loads a prepared content calendar (docs/social/posts.json) into a shop as DRAFTS.
 * Nothing is scheduled or published: the merchant reads each draft in « Publications » and decides.
 * Running it twice is safe: a draft whose text already exists in the shop is skipped.
 */
class ImportSocialDrafts extends Command
{
    protected $signature = 'lookia:import-drafts {email : E-mail du compte commerçant} {--file= : Calendrier JSON (docs/social/posts.json par défaut)}';

    protected $description = 'Importer un calendrier de publications en brouillons (rien n\'est publié)';

    public function handle(): int
    {
        $user = User::where('email', $this->argument('email'))->first();
        if (! $user || (int) $user->role_id !== Role::idFor(Role::MERCHANT)) {
            $this->error('Aucun compte commerçant avec cet e-mail : créez d\'abord la boutique dans LOOKIA.');

            return self::FAILURE;
        }
        $file = $this->option('file') ?: base_path('../docs/social/posts.json');
        $posts = is_file($file) ? (json_decode((string) file_get_contents($file), true)['posts'] ?? null) : null;
        if (! is_array($posts)) {
            $this->error("Calendrier introuvable ou illisible : {$file}");

            return self::FAILURE;
        }

        $mid = $user->merchantId();
        $failed = 0;
        foreach ($posts as $post) {
            if (Publication::withoutGlobalScopes()->where('merchant_id', $mid)->where('caption', $post['caption'])->exists()) {
                $this->line("{$post['id']} : déjà présent.");

                continue;
            }
            try {
                $pub = $this->draft($post, dirname($file), $mid);
            } catch (\RuntimeException $e) {
                $this->error("{$post['id']} : {$e->getMessage()}");
                $failed++;

                continue;
            }
            $this->info("{$post['id']} : brouillon créé.");
            foreach ($pub->platforms as $p) {
                foreach (PlatformRules::problems($pub, $p) as $problem) {
                    $this->warn('  '.PublicationService::NAMES[$p]." : {$problem}");
                }
            }
        }

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    private function draft(array $post, string $dir, int $mid): Publication
    {
        $images = array_map(fn ($i) => "{$dir}/visuels/{$post['id']}-".($i + 1).'.jpg', array_keys($post['slides']));
        $video = isset($post['video']) ? "{$dir}/../../{$post['video']}" : null;
        foreach (array_filter([...$images, $video]) as $f) {
            if (! is_file($f)) {
                throw new \RuntimeException('fichier manquant : '.basename($f));
            }
        }

        $disk = Storage::disk('public');
        $name = fn (string $ext) => "publications/{$mid}/".Str::uuid().".{$ext}";
        $paths = array_map(function ($f) use ($disk, $name) {
            $to = $name('jpg');
            $disk->put($to, ImageTools::normalizedJpeg($f, 1920, 92));

            return $to;
        }, $images);

        $pub = new Publication(['content_type' => $post['type'], 'status' => 'draft', 'platforms' => $post['platforms'],
            'caption' => $post['caption'], 'hashtags' => $post['hashtags'], 'ai_generated' => false]);
        $pub->merchant_id = $mid;
        if ($video) {
            $to = $name('mp4');
            $disk->put($to, fopen($video, 'rb'));
            $probe = Mp4Probe::probe($disk->path($to)) ?? throw new \RuntimeException('vidéo illisible.');
            $pub->fill(['video_path' => $to, 'cover_path' => $paths[0], 'video_meta' => $probe + ['size' => $disk->size($to)]]);
        } else {
            $pub->fill(['image_path' => $paths[0], 'media_paths' => count($paths) > 1 ? $paths : null]);
        }
        $pub->save();

        return $pub;
    }
}
