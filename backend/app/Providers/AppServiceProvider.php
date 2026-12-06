<?php

namespace App\Providers;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void {}

    public function boot(): void
    {
        // Lien de réinitialisation pointant vers l'application React.
        ResetPassword::createUrlUsing(fn ($user, string $token) => rtrim(config('app.frontend_url'), '/')
            .'/reinitialiser-mot-de-passe?token='.$token.'&email='.urlencode($user->email));

        // Tunnel HTTPS local actif (php artisan lookia:tunnel) : adresse publique des médias / OAuth
        \App\Services\Tunnel::apply();
    }
}
