<?php

/*
 * French validation messages (APP_LOCALE=fr). Covers every rule used by LOOKIA's controllers.
 * :attribute is replaced by the readable field name listed in 'attributes' below.
 */
return [
    'accepted' => 'Le champ :attribute doit être accepté.',
    'after' => 'Le champ :attribute doit être une date postérieure au :date.',
    'array' => 'Le champ :attribute doit être une liste.',
    'boolean' => 'Le champ :attribute doit être vrai ou faux.',
    'confirmed' => 'La confirmation du champ :attribute ne correspond pas.',
    'current_password' => 'Le mot de passe est incorrect.',
    'date' => 'Le champ :attribute n\'est pas une date valide.',
    'dimensions' => 'Les dimensions de l\'image :attribute ne sont pas valides.',
    'email' => 'Le champ :attribute doit être une adresse e-mail valide.',
    'exists' => 'La valeur sélectionnée pour :attribute est invalide.',
    'file' => 'Le champ :attribute doit être un fichier.',
    'image' => 'Le champ :attribute doit être une image.',
    'in' => 'La valeur sélectionnée pour :attribute est invalide.',
    'integer' => 'Le champ :attribute doit être un nombre entier.',
    'max' => [
        'array' => 'Le champ :attribute ne peut pas contenir plus de :max éléments.',
        'file' => 'Le fichier :attribute ne doit pas dépasser :max Ko.',
        'numeric' => 'Le champ :attribute ne doit pas dépasser :max.',
        'string' => 'Le champ :attribute ne doit pas dépasser :max caractères.',
    ],
    'mimes' => 'Le fichier :attribute doit être de type : :values.',
    'min' => [
        'array' => 'Le champ :attribute doit contenir au moins :min éléments.',
        'file' => 'Le fichier :attribute doit faire au moins :min Ko.',
        'numeric' => 'Le champ :attribute doit être supérieur ou égal à :min.',
        'string' => 'Le champ :attribute doit contenir au moins :min caractères.',
    ],
    'numeric' => 'Le champ :attribute doit être un nombre.',
    'password' => [
        'letters' => 'Le champ :attribute doit contenir au moins une lettre.',
        'mixed' => 'Le champ :attribute doit contenir au moins une majuscule et une minuscule.',
        'numbers' => 'Le champ :attribute doit contenir au moins un chiffre.',
        'symbols' => 'Le champ :attribute doit contenir au moins un symbole.',
        'uncompromised' => 'Ce :attribute est apparu dans une fuite de données. Choisissez-en un autre.',
    ],
    'regex' => 'Le format du champ :attribute est invalide.',
    'required' => 'Le champ :attribute est obligatoire.',
    'required_if' => 'Le champ :attribute est obligatoire quand :other vaut :value.',
    'required_without' => 'Le champ :attribute est obligatoire quand :values n\'est pas renseigné.',
    'string' => 'Le champ :attribute doit être un texte.',
    'unique' => 'Cette valeur de :attribute est déjà utilisée.',
    'uploaded' => 'Le fichier :attribute n\'a pas pu être envoyé.',
    'url' => 'Le champ :attribute doit être une URL valide.',

    'custom' => [],

    'attributes' => [
        'name' => 'nom', 'email' => 'adresse e-mail', 'password' => 'mot de passe', 'current_password' => 'mot de passe actuel',
        'phone' => 'téléphone', 'shop_name' => 'nom de la boutique', 'address' => 'adresse', 'description' => 'description',
        'sku' => 'référence (SKU)', 'category_id' => 'catégorie', 'supplier_id' => 'fournisseur', 'customer_id' => 'client',
        'purchase_price' => 'prix d\'achat', 'sale_price' => 'prix de vente', 'quantity' => 'quantité', 'min_threshold' => 'seuil minimal',
        'unit_price' => 'prix unitaire', 'unit_cost' => 'coût unitaire', 'items' => 'articles', 'reason' => 'motif', 'type' => 'type',
        'images' => 'images', 'image' => 'image', 'photo' => 'photo', 'garment' => 'vêtement', 'avatar' => 'photo de profil',
        'caption' => 'légende', 'hashtags' => 'hashtags', 'platforms' => 'plateformes', 'scheduled_at' => 'date de programmation',
        'contact_name' => 'nom du contact', 'consent' => 'consentement', 'role_id' => 'rôle', 'currency' => 'devise', 'timezone' => 'fuseau horaire',
        'title' => 'titre', 'format' => 'format', 'logo' => 'logo', 'font' => 'police', 'handle' => 'compte Instagram', 'brand_name' => 'nom de la marque',
        'prompt' => 'description du fond', 'cutout' => 'détourage', 'files' => 'fichiers', 'access_token' => 'jeton d\'accès',
        'platform_name' => 'nom de la plateforme', 'support_email' => 'e-mail du support', 'token' => 'jeton',
    ],
];
