<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias(['role' => \App\Http\Middleware\EnsureRole::class]);
        // Relais de confiance : par défaut le proxy local (Vite / tunnel Cloudflare sur cette machine).
        // Dans Docker et Kubernetes, le Nginx du frontend relaie les appels : TRUSTED_PROXIES=* (réseau interne).
        // Laravel lit alors l'IP réelle du visiteur (limites de débit) et le schéma HTTPS public.
        $proxies = trim((string) env('TRUSTED_PROXIES', ''));
        $middleware->trustProxies(at: match ($proxies) {
            '' => ['127.0.0.1', '::1'],
            '*' => '*',
            default => array_map('trim', explode(',', $proxies)),
        });
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
        // Élément supprimé ou d'une autre boutique : message clair au lieu de « No query results for model … »
        $exceptions->render(function (\Symfony\Component\HttpKernel\Exception\NotFoundHttpException $e, Request $request) {
            if (($request->is('api/*') || $request->expectsJson()) && $e->getPrevious() instanceof \Illuminate\Database\Eloquent\ModelNotFoundException) {
                return response()->json(['message' => 'Élément introuvable : il a peut-être été supprimé.'], 404);
            }
        });
    })->create();
