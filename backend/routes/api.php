<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\MetricsController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\PublicationController;
use App\Http\Controllers\Api\PublicController;
use App\Http\Controllers\Api\PurchaseController;
use App\Http\Controllers\Api\SaleController;
use App\Http\Controllers\Api\SocialAccountController;
use App\Http\Controllers\Api\SocialUploadController;
use App\Http\Controllers\Api\StockMovementController;
use App\Http\Controllers\Api\StudioController;
use App\Http\Controllers\Api\SupplierController;
use App\Http\Controllers\Api\TeamController;
use App\Http\Controllers\Api\TryOnController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    try {
        DB::select('select 1');
        $db = 'ok';
    } catch (\Throwable) {
        $db = 'indisponible';
    }

    return ['app' => 'LOOKIA', 'status' => 'ok', 'database' => $db];
});

// Métriques Prometheus (lues par Prometheus, affichées dans Grafana)
Route::get('/metrics', MetricsController::class)->middleware('throttle:120,1');

// ---- Authentification (public)
Route::prefix('auth')->middleware('throttle:20,1')->group(function () {
    Route::post('register', [AuthController::class, 'register']);
    Route::post('login', [AuthController::class, 'login']);
    Route::post('forgot-password', [AuthController::class, 'forgot']);
    Route::post('reset-password', [AuthController::class, 'reset']);
});
Route::get('social/meta/callback', [SocialAccountController::class, 'metaCallback']); // compatibilité
Route::get('social/oauth/{provider}/callback', [SocialAccountController::class, 'callback'])->middleware('throttle:30,1');

// ---- Page d'accueil publique
Route::prefix('public')->middleware('throttle:60,1')->group(function () {
    Route::get('showcase', [PublicController::class, 'showcase']);
    Route::get('platform', [PublicController::class, 'platform']);
});

Route::middleware(['auth:sanctum', 'role'])->group(function () {
    Route::get('auth/me', [AuthController::class, 'me']);
    Route::post('auth/logout', [AuthController::class, 'logout']);
    Route::post('profile', [ProfileController::class, 'update']);
    Route::put('profile/password', [ProfileController::class, 'password']);

    // ---- Commerçant + gestionnaire de stock
    Route::middleware('role:merchant,stock_manager')->group(function () {
        Route::get('dashboard', [DashboardController::class, 'index']);
        Route::get('categories', [CategoryController::class, 'index']);
        Route::get('suppliers', [SupplierController::class, 'index']);
        Route::apiResource('products', ProductController::class)->except('destroy');
        Route::delete('products/{product}/images/{image}', [ProductController::class, 'destroyImage']);
        Route::get('stock/movements', [StockMovementController::class, 'index']);
        Route::post('stock/movements', [StockMovementController::class, 'store']);
        Route::get('stock/alerts', [StockMovementController::class, 'alerts']);
        Route::get('notifications', [NotificationController::class, 'index']);
        Route::post('notifications/read-all', [NotificationController::class, 'readAll']);
        Route::patch('notifications/{notification}/read', [NotificationController::class, 'read']);
        Route::delete('notifications/{notification}', [NotificationController::class, 'destroy']);
    });

    // ---- Commerçant uniquement
    Route::middleware('role:merchant')->group(function () {
        Route::apiResource('categories', CategoryController::class)->except(['index', 'show']);
        Route::apiResource('suppliers', SupplierController::class)->except('index');
        Route::delete('products/{product}', [ProductController::class, 'destroy']);
        Route::patch('products/{product}/archive', [ProductController::class, 'archive']);
        Route::apiResource('customers', CustomerController::class);

        Route::get('sales', [SaleController::class, 'index']);
        Route::post('sales', [SaleController::class, 'store']);
        Route::get('sales/{sale}', [SaleController::class, 'show']);
        Route::patch('sales/{sale}/status', [SaleController::class, 'updateStatus']);
        Route::post('sales/{sale}/cancel', [SaleController::class, 'cancel']);
        Route::post('sales/{sale}/payments', [SaleController::class, 'addPayment']);
        Route::post('sales/{sale}/returns', [SaleController::class, 'storeReturn']);

        Route::get('purchases', [PurchaseController::class, 'index']);
        Route::post('purchases', [PurchaseController::class, 'store']);
        Route::get('purchases/{purchase}', [PurchaseController::class, 'show']);
        Route::post('purchases/{purchase}/receive', [PurchaseController::class, 'receive']);
        Route::post('purchases/{purchase}/cancel', [PurchaseController::class, 'cancel']);

        Route::prefix('tryon')->group(function () {
            Route::get('config', [TryOnController::class, 'config']);
            Route::get('personal', [TryOnController::class, 'personalIndex']);
            Route::post('personal', [TryOnController::class, 'personalStore']);
            Route::get('personal/{personalImage}/file', [TryOnController::class, 'personalFile']);
            Route::delete('personal/{personalImage}', [TryOnController::class, 'personalDestroy']);
            Route::get('generations', [TryOnController::class, 'index']);
            Route::post('generations', [TryOnController::class, 'store'])->middleware('throttle:10,1');
            Route::get('generations/{generation}', [TryOnController::class, 'show']);
            Route::post('generations/{generation}/retry', [TryOnController::class, 'retry'])->middleware('throttle:10,1');
            Route::patch('generations/{generation}/format', [TryOnController::class, 'reformat'])->middleware('throttle:60,1');
            Route::get('generations/{generation}/download', [TryOnController::class, 'download']);
            Route::delete('generations/{generation}', [TryOnController::class, 'destroy']);
        });

        // ---- AI Instagram Studio
        Route::prefix('studio')->group(function () {
            Route::get('config', [StudioController::class, 'config']);
            Route::get('brand', [StudioController::class, 'brandShow']);
            Route::post('brand', [StudioController::class, 'brandUpdate']);
            Route::get('brand/{kind}', [StudioController::class, 'brandFile'])->whereIn('kind', ['logo', 'font']);
            Route::get('sources', [StudioController::class, 'sources']);
            Route::get('projects', [StudioController::class, 'index']);
            Route::post('projects', [StudioController::class, 'store'])->middleware('throttle:20,1');
            Route::get('projects/{project}', [StudioController::class, 'show']);
            Route::put('projects/{project}', [StudioController::class, 'update']);
            Route::delete('projects/{project}', [StudioController::class, 'destroy']);
            Route::post('projects/{project}/duplicate', [StudioController::class, 'duplicate']);
            Route::post('projects/{project}/copy', [StudioController::class, 'generateCopy'])->middleware('throttle:8,1');
            Route::post('projects/{project}/backgrounds', [StudioController::class, 'backgrounds'])->middleware('throttle:8,1');
            Route::post('projects/{project}/backgrounds/{asset}/retry', [StudioController::class, 'retryBackground'])->middleware('throttle:8,1');
            Route::delete('projects/{project}/backgrounds/{asset}', [StudioController::class, 'destroyAsset']);
            Route::post('projects/{project}/cutout', [StudioController::class, 'cutout']);
            Route::delete('projects/{project}/cutout', [StudioController::class, 'destroyCutout']);
            Route::post('projects/{project}/exports', [StudioController::class, 'exports']);
            Route::post('projects/{project}/publication', [StudioController::class, 'publication']);
            Route::get('projects/{project}/media/{key}', [StudioController::class, 'media'])->where('key', '[a-z0-9-]+');
        });

        Route::get('social/rules', [SocialAccountController::class, 'rules']);
        Route::post('social/oauth/complete', [SocialAccountController::class, 'complete'])->middleware('throttle:20,1');
        Route::post('social/uploads', [SocialUploadController::class, 'init'])->middleware('throttle:60,1');
        Route::post('social/uploads/{id}/chunks', [SocialUploadController::class, 'chunk'])->middleware('throttle:600,1');
        Route::post('social/uploads/{id}/complete', [SocialUploadController::class, 'complete'])->middleware('throttle:60,1');
        Route::get('publications/summary', [PublicationController::class, 'summary']);
        Route::get('publications/sources', [PublicationController::class, 'sources']);
        Route::post('publications/{publication}/duplicate', [PublicationController::class, 'duplicate']);
        Route::get('publications/{publication}/media/{index}', [PublicationController::class, 'download'])->whereNumber('index');
        Route::get('social/accounts', [SocialAccountController::class, 'index']);
        Route::post('social/accounts', [SocialAccountController::class, 'store']);
        Route::post('social/accounts/{socialAccount}/check', [SocialAccountController::class, 'check'])->middleware('throttle:20,1');
        Route::get('social/accounts/{socialAccount}/tiktok-creator', [SocialAccountController::class, 'tiktokCreator'])->middleware('throttle:20,1');
        Route::delete('social/accounts/{socialAccount}', [SocialAccountController::class, 'destroy']);
        Route::get('social/oauth/{provider}/redirect', [SocialAccountController::class, 'redirect']);
        Route::get('social/meta/redirect', [SocialAccountController::class, 'metaRedirect']);
        Route::post('publications/{publication}/sync', [PublicationController::class, 'sync']);
        Route::post('publications/suggest', [PublicationController::class, 'suggest'])->middleware('throttle:10,1');
        Route::apiResource('publications', PublicationController::class);
        Route::post('publications/{publication}/publish', [PublicationController::class, 'publishNow']);
        Route::post('publications/{publication}/mark-published', [PublicationController::class, 'markPublished']);
        Route::post('publications/{publication}/refresh-stats', [PublicationController::class, 'refreshStats']);

        Route::get('stats', [DashboardController::class, 'stats']);
        Route::apiResource('team', TeamController::class)->parameters(['team' => 'user'])->except('show');
    });

    // ---- Administrateur
    Route::middleware('role:admin')->prefix('admin')->group(function () {
        Route::get('stats', [AdminController::class, 'stats']);
        Route::get('users', [AdminController::class, 'users']);
        Route::patch('users/{user}', [AdminController::class, 'updateUser']);
        Route::get('roles', [AdminController::class, 'roles']);
        Route::get('integrations', [AdminController::class, 'integrations']);
        Route::get('settings', [AdminController::class, 'settings']);
        Route::put('settings', [AdminController::class, 'saveSettings']);
    });
});
