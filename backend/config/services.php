<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],


    // Essayage virtuel IA (aucun mode simulé) : fashn (recommandé, usage commercial) ou replicate
    'tryon' => [
        'driver' => env('TRYON_DRIVER') ?: 'fashn',
        'timeout' => (int) env('TRYON_TIMEOUT', 300),
        'max_input_px' => (int) env('TRYON_MAX_INPUT_PX', 1536),
        'fashn_key' => env('FASHN_API_KEY'),
        'wearo_key' => env('WEARO_API_KEY'),
        'wearo_base' => env('WEARO_BASE_URL') ?: 'https://api.wearo.io/functions/v1/tryon-api',
        'fashn_model' => env('FASHN_MODEL') ?: 'tryon-v1.6',
        'fashn_base' => env('FASHN_BASE_URL') ?: 'https://api.fashn.ai/v1',
        // Gratuit : Space Hugging Face yisol/IDM-VTON (quota GPU limité, licence non commerciale)
        'hf_space_url' => env('HF_TRYON_SPACE_URL') ?: 'https://yisol-idm-vton.hf.space',
        'hf_token' => env('HF_TOKEN'),
        // Secours gratuit sans quota ZeroGPU (Kolors Virtual Try-On) ; « none » pour le désactiver
        'hf_fallback_url' => env('HF_TRYON_FALLBACK_URL', 'https://kwai-kolors-kolors-virtual-try-on.hf.space'),
        'replicate_token' => env('REPLICATE_API_TOKEN'),
        // cuuupid/idm-vton (licence CC BY-NC-SA 4.0 : non commerciale)
        'replicate_version' => env('REPLICATE_TRYON_VERSION') ?: '0513734a452173b8173e907e3a59d19a36266e55b48528559432bd21c7d7e985',
    ],

    // AI Instagram Studio : texte (accroches, légendes, hashtags…) et images (fonds), fournisseurs gratuits
    'ai' => [
        'text_driver' => env('AI_TEXT_DRIVER') ?: 'pollinations',   // pollinations | gemini | groq | openrouter | huggingface
        'text_key' => env('AI_TEXT_API_KEY'),
        'text_model' => env('AI_TEXT_MODEL'),
        'text_vision' => env('AI_TEXT_VISION'),                      // force la lecture d'image (true/false), sinon selon le fournisseur
        'text_fallback' => env('AI_TEXT_FALLBACK', 'pollinations'),  // vide = pas de repli
        'text_timeout' => (int) env('AI_TEXT_TIMEOUT', 90),
        'image_driver' => env('AI_IMAGE_DRIVER') ?: 'pollinations', // pollinations | cloudflare | huggingface
        'image_timeout' => (int) env('AI_IMAGE_TIMEOUT', 180),
        'pollinations_key' => env('POLLINATIONS_API_KEY'),
        'cloudflare_account' => env('CLOUDFLARE_ACCOUNT_ID'),
        'cloudflare_token' => env('CLOUDFLARE_API_TOKEN'),
        'hf_image_space' => env('HF_IMAGE_SPACE_URL') ?: 'https://black-forest-labs-flux-1-schnell.hf.space',
    ],

    // Base publique des médias (Instagram et TikTok téléchargent l'image depuis cette URL).
    // Vide = APP_URL. En local : URL d'un tunnel HTTPS (cloudflared, ngrok) vers php artisan serve.
    'social' => [
        'public_media_url' => env('PUBLIC_MEDIA_URL'),
        // Taille maximale d'une vidéo envoyée pour publication (Mo) ; Instagram : 300 Mo pour un Reel, 100 Mo en story
        'video_max_mb' => (int) env('SOCIAL_VIDEO_MAX_MB', 250),
        // Attente courte d'un conteneur Instagram (photos) avant de laisser le suivi en arrière-plan finir
        'ig_wait_seconds' => (int) env('SOCIAL_IG_WAIT_SECONDS', 20),
    ],

    // Facebook Login (Pages Facebook + comptes Instagram liés à une Page)
    'meta' => [
        'app_id' => env('META_APP_ID'),
        'app_secret' => env('META_APP_SECRET'),
        'graph_version' => env('META_GRAPH_VERSION', 'v27.0'),
        // false : Pages Facebook seules (l'application Meta n'a pas les autorisations Instagram)
        'instagram' => filter_var(env('META_INSTAGRAM', true), FILTER_VALIDATE_BOOL),
    ],

    // Instagram API avec connexion Instagram (comptes professionnels sans Page Facebook)
    'instagram' => [
        'app_id' => env('INSTAGRAM_APP_ID'),
        'app_secret' => env('INSTAGRAM_APP_SECRET'),
        'graph_version' => env('INSTAGRAM_GRAPH_VERSION', env('META_GRAPH_VERSION', 'v27.0')),
    ],

    // TikTok Login Kit + Content Posting API (photos)
    'tiktok' => [
        'client_key' => env('TIKTOK_CLIENT_KEY'),
        'client_secret' => env('TIKTOK_CLIENT_SECRET'),
    ],

    // Point de terminaison Prometheus (GET /api/metrics). Vide = accès libre (réseau interne Docker / Kubernetes).
    'metrics' => [
        'token' => env('METRICS_TOKEN', ''),
    ],

];
