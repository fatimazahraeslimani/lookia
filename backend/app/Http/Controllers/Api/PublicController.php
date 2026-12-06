<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Setting;
use App\Services\Social\OAuthService;
use App\Services\TryOn\TryOnManager;

/** Données publiques de la page d'accueil (aucune donnée privée, aucun secret). */
class PublicController extends Controller
{
    /**
     * Vitrine : produits réels des boutiques ayant explicitement accepté d'apparaître
     * sur la page d'accueil (Paramètres > Vitrine LOOKIA).
     */
    public function showcase()
    {
        $items = Product::withoutGlobalScopes()
            ->with(['mainImage', 'category' => fn ($q) => $q->withoutGlobalScopes(), 'merchant:id,shop_name,currency'])
            ->where('is_archived', false)
            ->whereHas('mainImage')
            ->whereHas('merchant', fn ($q) => $q->where('showcase_opt_in', true)->where('is_active', true))
            ->latest('updated_at')->limit(12)->get();

        return ['products' => $items->map(fn ($p) => [
            'id' => $p->id, 'name' => $p->name, 'category' => $p->category?->name,
            'price' => $p->sale_price, 'currency' => $p->merchant?->currency ?: 'DH',
            'shop' => $p->merchant?->shop_name, 'image_url' => $p->image_url,
        ])];
    }

    /** Disponibilité réelle des fonctionnalités (affichage honnête sur la page d'accueil). */
    public function platform()
    {
        $tryon = TryOnManager::status();

        return [
            'name' => Setting::get('platform_name', 'LOOKIA'),
            'registrations_open' => Setting::get('registrations_open', '1') !== '0',
            'tryon' => ['available' => $tryon['configured'], 'provider' => $tryon['configured'] ? $tryon['label'] : null],
            'social' => OAuthService::configured(),
        ];
    }
}
