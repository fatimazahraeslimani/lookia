<?php

namespace App\Services\AI;

use App\Models\BrandKit;
use App\Models\Product;
use Illuminate\Support\Str;

/**
 * Contenu marketing Instagram généré par IA : accroches, titres visuels, légendes, hashtags, CTA,
 * diapositives de carrousel et descriptions de fonds (prompts image). Toutes les informations sont
 * optionnelles : l'IA complète ce qui manque à partir de l'image (si le modèle la comprend) et du contexte.
 */
class MarketingCopyService
{
    public const LANGUAGES = ['fr' => 'French', 'en' => 'English', 'ar' => 'Arabic (Modern Standard, simple)', 'darija' => 'Moroccan Darija written in Latin letters'];

    public function __construct(private AiTextService $ai = new AiTextService) {}

    /**
     * @param  array{format?: string, language?: string, slides_count?: int, offer?: string, price?: string, audience?: string, tone?: string, notes?: string, product_name?: string, cta?: string}  $brief
     */
    public function generate(array $brief, ?Product $product, ?BrandKit $brand, ?string $imageJpeg, string $shop, string $currency): array
    {
        $format = $brief['format'] ?? 'post';
        $lang = self::LANGUAGES[$brief['language'] ?? 'fr'] ?? 'French';
        $slides = $format === 'carousel' ? max(3, min(8, (int) ($brief['slides_count'] ?? 5))) : 1;

        $facts = array_filter([
            'Shop name' => $brand?->brand_name ?: $shop,
            'Instagram handle' => $brand?->handle ? '@'.ltrim($brand->handle, '@') : null,
            'Brand tone' => $brief['tone'] ?? $brand?->tone,
            'Product name' => ($brief['product_name'] ?? null) ?: $product?->name,
            'Product category' => $product?->category?->name,
            'Product description' => $product?->description ? Str::limit(strip_tags($product->description), 400) : null,
            'Price' => ($brief['price'] ?? null) ?: ($product ? rtrim(rtrim(number_format((float) $product->sale_price, 2, '.', ' '), '0'), '.')." {$currency}" : null),
            'Current offer / promotion' => $brief['offer'] ?? null,
            'Target audience' => $brief['audience'] ?? null,
            'Preferred call to action' => $brief['cta'] ?? null,
            'Extra notes from the merchant' => $brief['notes'] ?? null,
        ], fn ($v) => $v !== null && $v !== '');
        $context = collect($facts)->map(fn ($v, $k) => "- {$k}: {$v}")->implode("\n");
        $vision = $imageJpeg && AiTextService::vision();

        $system = 'You are a senior fashion social-media copywriter and art director for Instagram ads. '
            .'You write short, punchy, natural copy (no clichés overload, no invented facts such as fake discounts, fake prices or fake reviews). '
            .'If an offer or price is not provided, do not invent one. Reply with ONE valid JSON object only, no markdown.';
        $user = "Create Instagram marketing content for a fashion product.\n"
            ."Format: {$format}".($format === 'carousel' ? " ({$slides} slides)" : '')."\n"
            ."Language for ALL texts (except background_prompts): {$lang}\n"
            .($context ? "Known information (everything else is unknown, complete it plausibly but without inventing prices/offers):\n{$context}\n" : '')
            .($vision ? "The attached image shows the product (possibly worn by a model). Describe what you see accurately.\n"
                : (($brief['product_name'] ?? null) || $product ? '' : "IMPORTANT: you cannot see the image and the product type is unknown. Never name a specific garment type, material, color or pattern (no 'coat', 'wool', 'leather', 'red'...). Refer to it generically (e.g. 'this piece', 'this look', 'the new collection') and focus on style, confidence, occasion and the shop.\n"))
            ."\nReturn exactly this JSON structure:\n"
            .'{"product_summary":"what the product is, 1 sentence",'
            .'"hooks":["5 scroll-stopping first lines, max 12 words each"],'
            .'"headlines":["4 very short visual headlines for the image, max 5 words each"],'
            .'"sublines":["4 short supporting lines for the image, max 10 words each"],'
            .'"captions":["3 complete Instagram captions (80-160 words) in different styles: storytelling, benefits-focused, short & catchy; use line breaks and a few relevant emojis; end with the call to action"],'
            .'"hashtags":["20 relevant hashtags mixing broad, niche and local, without spaces, each starting with #"],'
            .'"ctas":["4 short calls to action, max 4 words each"],'
            .'"badge":"short badge text for the visual, e.g. NEW, -20% only if an offer was given, or empty string",'
            .'"slides":[{"kind":"cover|benefit|detail|offer|cta","title":"max 6 words","body":"max 22 words"}],'
            .'"background_prompts":["3 English prompts describing an EMPTY professional photo background/scene (no people, no product, no text) that matches the product style, e.g. luxury boutique interior with marble podium, soft daylight"],'
            .'"alt_text":"accessible description of the visual, 1 sentence",'
            .'"palette":["3 hex colors that would suit this product and brand"]}'
            ."\nThe slides array must contain exactly {$slides} item(s)".($format === 'carousel' ? ': first a cover, then benefits/details, an offer slide only if an offer was given, and a final call-to-action slide.' : ' (the cover).');

        $r = $this->ai->json([['role' => 'system', 'content' => $system], ['role' => 'user', 'content' => $user]],
            $vision ? ['data:image/jpeg;base64,'.base64_encode($imageJpeg)] : []);

        return self::normalize($r['data'], $slides) + ['meta' => ['provider' => $r['provider'], 'model' => $r['model'],
            'vision' => $r['vision'], 'generic' => ! $r['vision'] && ! ($brief['product_name'] ?? null) && ! $product, 'language' => $brief['language'] ?? 'fr', 'generated_at' => now()->toIso8601String()]];
    }

    /**
     * Contenu de secours quand aucune IA ne répond : textes simples construits à partir des données connues
     * (produit, prix, offre, boutique), en français, signalés comme tels (meta.source = templates).
     */
    public static function fallback(array $brief, ?Product $product, ?BrandKit $brand, string $shop, string $currency): array
    {
        $format = $brief['format'] ?? 'post';
        $slides = $format === 'carousel' ? max(3, min(8, (int) ($brief['slides_count'] ?? 5))) : 1;
        $name = ($brief['product_name'] ?? null) ?: ($product?->name ?? 'Nouvelle collection');
        $shopName = $brand?->brand_name ?: $shop;
        $price = ($brief['price'] ?? null) ?: ($product ? rtrim(rtrim(number_format((float) $product->sale_price, 2, ',', ' '), '0'), ',')." {$currency}" : null);
        $offer = $brief['offer'] ?? null;
        $cta = ($brief['cta'] ?? null) ?: 'Commandez en message privé';
        $tags = collect(['mode', 'style', 'tendance', 'nouveaute', 'maroc', Str::slug($shopName, ''), $product ? Str::slug($product->name, '') : null,
            $product?->category ? Str::slug($product->category->name, '') : null])->filter()->unique()->map(fn ($t) => '#'.$t)->values()->all();
        $line = fn (array $parts) => implode("\n\n", array_filter($parts));

        $d = [
            'product_summary' => $name,
            'hooks' => ["Nouveau chez {$shopName} ✨", "{$name} : le coup de cœur de la semaine", 'Votre prochaine tenue préférée est arrivée'],
            'headlines' => [$name, 'Nouveauté', 'À découvrir', 'Coup de cœur'],
            'sublines' => array_values(array_filter([$offer, $price ? "À partir de {$price}" : null, "Disponible chez {$shopName}", 'Pièces en quantité limitée'])),
            'captions' => [
                $line(["✨ {$name} vient d'arriver chez {$shopName}.", 'Une pièce pensée pour vous accompagner au quotidien comme pour les grandes occasions.', $offer, $price ? "Prix : {$price}" : null, "👉 {$cta}."]),
                $line(["{$name}", '✔️ Coupe soignée', '✔️ Confortable à porter', '✔️ Facile à assortir', $offer, "👉 {$cta}."]),
                $line(["Coup de cœur assuré 💛 {$name} est disponible chez {$shopName}.", "👉 {$cta}."]),
            ],
            'hashtags' => $tags,
            'ctas' => [$cta, 'Écrivez-nous', 'Passez en boutique', 'Réservez la vôtre'],
            'badge' => $offer ? mb_substr($offer, 0, 20) : 'NOUVEAU',
            'slides' => [],
            'background_prompts' => ['minimalist premium fashion boutique interior, soft natural light, warm beige tones, empty, photorealistic'],
            'alt_text' => "{$name}, {$shopName}",
            'palette' => [],
        ];

        return self::normalize($d, $slides) + ['meta' => ['provider' => 'templates', 'model' => null, 'vision' => false, 'generic' => false,
            'source' => 'templates', 'language' => 'fr', 'generated_at' => now()->toIso8601String()]];
    }

    /** Nettoie et borne la réponse de l'IA (types, longueurs, hashtags valides). */
    public static function normalize(array $d, int $slides): array
    {
        $list = fn ($v, int $max, int $len) => collect(is_array($v) ? $v : (is_string($v) ? [$v] : []))
            ->map(fn ($s) => is_scalar($s) ? trim(preg_replace('/[ \t]+/', ' ', (string) $s)) : '')
            ->filter()->unique()->take($max)->map(fn ($s) => mb_substr($s, 0, $len))->values()->all();

        $tags = collect(is_array($d['hashtags'] ?? null) ? $d['hashtags'] : preg_split('/[\s,]+/', (string) ($d['hashtags'] ?? '')))
            ->map(fn ($t) => '#'.preg_replace('/[^\p{L}\p{N}_]/u', '', ltrim((string) $t, '#')))
            ->filter(fn ($t) => mb_strlen($t) > 2)->unique(fn ($t) => mb_strtolower($t))->take(30)->values()->all();

        $kinds = ['cover', 'benefit', 'detail', 'offer', 'cta'];
        $slideList = collect(is_array($d['slides'] ?? null) ? $d['slides'] : [])->filter(fn ($s) => is_array($s))->map(fn ($s) => [
            'kind' => in_array($s['kind'] ?? '', $kinds, true) ? $s['kind'] : 'benefit',
            'title' => mb_substr(trim((string) ($s['title'] ?? '')), 0, 80),
            'body' => mb_substr(trim((string) ($s['body'] ?? '')), 0, 220),
        ])->values()->take($slides)->all();

        $palette = collect(is_array($d['palette'] ?? null) ? $d['palette'] : [])->filter(fn ($c) => is_string($c) && preg_match('/^#[0-9a-f]{6}$/i', $c))->take(3)->values()->all();

        $out = [
            'product_summary' => mb_substr(trim((string) ($d['product_summary'] ?? '')), 0, 300),
            'hooks' => $list($d['hooks'] ?? [], 5, 140),
            'headlines' => $list($d['headlines'] ?? [], 4, 60),
            'sublines' => $list($d['sublines'] ?? [], 4, 120),
            'captions' => $list($d['captions'] ?? [], 3, 2000),
            'hashtags' => $tags,
            'ctas' => $list($d['ctas'] ?? [], 4, 40),
            'badge' => mb_substr(trim((string) ($d['badge'] ?? '')), 0, 20),
            'slides' => $slideList,
            'background_prompts' => $list($d['background_prompts'] ?? [], 3, 400),
            'alt_text' => mb_substr(trim((string) ($d['alt_text'] ?? '')), 0, 300),
            'palette' => $palette,
        ];
        if (! $out['captions'] || ! $out['headlines']) {
            throw new AiException('Réponse IA incomplète (légendes ou titres manquants). Réessayez.');
        }
        // Diapositives manquantes complétées avec les titres/sous-titres générés
        for ($i = count($out['slides']); $i < $slides; $i++) {
            $out['slides'][] = ['kind' => $i === 0 ? 'cover' : ($i === $slides - 1 ? 'cta' : 'benefit'),
                'title' => $out['headlines'][$i % count($out['headlines'])], 'body' => $out['sublines'][$i % max(1, count($out['sublines']))] ?? ''];
        }
        // Structure du carrousel : couverture en premier, appel à l'action en dernier uniquement
        foreach ($out['slides'] as $i => &$sl) {
            $last = $i === count($out['slides']) - 1;
            $sl['kind'] = match (true) {
                $i === 0 => 'cover',
                $last && $slides > 1 => 'cta',
                in_array($sl['kind'], ['cover', 'cta'], true) => 'benefit',
                default => $sl['kind'],
            };
        }
        unset($sl);
        if (! $out['background_prompts']) {
            $out['background_prompts'] = ['minimalist premium fashion studio backdrop, soft natural light, seamless beige paper, empty, photorealistic'];
        }

        return $out;
    }
}
