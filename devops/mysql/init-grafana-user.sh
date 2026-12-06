#!/bin/sh
# Exécuté une seule fois, à la création de la base (docker-entrypoint-initdb.d de MariaDB).
# Crée un compte en lecture seule pour les tableaux de bord Grafana.
set -e
mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" <<SQL
CREATE USER IF NOT EXISTS 'grafana'@'%' IDENTIFIED BY '${GRAFANA_DB_PASSWORD:-grafana}';
GRANT SELECT ON \`${MARIADB_DATABASE}\`.* TO 'grafana'@'%';
FLUSH PRIVILEGES;
SQL
