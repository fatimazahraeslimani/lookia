<?php

use Illuminate\Support\Facades\Route;

// The backend is an API only (routes/api.php). Opening its address in a browser
// sends people to the React application instead of a blank Laravel page.
Route::get('/', fn () => redirect()->away(config('app.frontend_url')));
