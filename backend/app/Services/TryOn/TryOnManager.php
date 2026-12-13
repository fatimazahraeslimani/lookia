<?php

namespace App\Services\TryOn;

/**
 * Sélection du fournisseur IA configuré. Aucun fournisseur simulé :
 * sans clé d'API, l'essayage est indisponible (et l'interface l'indique).
 */
class TryOnManager
{
    public const DRIVERS = ['fashn', 'replicate', 'huggingface', 'wearo'];

    public static function provider(): ?TryOnProvider
    {
        return match (true) {
            ! self::status()['configured'] => null,
            config('services.tryon.driver') === 'wearo' => new WearoTryOnProvider,
            config('services.tryon.driver') === 'replicate' => new ReplicateTryOnProvider,
            config('services.tryon.driver') === 'huggingface' => new HuggingFaceTryOnProvider,
            default => new FashnTryOnProvider,
        };
    }

    /** État de configuration (sans jamais exposer de secret). */
    public static function status(): array
    {
        $driver = config('services.tryon.driver', 'fashn');
        $missing = match ($driver) {
            'fashn' => array_keys(array_filter(['FASHN_API_KEY' => ! config('services.tryon.fashn_key')])),
            'wearo' => array_keys(array_filter(['WEARO_API_KEY' => ! config('services.tryon.wearo_key')])),
            'replicate' => array_keys(array_filter(['REPLICATE_API_TOKEN' => ! config('services.tryon.replicate_token'),
                'REPLICATE_TRYON_VERSION' => ! config('services.tryon.replicate_version')])),
            'huggingface' => array_keys(array_filter(['HF_TRYON_SPACE_URL' => ! config('services.tryon.hf_space_url')])),
            default => ['TRYON_DRIVER (fashn | replicate | huggingface | wearo)'],
        };
        $labels = ['wearo' => (new WearoTryOnProvider)->label(), 'fashn' => 'FASHN AI · '.config('services.tryon.fashn_model'), 'replicate' => 'Replicate · IDM-VTON',
            'huggingface' => (new HuggingFaceTryOnProvider)->label()];

        return ['configured' => in_array($driver, self::DRIVERS, true) && ! $missing, 'driver' => $driver,
            'label' => $labels[$driver] ?? $driver, 'missing' => $missing];
    }
}
