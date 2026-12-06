# syntax=docker/dockerfile:1.7
# Image du backend LOOKIA (API Laravel 13, PHP 8.3, Apache).
# Cibles :
#   docker build --target test -t lookia-backend-test .   -> image de tests (PHPUnit + dépendances de dev)
#   docker build -t lookia-backend .                      -> image de production (cible par défaut)
# La même image sert à l'API (Apache), à la file d'attente (queue:work) et au planificateur (schedule:work).

ARG PHP_VERSION=8.3

# ---------- Base : PHP + extensions utilisées par l'application ----------
FROM php:${PHP_VERSION}-apache AS base

# gd (images try-on / studio), exif (orientation des photos), zip, intl, pdo_mysql (MariaDB/MySQL), opcache, bcmath
RUN apt-get update \
 && apt-get install -y --no-install-recommends libjpeg62-turbo-dev libpng-dev libwebp-dev libfreetype-dev \
        libzip-dev libicu-dev unzip curl \
 && docker-php-ext-configure gd --with-jpeg --with-webp --with-freetype \
 && docker-php-ext-install -j"$(nproc)" gd exif zip intl pdo_mysql opcache bcmath \
 && rm -rf /var/lib/apt/lists/*

COPY docker/php.ini /usr/local/etc/php/conf.d/lookia.ini
COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf
# Apache écoute sur 8080 pour tourner sans les droits root (utilisateur www-data)
RUN a2enmod rewrite headers \
 && sed -i 's/^Listen 80$/Listen 8080/' /etc/apache2/ports.conf \
 && chown -R www-data:www-data /var/run/apache2 /var/lock/apache2 /var/log/apache2

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /var/www/html

# ---------- Dépendances PHP de production (couche mise en cache tant que composer.lock ne change pas) ----------
FROM base AS vendor
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --no-progress --prefer-dist --no-scripts --no-autoloader

# ---------- Tests : dépendances de dev + PCOV pour la couverture de code ----------
FROM base AS test
RUN pecl install pcov && docker-php-ext-enable pcov
COPY composer.json composer.lock ./
RUN composer install --no-interaction --no-progress --prefer-dist --no-scripts --no-autoloader
COPY . .
RUN composer dump-autoload --optimize \
 && cp .env.example .env \
 && php artisan key:generate --force \
 && mkdir -p /reports
# Lancement : docker run lookia-backend-test (les rapports JUnit / couverture vont dans /reports)
CMD ["php", "artisan", "test", "--log-junit=/reports/phpunit-junit.xml", "--coverage-cobertura=/reports/phpunit-coverage.xml", "--coverage-text"]

# ---------- Production ----------
FROM base AS production
ARG APP_VERSION=dev
ENV APP_ENV=production \
    APP_DEBUG=false \
    APP_VERSION=${APP_VERSION} \
    LOG_CHANNEL=stderr \
    TRUSTED_PROXIES=*

COPY --from=vendor /var/www/html/vendor ./vendor
COPY . .
RUN composer dump-autoload --optimize --no-dev \
 && rm -f /usr/bin/composer \
 && mkdir -p storage/app/public storage/app/private storage/framework/cache/data storage/framework/sessions \
        storage/framework/views storage/logs bootstrap/cache \
 && chown -R www-data:www-data storage bootstrap/cache \
 && ln -s /var/www/html/storage/app/public public/storage

COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/lookia-entrypoint

USER www-data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8080/up || exit 1

ENTRYPOINT ["lookia-entrypoint"]
CMD ["apache2-foreground"]
