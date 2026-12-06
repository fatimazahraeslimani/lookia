<?php

namespace App\Services\Social;

/**
 * Lecture des en-têtes MP4 / MOV (format ISO BMFF) sans ffmpeg : durée, largeur et hauteur de la piste vidéo
 * (rotation des téléphones prise en compte). Le fichier n'est jamais décodé.
 * - MP4 classique : durée lue dans mvhd (ou mdhd de la piste vidéo).
 * - MP4 fragmenté (export web, Pexels, certains téléphones) : mvhd vaut 0 ; la durée est la somme des durées
 *   d'échantillons des fragments (moof/traf/trun, valeurs par défaut de tfhd ou trex).
 */
class Mp4Probe
{
    /** @return array{duration: float, width: int, height: int}|null */
    public static function probe(string $file): ?array
    {
        $fh = @fopen($file, 'rb');
        if (! $fh) {
            return null;
        }
        try {
            $size = filesize($file);
            $top = iterator_to_array(self::boxes($fh, 0, $size), false);
            if (! $top || ! in_array($top[0][0], ['ftyp', 'wide', 'free', 'moov', 'mdat', 'skip'], true)) {
                return null;
            }
            $moov = collect($top)->firstWhere(0, 'moov');
            if (! $moov) {
                return null;
            }
            $movieDuration = null;
            $video = null; // ['id', 'w', 'h', 'scale', 'duration']
            $trex = [];
            foreach (self::boxes($fh, $moov[1], $moov[2]) as [$type, $start, $end]) {
                if ($type === 'mvhd') {
                    $movieDuration = self::mvhd($fh, $start);
                } elseif ($type === 'trak' && ! $video) {
                    $t = self::trak($fh, $start, $end);
                    if ($t['video'] && $t['dims']) {
                        $video = $t;
                    }
                } elseif ($type === 'mvex') {
                    foreach (self::boxes($fh, $start, $end) as [$t2, $s2]) {
                        if ($t2 === 'trex') {
                            fseek($fh, $s2 + 4);
                            $v = unpack('Nid/Ndesc/Ndur', fread($fh, 12));
                            $trex[$v['id']] = $v['dur'];
                        }
                    }
                }
            }
            if (! $video) {
                return null;
            }

            $duration = $movieDuration ?: null;
            $fragments = collect($top)->contains(fn ($b) => $b[0] === 'moof');
            if ((! $duration || $duration < 0.05) && $fragments && $video['scale'] > 0) {
                $ticks = 0;
                foreach ($top as [$type, $start, $end]) {
                    if ($type === 'moof') {
                        $ticks += self::fragmentTicks($fh, $start, $end, $video['id'], $trex[$video['id']] ?? 0);
                    }
                }
                $duration = $ticks / $video['scale'];
            }
            if (! $duration && $video['scale'] > 0 && $video['duration'] > 0) {
                $duration = $video['duration'] / $video['scale'];
            }
            if (! $duration) {
                return null;
            }
            [$w, $h] = $video['dims'];

            return ['duration' => round($duration, 2), 'width' => $w, 'height' => $h];
        } finally {
            fclose($fh);
        }
    }

    /** Boîtes enfants entre $start et $end : [type, début du contenu, fin]. */
    private static function boxes($fh, int $start, int $end): \Generator
    {
        $pos = $start;
        while ($pos + 8 <= $end) {
            fseek($fh, $pos);
            $h = fread($fh, 8);
            if (strlen($h) < 8) {
                return;
            }
            $len = unpack('N', substr($h, 0, 4))[1];
            $type = substr($h, 4, 4);
            $header = 8;
            if ($len === 1) {
                $len = unpack('J', fread($fh, 8))[1];
                $header = 16;
            } elseif ($len === 0) {
                $len = $end - $pos;
            }
            if ($len < $header) {
                return;
            }
            yield [$type, $pos + $header, min($pos + $len, $end)];
            $pos += $len;
        }
    }

    private static function mvhd($fh, int $start): ?float
    {
        fseek($fh, $start);
        $version = ord(fread($fh, 4)[0]);
        if ($version === 1) {
            fread($fh, 16);
            $scale = unpack('N', fread($fh, 4))[1];
            $duration = unpack('J', fread($fh, 8))[1];
        } else {
            fread($fh, 8);
            $scale = unpack('N', fread($fh, 4))[1];
            $duration = unpack('N', fread($fh, 4))[1];
        }

        return $scale > 0 ? $duration / $scale : null;
    }

    /** Piste : identifiant, vidéo ?, dimensions affichées, échelle de temps et durée (mdhd). */
    private static function trak($fh, int $start, int $end): array
    {
        $out = ['id' => 0, 'video' => false, 'dims' => null, 'scale' => 0, 'duration' => 0];
        foreach (self::boxes($fh, $start, $end) as [$type, $s, $e]) {
            if ($type === 'tkhd') {
                [$out['id'], $out['dims']] = self::tkhd($fh, $s);
            } elseif ($type === 'mdia') {
                foreach (self::boxes($fh, $s, $e) as [$t2, $s2]) {
                    if ($t2 === 'hdlr') {
                        fseek($fh, $s2 + 8);
                        $out['video'] = fread($fh, 4) === 'vide';
                    } elseif ($t2 === 'mdhd') {
                        fseek($fh, $s2);
                        $v = ord(fread($fh, 4)[0]);
                        if ($v === 1) {
                            fread($fh, 16);
                            $out['scale'] = unpack('N', fread($fh, 4))[1];
                            $out['duration'] = unpack('J', fread($fh, 8))[1];
                        } else {
                            fread($fh, 8);
                            $out['scale'] = unpack('N', fread($fh, 4))[1];
                            $out['duration'] = unpack('N', fread($fh, 4))[1];
                        }
                    }
                }
            }
        }

        return $out;
    }

    private static function tkhd($fh, int $start): array
    {
        fseek($fh, $start);
        $version = ord(fread($fh, 1));
        fseek($fh, $start + ($version === 1 ? 20 : 12));
        $id = unpack('N', fread($fh, 4))[1];
        $matrixAt = $start + ($version === 1 ? 52 : 40);
        fseek($fh, $matrixAt);
        $m = unpack('Na/Nb', fread($fh, 8));
        fseek($fh, $matrixAt + 36);
        $wh = unpack('Nw/Nh', fread($fh, 8));
        $w = $wh['w'] >> 16;
        $h = $wh['h'] >> 16;
        if (! $w || ! $h) {
            return [$id, null];
        }
        // Rotation de 90° / 270° (vidéo filmée en portrait) : b ≠ 0 dans la matrice
        $b = $m['b'] >= 0x80000000 ? $m['b'] - 0x100000000 : $m['b'];

        return [$id, $b !== 0 ? [$h, $w] : [$w, $h]];
    }

    /** Somme des durées d'échantillons d'un fragment (moof) pour la piste donnée. */
    private static function fragmentTicks($fh, int $start, int $end, int $trackId, int $trexDuration): int
    {
        $ticks = 0;
        foreach (self::boxes($fh, $start, $end) as [$type, $s, $e]) {
            if ($type !== 'traf') {
                continue;
            }
            $default = $trexDuration;
            $mine = false;
            foreach (self::boxes($fh, $s, $e) as [$t2, $s2, $e2]) {
                if ($t2 === 'tfhd') {
                    fseek($fh, $s2);
                    $flags = unpack('N', fread($fh, 4))[1] & 0xFFFFFF;
                    $mine = unpack('N', fread($fh, 4))[1] === $trackId;
                    $skip = ($flags & 0x1 ? 8 : 0) + ($flags & 0x2 ? 4 : 0);
                    if ($flags & 0x8) {
                        fseek($fh, $s2 + 8 + $skip);
                        $default = unpack('N', fread($fh, 4))[1];
                    }
                } elseif ($t2 === 'trun' && $mine) {
                    fseek($fh, $s2);
                    $flags = unpack('N', fread($fh, 4))[1] & 0xFFFFFF;
                    $count = unpack('N', fread($fh, 4))[1];
                    $pos = $s2 + 8 + ($flags & 0x1 ? 4 : 0) + ($flags & 0x4 ? 4 : 0);
                    if (! ($flags & 0x100)) {
                        $ticks += $count * $default;

                        continue;
                    }
                    $per = 4 * (1 + ($flags & 0x200 ? 1 : 0) + ($flags & 0x400 ? 1 : 0) + ($flags & 0x800 ? 1 : 0));
                    $count = min($count, intdiv(max(0, $e2 - $pos), $per));
                    fseek($fh, $pos);
                    $data = fread($fh, $count * $per);
                    for ($i = 0; $i < $count; $i++) {
                        $ticks += unpack('N', substr($data, $i * $per, 4))[1];
                    }
                }
            }
        }

        return $ticks;
    }
}
