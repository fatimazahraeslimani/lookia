<?php

/**
 * Serveur de médias publics pour le tunnel HTTPS (php artisan lookia:tunnel).
 * Expose UNIQUEMENT les images de storage/app/public sous /storage/… (lecture seule) :
 * l'API, les fichiers privés (photos de personnes) et le code ne sont jamais accessibles.
 */
$root = realpath(__DIR__.'/../storage/app/public');
$uri = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));

if ($uri === '/' || $uri === '/health') {
    header('Content-Type: text/plain; charset=utf-8');
    echo 'LOOKIA media OK';

    return true;
}
$types = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
if (! in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)
    || str_contains($uri, '..')
    || ! preg_match('#^/storage/((?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+\.(jpe?g|png|webp))$#i', $uri, $m)) {
    http_response_code(404);
    echo 'Not found';

    return true;
}
$file = realpath($root.'/'.$m[1]);
if (! $root || ! $file || ! str_starts_with($file, $root.DIRECTORY_SEPARATOR) || ! is_file($file)) {
    http_response_code(404);
    echo 'Not found';

    return true;
}
header('Content-Type: '.$types[strtolower($m[2])]);
header('Content-Length: '.filesize($file));
header('Cache-Control: public, max-age=3600');
header('X-Content-Type-Options: nosniff');
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    readfile($file);
}

return true;
