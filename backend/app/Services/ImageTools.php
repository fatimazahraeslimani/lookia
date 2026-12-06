<?php

namespace App\Services;

/**
 * Traitements d'image (GD) : redressement EXIF, redimensionnement, conversion JPEG
 * et mise au format réseaux sociaux. Ne modifie jamais le contenu de l'image
 * (pas de montage) : la mise au format ajoute uniquement un fond (flou ou uni) autour.
 */
class ImageTools
{
    /** Charge un fichier image, applique l'orientation EXIF et limite la plus grande dimension. */
    public static function load(string $path, ?int $maxPx = null): \GdImage
    {
        $img = @imagecreatefromstring((string) @file_get_contents($path));
        if (! $img) {
            throw new \RuntimeException('Image illisible ou format non supporté : '.basename($path));
        }
        $img = self::orient($img, $path);

        return $maxPx ? self::limit($img, $maxPx) : $img;
    }

    public static function fromBinary(string $binary): \GdImage
    {
        $img = @imagecreatefromstring($binary);
        if (! $img) {
            throw new \RuntimeException('Le fournisseur IA a renvoyé une image illisible.');
        }

        return $img;
    }

    /** JPEG encodé (fond blanc sous la transparence). */
    public static function jpeg(\GdImage $img, int $quality = 92): string
    {
        $w = imagesx($img);
        $h = imagesy($img);
        $flat = imagecreatetruecolor($w, $h);
        imagefill($flat, 0, 0, imagecolorallocate($flat, 255, 255, 255));
        imagecopy($flat, $img, 0, 0, 0, 0, $w, $h);
        ob_start();
        imagejpeg($flat, null, $quality);

        return (string) ob_get_clean();
    }

    public static function dataUri(string $jpegBinary): string
    {
        return 'data:image/jpeg;base64,'.base64_encode($jpegBinary);
    }

    /** Fichier image -> JPEG normalisé (orientation, taille max). */
    public static function normalizedJpeg(string $path, int $maxPx, int $quality = 92): string
    {
        return self::jpeg(self::load($path, $maxPx), $quality);
    }

    /** Dimensions de sortie fixes des formats réseaux sociaux (largeur × hauteur, px). */
    public const TARGETS = ['square' => [1080, 1080], 'portrait' => [1080, 1350], 'vertical' => [1080, 1920], 'landscape' => [1920, 1080]];

    public const FILLS = ['blur', 'solid'];

    /**
     * Met l'image au format demandé par post-traitement, sans jamais recadrer ni déformer le sujet :
     * l'image entière est placée au centre (mise à l'échelle "contain") et l'espace libre est comblé
     * par un fond flou issu de l'image ("blur") ou par sa couleur dominante de bord ("solid").
     *
     * - Formats fixes (TARGETS) : sortie exacte 1080×1080, 1080×1350, 1080×1920 ou 1920×1080.
     * - "original" : rapport largeur/hauteur de la photo importée ($sourceRatio), à la résolution native.
     */
    public static function render(\GdImage $img, string $format, string $fill = 'blur', ?float $sourceRatio = null): \GdImage
    {
        $sw = imagesx($img);
        $sh = imagesy($img);
        $fill = in_array($fill, self::FILLS, true) ? $fill : 'blur';

        if (isset(self::TARGETS[$format])) {
            [$w, $h] = self::TARGETS[$format];
        } elseif ($format === 'original' && $sourceRatio > 0 && abs($sw / $sh - $sourceRatio) >= 0.01) {
            // Agrandit le côté nécessaire, sans réduire l'image générée
            [$w, $h] = $sw / $sh > $sourceRatio
                ? [$sw, (int) round($sw / $sourceRatio)]
                : [(int) round($sh * $sourceRatio), $sh];
        } else {
            return $img;
        }

        $scale = min($w / $sw, $h / $sh);
        $dw = max(1, (int) round($sw * $scale));
        $dh = max(1, (int) round($sh * $scale));

        $canvas = $fill === 'solid' ? self::solidCanvas($img, $w, $h) : self::blurCanvas($img, $w, $h);
        imagecopyresampled($canvas, $img, intdiv($w - $dw, 2), intdiv($h - $dh, 2), 0, 0, $dw, $dh, $sw, $sh);

        return $canvas;
    }

    /** Ancienne API conservée : format réseau social sur fond flou. */
    public static function fitToFormat(\GdImage $img, string $format): \GdImage
    {
        return self::render($img, $format, 'blur');
    }

    /** Fond : image agrandie en "cover", réduite, floutée puis légèrement assombrie. */
    private static function blurCanvas(\GdImage $img, int $w, int $h): \GdImage
    {
        $sw = imagesx($img);
        $sh = imagesy($img);
        $scale = max($w / $sw, $h / $sh);
        $cw = $w / $scale;
        $ch = $h / $scale;
        $small = imagecreatetruecolor(max(1, intdiv($w, 16)), max(1, intdiv($h, 16)));
        imagecopyresampled($small, $img, 0, 0, (int) (($sw - $cw) / 2), (int) (($sh - $ch) / 2),
            imagesx($small), imagesy($small), max(1, (int) $cw), max(1, (int) $ch));
        for ($i = 0; $i < 6; $i++) {
            imagefilter($small, IMG_FILTER_GAUSSIAN_BLUR);
        }
        $canvas = imagecreatetruecolor($w, $h);
        imagecopyresampled($canvas, $small, 0, 0, 0, 0, $w, $h, imagesx($small), imagesy($small));
        imagefilter($canvas, IMG_FILTER_BRIGHTNESS, -18);

        return $canvas;
    }

    /** Fond uni : couleur moyenne des bords de l'image, pour un raccord naturel avec l'arrière-plan. */
    private static function solidCanvas(\GdImage $img, int $w, int $h): \GdImage
    {
        [$r, $g, $b] = self::edgeColor($img);
        $canvas = imagecreatetruecolor($w, $h);
        imagefill($canvas, 0, 0, imagecolorallocate($canvas, $r, $g, $b));

        return $canvas;
    }

    /** @return array{int,int,int} */
    public static function edgeColor(\GdImage $img): array
    {
        $sw = imagesx($img);
        $sh = imagesy($img);
        $points = [];
        $steps = 24;
        for ($i = 0; $i <= $steps; $i++) {
            $x = (int) min($sw - 1, round($i * ($sw - 1) / $steps));
            $y = (int) min($sh - 1, round($i * ($sh - 1) / $steps));
            array_push($points, [$x, 0], [$x, $sh - 1], [0, $y], [$sw - 1, $y]);
        }
        $sum = [0, 0, 0];
        foreach ($points as [$x, $y]) {
            $c = imagecolorsforindex($img, imagecolorat($img, $x, $y));
            $sum[0] += $c['red'];
            $sum[1] += $c['green'];
            $sum[2] += $c['blue'];
        }
        $n = count($points);

        return [(int) round($sum[0] / $n), (int) round($sum[1] / $n), (int) round($sum[2] / $n)];
    }

    /** Dimensions [largeur, hauteur] d'un fichier image, après orientation EXIF. */
    public static function dimensions(string $path): ?array
    {
        $info = @getimagesize($path);
        if (! $info) {
            return null;
        }
        $o = function_exists('exif_read_data') ? (int) (@exif_read_data($path)['Orientation'] ?? 1) : 1;

        return in_array($o, [6, 8], true) ? [$info[1], $info[0]] : [$info[0], $info[1]];
    }

    private static function limit(\GdImage $img, int $maxPx): \GdImage
    {
        $w = imagesx($img);
        $h = imagesy($img);
        if (max($w, $h) <= $maxPx) {
            return $img;
        }
        $r = $maxPx / max($w, $h);

        return imagescale($img, (int) round($w * $r), (int) round($h * $r), IMG_BICUBIC) ?: $img;
    }

    private static function orient(\GdImage $img, string $path): \GdImage
    {
        if (! function_exists('exif_read_data')) {
            return $img;
        }
        $o = (int) (@exif_read_data($path)['Orientation'] ?? 1);

        return match ($o) {
            3 => imagerotate($img, 180, 0),
            6 => imagerotate($img, -90, 0),
            8 => imagerotate($img, 90, 0),
            default => $img,
        };
    }
}
