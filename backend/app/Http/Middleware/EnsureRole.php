<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/** Usage : ->middleware('role:admin,merchant') */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles)
    {
        $user = $request->user();
        if (! $user || ! $user->is_active) {
            return response()->json(['message' => 'Compte inactif ou non connecté.'], 401);
        }
        if ($roles && ! $user->hasRole(...$roles)) {
            return response()->json(['message' => 'Accès refusé pour votre rôle.'], 403);
        }

        return $next($request);
    }
}
