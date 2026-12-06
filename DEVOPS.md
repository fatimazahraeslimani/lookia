# LOOKIA : chaîne DevOps

Ce document décrit les outils DevOps ajoutés au projet, le rôle de chacun et la façon de les utiliser.
Toute la chaîne tourne **gratuitement sur un seul PC** : aucun compte cloud n'est nécessaire, seulement
un dépôt Git (GitHub) pour ArgoCD.

## Vue d'ensemble

```
 Développeur ──git push──▶ GitHub ◀───────────── ArgoCD lit devops/ (GitOps)
                             │                         │
                             ▼                         ▼
                          Jenkins                Cluster Kubernetes « kind »
  1. Tests : PHPUnit + Vitest (Docker)          (créé par Terraform)
  2. Liquibase : schéma vérifié                   ├─ MariaDB (StatefulSet)
  3. Build des images Docker                      ├─ Job Liquibase (schéma)
  4. Push ─▶ registre localhost:5001 ──images──▶  ├─ backend, queue, scheduler
  5. Commit de la nouvelle version ─▶ GitHub      ├─ frontend (Nginx)
                                                  └─ Prometheus ─▶ Grafana
```

| Outil | Rôle dans LOOKIA | Fichiers |
|---|---|---|
| **PHPUnit** | Tests automatisés du backend (78 tests), rapports JUnit et couverture de code | `backend/tests/`, `backend/phpunit.xml` |
| **Docker** | Images du backend (PHP 8.3 + Apache) et du frontend (Nginx), toute l'application en une commande | `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml` |
| **Liquibase** | Gestion versionnée du schéma MariaDB (changesets, rollback, contrôle de dérive) | `devops/liquibase/` |
| **Grafana** (+ Prometheus) | Supervision : métriques de l'application et tableau de bord des ventes | `devops/monitoring/`, `backend/app/Http/Controllers/Api/MetricsController.php` |
| **Jenkins** | Intégration et livraison continues (pipeline en 6 étapes) | `Jenkinsfile`, `devops/jenkins/` |
| **Terraform** | Infrastructure as Code : cluster Kubernetes, registre, secrets, installation d'ArgoCD | `devops/terraform/` |
| **ArgoCD** | Déploiement continu GitOps : le cluster suit le contenu de `devops/` dans Git | `devops/kustomization.yaml`, `devops/k8s/`, `devops/argocd/` |

### Fichiers ajoutés

```
LOOKIA/
├── docker-compose.yml            Application complète + monitoring + Jenkins (profil « ci »)
├── .env.docker.example           Variables de docker compose (à copier en .env)
├── Jenkinsfile                   Pipeline CI/CD
├── DEVOPS.md                     Ce document
├── backend/
│   ├── Dockerfile                Cibles « test » (PHPUnit) et « production »
│   ├── .dockerignore
│   ├── docker/                   php.ini, virtual host Apache, script de démarrage
│   ├── app/Http/Controllers/Api/MetricsController.php   GET /api/metrics (Prometheus)
│   └── tests/Feature/DevOpsTest.php                     Tests des sondes et des métriques
├── frontend/
│   ├── Dockerfile                Cibles « test » (Oxlint + Vitest) et « production » (Nginx)
│   ├── .dockerignore
│   └── docker/nginx.conf.template
└── devops/
    ├── kustomization.yaml        Point d'entrée Kubernetes suivi par ArgoCD
    ├── k8s/                      Manifestes : MariaDB, Job Liquibase, backend, workers, frontend, Prometheus, Grafana
    ├── argocd/application.yaml   Application ArgoCD (installation manuelle)
    ├── liquibase/                Changelog du schéma de la base
    ├── monitoring/               Configuration Prometheus, sources et tableau de bord Grafana
    ├── mysql/                    Script d'initialisation (compte Grafana en lecture seule)
    ├── jenkins/                  Image Jenkins (avec client Docker) et plugins
    └── terraform/                Cluster kind, registre, secrets, ArgoCD
```

### Prérequis

- **Docker Desktop** (Windows) avec WSL 2 : obligatoire pour toutes les étapes.
- Pour la partie Kubernetes : **Terraform** ≥ 1.5 et **kubectl**
  (`winget install Hashicorp.Terraform` et `winget install Kubernetes.kubectl`).
- Le projet poussé sur un dépôt **GitHub** (ArgoCD lit le dépôt, Jenkins y publie les nouvelles versions).

---

## 1. Docker : lancer LOOKIA en une commande

```bash
cp .env.docker.example .env          # puis renseigner APP_KEY et les mots de passe
docker compose up -d --build
```

Pour générer `APP_KEY` : `php -r "echo 'base64:'.base64_encode(random_bytes(32)).PHP_EOL;"`.
Les clés des services d'IA et des réseaux sociaux (HF_TOKEN, FASHN_API_KEY...) sont lues dans `backend/.env` s'il existe.

| Service | Rôle | Adresse |
|---|---|---|
| `frontend` | React servi par Nginx, relaie `/api` et `/storage` vers le backend | http://localhost:8080 |
| `backend` | API Laravel (Apache, PHP 8.3) | interne (port 8080 du réseau Docker) |
| `queue` / `scheduler` | `queue:work` et `schedule:work`, même image que le backend | – |
| `mysql` | MariaDB 10.11 (volume `db`) | interne |
| `liquibase` | Met le schéma à jour, puis s'arrête | – |
| `prometheus` / `grafana` | Supervision | http://localhost:9090 / http://localhost:3000 |

Ordre de démarrage garanti par les `depends_on` : MariaDB saine → Liquibase terminé → backend sain → workers et frontend.
Le conteneur backend crée au premier démarrage les rôles, les réglages et le compte administrateur
(`ADMIN_EMAIL` / `ADMIN_PASSWORD`, par défaut admin@lookia.ma / Admin12345).

Choix techniques :
- **Images multi-étapes** : la cible `test` contient les dépendances de développement ; la cible `production` n'en contient aucune (Composer `--no-dev`, autoloader optimisé, OPcache).
- **Conteneurs sans droits root** : Apache et Nginx écoutent sur le port 8080 avec un utilisateur non privilégié.
- **Sondes de santé** : `/up` (Laravel) et `/api/health` (base de données) pour le backend, `/nginx-health` pour le frontend.
- `/api/metrics` n'est **pas** exposé au public : Nginx renvoie 404, seul Prometheus l'interroge sur le réseau interne.

Commandes utiles :
```bash
docker compose ps                       # état des services
docker compose logs -f backend queue    # journaux
docker compose down                     # arrêt (les données restent dans les volumes)
docker compose down -v                  # arrêt + suppression des données
```

---

## 2. PHPUnit : tests du backend

```bash
cd backend && php artisan test                   # en local : 78 tests
docker build --target test -t lookia-backend-test backend && docker run --rm lookia-backend-test   # dans Docker
```

- 73 tests existants (règles métier, caisse, permissions, IA et réseaux sociaux simulés, sécurité).
- **5 nouveaux tests** (`tests/Feature/DevOpsTest.php`) pour l'outillage DevOps : sonde `/api/health`, route `/up`,
  format Prometheus de `/api/metrics` (chaque ligne est vérifiée), exactitude des chiffres (stock, ventes annulées exclues,
  retours déduits) et protection par jeton (`METRICS_TOKEN`).
- Dans Jenkins, l'image de test produit `phpunit-junit.xml` (résultats affichés par Jenkins) et `phpunit-coverage.xml`
  (couverture de code au format Cobertura, mesurée avec PCOV).
- Le frontend suit le même principe avec Vitest (43 tests) et Oxlint, dans sa propre image de test.

---

## 3. Liquibase : schéma versionné de la base

Le changelog `devops/liquibase/changelog/db.changelog-master.yaml` inclut trois fichiers SQL :

| Fichier | Contenu |
|---|---|
| `001-schema-initial.sql` | 34 changesets, un par table, dans l'ordre des clés étrangères, chacun avec son `--rollback` |
| `002-laravel-migrations.sql` | Table `migrations` de Laravel remplie : `php artisan migrate` ne recrée rien |
| `003-donnees-reference.sql` | Rôles (admin, merchant, stock_manager) et réglages de la plateforme |

Le schéma a été **généré à partir des migrations Laravel** exécutées sur MariaDB 10.11, puis vérifié :
une base créée par Liquibase et une base créée par `php artisan migrate` sont identiques
(`liquibase diff` : aucune table, colonne, index ou clé étrangère différente).

Commandes (avec Docker Compose) :
```bash
docker compose run --rm liquibase --search-path=/liquibase/changelog --changelog-file=db.changelog-master.yaml status
docker compose run --rm liquibase --search-path=/liquibase/changelog --changelog-file=db.changelog-master.yaml history
docker compose run --rm liquibase --search-path=/liquibase/changelog --changelog-file=db.changelog-master.yaml rollback-count --count=1
```

**Faire évoluer le schéma** : créer la migration Laravel (utilisée par les tests PHPUnit) **et** un fichier
`004-....sql` avec le changeset équivalent, puis l'ajouter au master. Jenkins refuse toute différence entre les deux
(étape « Base de données : Liquibase »).

Dans Kubernetes, Liquibase tourne comme un **Job** (hook ArgoCD, vague 1) entre le démarrage de MariaDB et celui du backend.

---

## 4. Prometheus et Grafana : supervision

**Métriques** : le backend expose `GET /api/metrics` au format Prometheus. Prometheus les lit toutes les 15 secondes.

| Métrique | Signification |
|---|---|
| `lookia_database_up` | La base répond (1) ou non (0) |
| `lookia_revenue_today_mad`, `lookia_revenue_mad_total`, `lookia_sales_total` | Chiffre d'affaires du jour, cumulé, nombre de ventes (hors annulées, net des retours) |
| `lookia_products`, `lookia_stock_units`, `lookia_stock_value_mad` | Catalogue et valeur du stock |
| `lookia_products_low_stock`, `lookia_products_out_of_stock` | Alertes de stock |
| `lookia_tryon_generations{status}`, `lookia_publications{status}` | Essayages IA et publications par statut |
| `lookia_queue_jobs_pending`, `lookia_queue_jobs_failed` | Santé de la file d'attente |
| `lookia_users{role}`, `lookia_info{app_version,...}` | Comptes par rôle, version déployée |

**Grafana** (utilisateur `admin`) démarre avec deux sources de données déjà configurées (Prometheus, et MariaDB via
un compte en lecture seule) et le tableau de bord **« LOOKIA – Vue d'ensemble »** :
indicateurs clés, courbes d'activité (file d'attente, try-on, publications), chiffre d'affaires par jour et produits
les plus vendus (requêtes SQL), comptes par rôle et version déployée.

---

## 5. Jenkins : intégration et livraison continues

Démarrage (Jenkins pilote le Docker de la machine) :
```bash
docker compose --profile ci up -d --build jenkins
docker compose exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```
Puis, sur http://localhost:8081 :
1. Terminer l'assistant (les plugins nécessaires sont déjà installés).
2. *Manage Jenkins → Credentials* : ajouter **github-credentials** (type *Username with password* : utilisateur GitHub + jeton avec droit d'écriture).
3. *New Item → Pipeline* : « Pipeline script from SCM », Git, l'URL du dépôt, script `Jenkinsfile`.

Étapes du pipeline :

| Étape | Ce qui se passe |
|---|---|
| Tests (en parallèle) | PHPUnit dans l'image `test` du backend ; Oxlint + Vitest dans celle du frontend. Rapports JUnit et couverture publiés |
| Base de données : Liquibase | MariaDB jetable : Liquibase applique le changelog, Laravel confirme « Nothing to migrate », puis `liquibase diff-changelog` compare avec une base migrée par Laravel. Toute différence fait échouer le build |
| Images Docker | Construction des images de production, étiquetées `<build>-<commit>` et `latest` |
| Publication | Push vers le registre local `localhost:5001` (créé par Terraform) |
| Déploiement (ArgoCD) | Jenkins écrit la nouvelle étiquette dans `devops/kustomization.yaml` et la pousse sur GitHub avec `[ci skip]` (pas de boucle) |

Les paramètres `PUSH_IMAGES` et `DEPLOY` permettent de lancer seulement les tests et le build (sans cluster).

---

## 6. Terraform : infrastructure as code

```bash
cd devops/terraform
cp terraform.tfvars.example terraform.tfvars   # URL du dépôt GitHub, mot de passe admin, clés d'API
terraform init
terraform apply
```

Ressources créées :
- **Cluster Kubernetes kind** (`kindest/node:v1.31.2`) dont les ports sont exposés sur la machine ;
- **registre d'images** `localhost:5001`, relié au cluster (c'est là que Jenkins pousse) ;
- namespace **lookia** et deux **Secrets** : mots de passe générés aléatoirement (`random_password`), clé Laravel `APP_KEY`, clés d'API passées en variables (rien de secret n'est écrit dans Git) ;
- **ArgoCD** (chart Helm officiel) et l'**Application lookia** qui suit `devops/` sur la branche `main`.

```bash
terraform output                                   # adresses
terraform output -raw grafana_admin_password       # mot de passe Grafana
terraform destroy                                  # tout supprimer
```

Sous Windows, décommenter `docker_host = "npipe:////.//pipe//docker_engine"` dans `terraform.tfvars`.

---

## 7. ArgoCD : déploiement GitOps

ArgoCD compare en permanence le cluster avec `devops/` dans Git et applique les différences
(synchronisation automatique, `prune` et `selfHeal` : une modification faite à la main dans le cluster est annulée).

Ordre de déploiement (*sync waves*) :

| Vague | Ressources |
|---|---|
| 0 | MariaDB (StatefulSet + volume), volume de stockage des fichiers |
| 1 | Job Liquibase (mise à jour du schéma) |
| 2 | Backend (sondes `/api/health` et `/up`), création du compte administrateur |
| 3 | File d'attente, planificateur, frontend (2 réplicas), Prometheus, Grafana |

Interface : http://localhost:8082 (utilisateur `admin`, mot de passe : commande `terraform output argocd_admin_password_command`).

Retour arrière : dans ArgoCD, *History and rollback* ; ou `git revert` du commit de déploiement de Jenkins.

---

## 8. Scénario de démonstration

1. `terraform apply` : cluster, registre et ArgoCD sont créés ; l'application « lookia » apparaît dans ArgoCD.
2. Lancer le pipeline Jenkins : tests verts, schéma vérifié, images poussées, commit de déploiement sur GitHub.
3. ArgoCD détecte le commit et déploie la nouvelle version, vague par vague.
4. Ouvrir LOOKIA (http://localhost:8090), se connecter, enregistrer une vente.
5. Ouvrir Grafana (http://localhost:3001) : le chiffre d'affaires du jour et le nombre de ventes augmentent ; le panneau « Version déployée » affiche l'étiquette construite par Jenkins.
6. Modifier le code, pousser : le cycle recommence automatiquement.

## Récapitulatif des ports

| | Docker Compose | Kubernetes (kind) |
|---|---|---|
| LOOKIA | 8080 | 8090 |
| Grafana | 3000 | 3001 |
| Prometheus | 9090 | 9091 |
| Jenkins | 8081 | – |
| ArgoCD | – | 8082 |
| Registre d'images | – | 5001 |

## Ce qui a été vérifié

- PHPUnit : 78 tests réussis ; Vitest : 43 tests réussis ; Oxlint sans erreur ; build Vite réussi.
- Liquibase 4.28 sur MariaDB 10.11 : `update`, `status`, `rollback-count` complet puis `update` à nouveau ;
  schéma identique à celui des migrations Laravel ; détection d'une colonne ajoutée d'un seul côté.
- `/api/metrics` et `/api/health` interrogés sur une vraie base MariaDB ; requêtes SQL du tableau de bord Grafana exécutées.
- Configuration Apache du backend (connexion à l'API) et configuration Nginx du frontend (application, API relayée, métriques bloquées) testées avec de vrais serveurs.
- `docker-compose.yml` validé par `docker compose config` ; manifestes Kubernetes contrôlés (fichiers, ConfigMaps, Secrets créés par Terraform, images, ports) ; code Terraform analysé syntaxiquement.
- La construction des images Docker, `terraform apply` et le déploiement ArgoCD n'ont pas pu être exécutés dans l'environnement
  de préparation (pas d'accès à Docker Hub ni au registre Terraform) : ils sont à lancer sur votre machine.
