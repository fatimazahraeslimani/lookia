<?php

namespace App\Services;

use App\Models\BrandKit;
use App\Models\Product;
use App\Services\AI\AiException;
use App\Services\AI\AiTextService;
use App\Services\AI\MarketingCopyService;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Suggestion de légendes et de hashtags pour une publication.
 * 1. IA réelle (MarketingCopyService : Pollinations sans clé, Gemini, Groq…), avec l'image si le modèle la comprend ;
 * 2. si tous les fournisseurs IA sont indisponibles : modèles de phrases remplis avec les vraies données du produit,
 *    signalés comme tels à l'utilisateur (source = templates).
 */
class CaptionService
{
    private const TEMPLATES = [
        'Nouveauté chez {shop} : {name} ✨ {desc} Disponible dès maintenant à {price}.',
        '{name}, le style qui fait la différence. {desc} Commandez-le à {price} !',
        'Coup de cœur de la semaine 💜 {name}. {desc} Seulement {price}.',
    ];

    public function __construct(private MarketingCopyService $copy = new MarketingCopyService) {}

    public function suggest(?Product $product, string $shop, string $currency, ?string $imagePath = null, ?BrandKit $brand = null): array
    {
        try {
            $image = $imagePath && AiTextService::vision() && is_file($imagePath) ? ImageTools::normalizedJpeg($imagePath, 768, 85) : null;
            $c = $this->copy->generate(['format' => 'post', 'language' => $brand?->language ?: 'fr'], $product, $brand, $image, $shop, $currency);

            return ['captions' => $c['captions'], 'hooks' => $c['hooks'], 'hashtags' => implode(' ', $c['hashtags']),
                'source' => 'ai', 'provider' => $c['meta']['provider'], 'model' => $c['meta']['model']];
        } catch (AiException $e) {
            Log::warning('Suggestion IA indisponible : '.$e->getMessage());

            return $this->templates($product, $shop, $currency) + ['source' => 'templates',
                'notice' => 'La rédaction IA est momentanément indisponible : voici des propositions préparées à partir des informations du produit.'];
        }
    }

    private function templates(?Product $product, string $shop, string $currency): array
    {
        $name = $product?->name ?? 'notre nouvelle collection';
        $desc = $product?->description ? Str::limit(strip_tags($product->description), 110) : '';
        $price = $product ? number_format($product->sale_price, 2, ',', ' ')." {$currency}" : 'un prix doux';

        $captions = array_map(fn ($t) => trim(preg_replace('/\s+/', ' ', strtr($t, [
            '{shop}' => $shop, '{name}' => $name, '{desc}' => $desc, '{price}' => $price,
        ]))), self::TEMPLATES);

        $tags = ['mode', 'style', 'tendance', 'shopping', 'ootd', 'nouveaute', Str::slug($shop, '')];
        if ($product) {
            $tags[] = Str::slug($product->name, '');
            if ($product->category) {
                $tags[] = Str::slug($product->category->name, '');
            }
        }

        return ['captions' => $captions, 'hooks' => [], 'hashtags' => collect($tags)->filter()->unique()->map(fn ($t) => '#'.$t)->implode(' ')];
    }
}
