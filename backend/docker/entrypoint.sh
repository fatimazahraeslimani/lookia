#!/bin/sh
# Démarrage d'un conteneur backend LOOKIA (API, file d'attente ou planificateur).
# Le schéma de la base est géré par Liquibase (conteneur / Job « liquibase ») : pas de « migrate » ici.
set -e

if [ -z "$APP_KEY" ]; then
  echo "ERREUR : APP_KEY est vide. Générez-la avec : php artisan key:generate --show" >&2
  exit 1
fi

# Le volume de stockage peut être vide au premier lancement
mkdir -p storage/app/public storage/app/private storage/framework/cache/data storage/framework/sessions \
         storage/framework/views storage/logs

# Lien public/storage -> storage/app/public (créé dans l'image ; recréé ici si besoin)
[ -L public/storage ] || php artisan storage:link --no-interaction >/dev/null || true

# Caches de production (configuration lue depuis les variables d'environnement)
php artisan config:cache --no-interaction >/dev/null
php artisan route:cache --no-interaction >/dev/null
php artisan event:cache --no-interaction >/dev/null

# Rôles, réglages et compte administrateur (idempotent). Activé sur le conteneur API seulement.
if [ "${RUN_SEED:-false}" = "true" ]; then
  php artisan db:seed --force --no-interaction
fi

exec "$@"
