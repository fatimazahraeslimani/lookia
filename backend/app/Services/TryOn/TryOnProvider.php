<?php

namespace App\Services\TryOn;

use App\Models\GeneratedImage;

/**
 * Contrat d'un fournisseur d'essayage virtuel IA réel.
 * Pour ajouter un service, implémenter cette interface et l'enregistrer dans TryOnManager.
 */
interface TryOnProvider
{
    /** Identifiant technique (enregistré sur chaque génération). */
    public function name(): string;

    /** Libellé affiché (modèle utilisé). */
    public function label(): string;

    /**
     * Lance la génération et attend le résultat.
     *
     * @param  string  $personJpeg  photo de la personne (JPEG normalisé)
     * @param  string  $garmentJpeg  photo du vêtement (JPEG normalisé)
     * @return string contenu binaire de l'image générée
     *
     * @throws TryOnException erreur explicite (affichée à l'utilisateur)
     */
    public function generate(GeneratedImage $job, string $personJpeg, string $garmentJpeg): string;
}
