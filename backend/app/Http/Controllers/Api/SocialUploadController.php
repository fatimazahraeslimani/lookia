<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ImageTools;
use App\Services\Social\Mp4Probe;
use App\Services\Social\PlatformRules;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Envoi de médias pour les publications (images et vidéos), par morceaux de 5 Mo : les vidéos de plusieurs
 * centaines de Mo passent quelle que soit la limite d'envoi de PHP. Le type réel du fichier est contrôlé (finfo),
 * les images sont converties en JPEG (format exigé par Instagram), les vidéos sont analysées (durée, dimensions).
 */
class SocialUploadController extends Controller
{
    public const CHUNK = 5 * 1024 * 1024;

    private const TYPES = ['image/jpeg' => 'image', 'image/png' => 'image', 'image/webp' => 'image',
        'video/mp4' => 'video', 'video/quicktime' => 'video'];

    private function dir(int $mid): string
    {
        return "uploads/{$mid}";
    }

    private function session(Request $r, string $id): array
    {
        abort_unless(preg_match('/^[A-Za-z0-9]{32}$/', $id), 404);
        $mid = $r->user()->merchantId();
        $file = $this->dir($mid)."/{$id}.json";
        abort_unless(Storage::disk('local')->exists($file), 404, 'Envoi introuvable ou expiré : recommencez.');

        return json_decode(Storage::disk('local')->get($file), true) + ['id' => $id, 'mid' => $mid];
    }

    public function init(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:200',
            'size' => 'required|integer|min:1',
            'type' => 'required|string|in:'.implode(',', array_keys(self::TYPES)),
        ], ['type.in' => 'Format non accepté : images JPEG, PNG ou WebP, vidéos MP4 ou MOV.']);
        $kind = self::TYPES[$data['type']];
        $maxMb = $kind === 'video' ? PlatformRules::videoMaxMb() : 20;
        abort_if($data['size'] > $maxMb * 1_000_000, 422, ($kind === 'video' ? 'Vidéo' : 'Image')." trop lourde : {$maxMb} Mo au maximum.");

        $id = Str::random(32);
        $mid = $request->user()->merchantId();
        Storage::disk('local')->put($this->dir($mid)."/{$id}.json", json_encode(['name' => $data['name'], 'size' => (int) $data['size'],
            'type' => $data['type'], 'kind' => $kind, 'next' => 0, 'received' => 0, 'created' => time()]));
        Storage::disk('local')->put($this->dir($mid)."/{$id}.part", '');

        return response()->json(['id' => $id, 'chunk_size' => self::CHUNK], 201);
    }

    public function chunk(Request $request, string $id)
    {
        $s = $this->session($request, $id);
        $request->validate(['index' => 'required|integer|min:0', 'chunk' => 'required|file|max:'.(int) (self::CHUNK / 1024 + 64)]);
        abort_unless((int) $request->index === $s['next'], 409, 'Morceau inattendu : l\'envoi va reprendre.');
        $bytes = file_get_contents($request->file('chunk')->getRealPath());
        abort_if($s['received'] + strlen($bytes) > $s['size'], 422, 'Le fichier envoyé est plus grand qu\'annoncé.');

        file_put_contents(Storage::disk('local')->path($this->dir($s['mid'])."/{$id}.part"), $bytes, FILE_APPEND | LOCK_EX);
        $s['next']++;
        $s['received'] += strlen($bytes);
        Storage::disk('local')->put($this->dir($s['mid'])."/{$id}.json", json_encode(array_diff_key($s, ['id' => 1, 'mid' => 1])));

        return ['received' => $s['received'], 'size' => $s['size']];
    }

    public function complete(Request $request, string $id)
    {
        $s = $this->session($request, $id);
        $local = Storage::disk('local');
        $part = $local->path($this->dir($s['mid'])."/{$id}.part");
        $cleanup = fn () => $local->delete([$this->dir($s['mid'])."/{$id}.part", $this->dir($s['mid'])."/{$id}.json"]);
        abort_unless($s['received'] === $s['size'], 422, 'Envoi incomplet : recommencez.');

        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($part) ?: '';
        $kind = self::TYPES[$mime] ?? null;
        if ($kind !== $s['kind']) {
            $cleanup();
            abort(422, 'Le contenu du fichier ne correspond pas à son format : images JPEG, PNG ou WebP, vidéos MP4 ou MOV.');
        }

        $disk = Storage::disk('public');
        if ($kind === 'image') {
            $dims = @getimagesize($part);
            if (! $dims || $dims[0] < 320 || $dims[1] < 320) {
                $cleanup();
                abort(422, 'Image trop petite ou illisible : 320 × 320 pixels au minimum.');
            }
            $path = "publications/{$s['mid']}/".Str::uuid().'.jpg';
            // 1920 px au plus (Instagram réduit lui-même au-delà de 1440 px de large), JPEG
            $disk->put($path, ImageTools::normalizedJpeg($part, 1920, 92));
            $cleanup();
            [$w, $h] = ImageTools::dimensions($disk->path($path)) ?? [$dims[0], $dims[1]];

            return response()->json(['kind' => 'image', 'path' => $path, 'url' => asset("storage/{$path}"), 'width' => $w, 'height' => $h], 201);
        }

        $probe = Mp4Probe::probe($part);
        if (! $probe) {
            $cleanup();
            abort(422, 'Vidéo illisible : formats acceptés MP4 ou MOV (H.264 conseillé).');
        }
        $path = "publications/{$s['mid']}/".Str::uuid().($mime === 'video/quicktime' ? '.mov' : '.mp4');
        $disk->makeDirectory(dirname($path));
        rename($part, $disk->path($path));
        $cleanup();

        return response()->json(['kind' => 'video', 'path' => $path, 'url' => asset("storage/{$path}"), 'size' => $s['size'], 'mime' => $mime] + $probe, 201);
    }

    /** Planificateur : supprime les envois inachevés de plus de 24 h. */
    public static function purge(): int
    {
        $local = Storage::disk('local');
        $n = 0;
        foreach ($local->allFiles('uploads') as $file) {
            if ($local->lastModified($file) < time() - 86400) {
                $local->delete($file);
                $n++;
            }
        }

        return $n;
    }
}
