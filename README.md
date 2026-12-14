# LOOKIA: Smart Store

**An all-in-one web platform for fashion shops: stock and sales management, AI virtual try-on, and one "Réseaux sociaux" space to create, schedule and publish on Instagram, Facebook and TikTok.**

![Laravel](https://img.shields.io/badge/Laravel-13-FF2D20?logo=laravel&logoColor=white)
![PHP](https://img.shields.io/badge/PHP-8.3-777BB4?logo=php&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)

The interface is in French (the target users are French-speaking shops). The code comments and this documentation are in English.

> To understand where each file lives and where to add new features, read **[PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md)**.
>
> For Docker, monitoring and CI/CD, read **[DEVOPS.md](DEVOPS.md)** (in French).

## Contents

- [Features](#features)
- [Repository layout](#repository-layout)
- [1. Technologies](#1-technologies)
- [2. Installation (first time)](#2-installation-first-time)
- [3. Running the application](#3-running-the-application)
- [4. Configuration](#4-configuration-backendenv)
- [5. Database](#5-database)
- [6. Architecture in one picture](#6-architecture-in-one-picture)
- [7. Tests and quality](#7-tests-and-quality)
- [8. Production checklist](#8-production-checklist)
- [9. DevOps](#9-devops)

## Features

**Stock (Catalogue)**
- Products with photos, variants (size / colour / model), SKU, purchase and sale prices, and a minimum-stock threshold
- Categories and suppliers
- Stock movements (in / out / adjustment) with full history, plus out-of-stock and low-stock alerts

**Till and payments (Caisse)**
- Till with type-ahead product search and barcode-scanner support (exact reference on Enter), quantity steppers, editable prices, and a new customer created on the spot
- Discount in % or DH; cash, card, transfer, cheque and store credit (avoir), mixed payments, cash received and change
- Deposits and credit sales: "Partially paid" status, later payments ("Encaisser"), a "To collect" filter, customer balance due and credit, WhatsApp reminders
- Returns line by line (prorated discount, automatic restock) with a refund or store credit; exchanges; cancellation with refund
- Purchase cost frozen on each sold line (base for profit reports); collision-safe sale, return and purchase numbers

**Commerce**
- Purchases from suppliers and a customer register
- Stock updated automatically by sales, returns and purchases

**Management**
- Dashboard: monthly revenue, stock value, 30-day sales chart, best sellers, stock alerts
- Statistics page and in-app notifications
- Owner review and roadmap (receipts and invoices with ICE, stock by size and colour, profit reports, cashier role, Arabic): [docs/REVUE-BOUTIQUE.md](docs/REVUE-BOUTIQUE.md)
- Team accounts: a merchant can create **stock manager** accounts who only see the stock pages

**AI creation**
- **Virtual try-on:** a photo of a person plus a garment from stock gives a realistic photo (Hugging Face IDM-VTON, FASHN or Replicate). Photos of people need consent and stay private.
- **Output formats without a new generation:** Original (the uploaded photo's ratio), 1:1 (1080×1080), 4:5 (1080×1350), 9:16 (1080×1920) and 16:9 (1920×1080). The AI image is generated once and kept (`generated_images.original_path`); every format is a post-processing of it (`ImageTools::render`): the whole person is kept, never cropped, and the free space is filled with a blurred copy of the image or its edge colour. Changing the format (`PATCH /api/tryon/generations/{id}/format`) never calls the AI provider and does not count toward the daily limit. A live CSS preview shows the format before generating, and a before / after slider compares the result with the original photo.
- **Studio ("Créer un visuel"):** post 4:5, square 1:1, story 9:16 and carousels with AI captions, hooks and hashtags (Pollinations / Gemini / Groq / OpenRouter; template texts when no AI answers), AI backgrounds (FLUX), a brand kit, the price drawn on every template, story safe zones, and product cut-out that runs **in the browser** (BiRefNet)
- AI work runs in the background (Laravel queue) with a daily limit per merchant

**Réseaux sociaux (one space: Publications, Créer, Calendrier, Comptes)**
- Connect Facebook Pages, Instagram and TikTok through their **official OAuth** flows; the accounts are saved only after the logged-in merchant confirms the return (`POST /social/oauth/complete`)
- One editor for every network: photo posts and carousels, **Stories** (photo or video) and **video / Reels** (Instagram Reels, Facebook Reels or Page video, TikTok video), media from Studio creations, product photos, AI try-ons or uploads (sent in 5 MB chunks, MP4/MOV read without ffmpeg), a cover picker, live compatibility checks per network, text and hashtag counters, a different text per network, previews per network with the official logos
- Instagram feed images outside 4:5–1.91:1 (2:3 product photos, 9:16 visuals) are adapted to 4:5 on a blurred background, never cropped; the original stays on Facebook and TikTok
- Publications sorted in **À traiter / Programmées / Publiées / Brouillons**, with search and a network filter; one line per network with its real state, link and stats; retry only the failed networks; "Je l'ai publiée moi-même" per network
- Publishing runs in the background (queue) after an atomic claim: never two sends of the same publication; the state of each network is saved as soon as it is known; interrupted publications come back to "À traiter" (`lookia:recover-publications`); videos and slow Instagram containers are followed by `lookia:sync-publications`
- Scheduling in the shop's time zone (Africa/Casablanca by default); calendar with one-click scheduling and an agenda view on phones
- Manual fallback (download each media, copy the text) when a platform cannot publish directly

**Platform administration**
- Admin area: users (activate / deactivate), platform settings, status of every integration
- Public landing page with an opt-in showcase of shop products
- Light / dark / system theme

**Security**
- Three roles (**admin**, **merchant**, **stock_manager**); every query is automatically limited to the logged-in merchant's own data
- Sanctum bearer tokens, rate-limited login, all API keys on the server only

## Repository layout

```
LOOKIA/
├── backend/                 Laravel 13 REST API (routes/api.php, app/, database/, tests/)
├── frontend/                React 19 + Vite single-page app (src/features/*, src/components/*)
├── start-lookia.bat         Start everything locally (Windows)
├── serveur-lookia.bat       This PC as the server: Docker stack + free HTTPS tunnel
├── start-lookia-public.bat  Put the app online with a free Cloudflare Quick Tunnel
├── start-tunnel.bat         Tunnel for public images / OAuth only
├── docker-compose.yml       The whole stack in Docker (app, MariaDB, Liquibase, Prometheus, Grafana, Jenkins)
├── Jenkinsfile              CI/CD pipeline (tests, schema check, images, GitOps deploy)
├── devops/                  Kubernetes manifests (ArgoCD), Liquibase, monitoring, Jenkins image, Terraform
├── DEVOPS.md                DevOps toolchain (in French): Docker, PHPUnit, Liquibase, Grafana, Jenkins, Terraform, ArgoCD
├── PROJECT_STRUCTURE.md     Where each file lives and how to add features
└── README.md
```

---

## 1. Technologies

| Part | Technology | Why |
|---|---|---|
| Backend (API) | **Laravel 13** (PHP 8.3) | REST API, validation, authentication, queues, scheduler |
| Database | **MySQL / MariaDB** | All business data (InnoDB, utf8mb4, foreign keys) |
| Authentication | **Laravel Sanctum** | Bearer tokens (expire after 30 days by default) |
| Background work | Laravel **queue** (database driver) + **scheduler** | AI generations, scheduled publications, token refresh |
| Frontend | **React 19** + **Vite 8** | Single-page application |
| Routing / HTTP | React Router 7, Axios | Pages and API calls |
| Charts | Chart.js | Dashboard and statistics |
| In-browser AI | transformers.js (BiRefNet) | Background removal in the Studio, runs on the user's device |
| Tests | PHPUnit (backend), Vitest (frontend), oxlint (lint) | Automated checks |

There are three user roles: **admin** (platform administrator), **merchant** (shop owner: everything about their shop) and **stock_manager** (stock only). Every database query is automatically limited to the logged-in merchant's own data (see `BelongsToMerchant` in PROJECT_STRUCTURE.md).

---

## 2. Installation (first time)

**Requirements:** PHP ≥ 8.3 with the extensions `pdo_mysql, gd, fileinfo, mbstring, curl, openssl`; Composer; Node.js ≥ 20; MySQL 8 or MariaDB 10.5+ (XAMPP works).

### 2.1 Database
```sql
CREATE DATABASE lookia CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2.2 Backend
```bash
cd backend
composer install
cp .env.example .env          # then edit DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, DB_PASSWORD
php artisan key:generate
php artisan migrate --seed    # creates the tables, the roles and the admin account
php artisan db:seed --class=DemoSeeder   # optional: 4 demo shops with photos, customers and 90 days of sales
php artisan storage:link      # run it from cmd/PowerShell on Windows (see notes below)
```

### 2.3 Frontend
```bash
cd frontend
npm install
```

### 2.4 Windows notes (important)
- **HTTPS certificates for PHP.** PHP must know the trusted certificates to call the AI and social APIs. Download https://curl.se/ca/cacert.pem and set `curl.cainfo` and `openssl.cafile` to its path in `php.ini`. Otherwise you get "unable to get local issuer certificate".
- **Images (storage link).** Run `php artisan storage:link` from **cmd or PowerShell** (it creates a real junction). If `backend/public/storage` is a normal folder (Git Bash makes a copy instead of a link), every image answers 403: delete that folder and run the command again. `start-lookia.bat` creates the link when it is missing.
- **Speed.** Enable OPcache for the PHP command line (`zend_extension=opcache`, `opcache.enable=1`, `opcache.enable_cli=1`, `opcache.revalidate_freq=0` in `php.ini`). On this machine it made API answers 5–8× faster.

---

## 3. Running the application

**Easiest (Windows):** double-click **`start-lookia.bat`**. It starts the 4 processes below and opens the browser.

**Manually**, in 4 terminals:

| Terminal | Command | Role |
|---|---|---|
| 1 | `cd backend && php artisan serve` | API on http://localhost:8000 |
| 2 | `cd backend && php artisan queue:work --timeout=600` | Runs AI generations and social publishing in the background |
| 3 | `cd backend && php artisan schedule:work` | Scheduled posts, follow-up of videos in progress, recovery of interrupted posts, token refresh, cleanup |
| 4 | `cd frontend && npm run dev` | Web app on **http://localhost:5173** |

Open **http://localhost:5173**. (Opening http://localhost:8000 redirects to the app.)

### Putting LOOKIA online (free, public HTTPS URL)

**With Docker (recommended):** double-click **`serveur-lookia.bat`**. It starts the Docker stack, refuses to go online while `admin@lookia.ma` or `demo@lookia.ma` still has the default password of this README, opens a Cloudflare Quick Tunnel to the app port only, writes the address to `LOOKIA-URL-PUBLIQUE.txt` (new address at every start) and keeps the PC awake while the window is open. Closing the window takes LOOKIA offline.

**Without Docker:** double-click **`start-lookia-public.bat`**. It starts whatever is not already running (XAMPP MySQL, API, queue, scheduler), builds React, serves it with `vite preview` on port 4173 (which forwards `/api` and `/storage` to Laravel), then opens a free **Cloudflare Quick Tunnel** (no account, no card) to that single port. The public address (`https://….trycloudflare.com`) is printed in the window and saved in `LOOKIA-URL-PUBLIQUE.txt`.

- Keep the window open: closing it takes LOOKIA offline. Running it again gives a **new** address.
- Only port 4173 is exposed: MySQL, `.env` and the Vite dev server stay private. While the tunnel runs, `APP_URL` / `FRONTEND_URL` follow the public address (HTTPS image URLs) and `APP_DEBUG` is turned off; `.env` itself is never modified.
- Under the hood: `php artisan lookia:tunnel --app`.
- **Self-healing:** the script keeps watching. Every minute it restarts any stopped service (MySQL, API, queue, scheduler, `vite preview`) and tests the public address; if the tunnel stops or the address no longer answers 3 times in a row (Quick Tunnel addresses expire), it opens a new tunnel and writes the new address to `LOOKIA-URL-PUBLIQUE.txt`. Events are logged in `backend/storage/logs/lookia-public.log`.
- **Automatic start:** `LOOKIA en ligne.cmd` in the Windows Startup folder (`shell:startup`) runs the script at each logon. Delete that file to stop it.
- **Limits:** the site is online only while this PC is on, awake and connected, and a Quick Tunnel address changes after each restart. For a fixed address that stays up when the PC is off, deploy to a host (VPS or PaaS with MySQL) or use a named Cloudflare Tunnel (free Cloudflare account + a domain).
- Before sharing the address, change the seeded passwords below: on a public site anyone could try them.

### Accounts created by the seeders
| Role | E-mail | Password |
|---|---|---|
| Administrator | admin@lookia.ma | Admin12345 |
| Merchant (demo, the fullest shop) | demo@lookia.ma | Demo12345 |
| Merchants (demo) | salma@demo.lookia.ma, ines@demo.lookia.ma, kenza@demo.lookia.ma | Demo12345 |
| Stock managers (demo) | stock@lookia.ma, stock.salma@demo.lookia.ma | Stock12345 |

The demo data is fictitious: shop names end with « (démo) », nothing is marked as published and no social statistics are invented. Remove the demo shops with `php artisan lookia:clear-demo` before real use or before putting LOOKIA online.

**Change these passwords before any real use** (`ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` before seeding).

---

## 4. Configuration (`backend/.env`)

All keys and secrets live **only** in `backend/.env` (never in the frontend). `.env` files are **not** in Git: copy `backend/.env.example` to `backend/.env` (and optionally `frontend/.env.example` to `frontend/.env`; without it the app uses `/api`). `frontend/.env` only contains `VITE_API_URL`. After changing `.env`, restart `php artisan serve` and `queue:work`. The state of every integration is visible in **Administration › Paramètres plateforme › Intégrations**.

### 4.1 Core
| Variable | Meaning |
|---|---|
| `APP_URL` | Public address of the API (used to build OAuth redirect URLs) |
| `FRONTEND_URL` | Address of the React app (links in e-mails, OAuth return) |
| `DB_*` | Database connection |
| `SANCTUM_EXPIRATION` | Login token lifetime in minutes (default 43200 = 30 days) |
| `MAIL_*` | SMTP for password-reset e-mails. With `MAIL_MAILER=log` the e-mail is written to `storage/logs/laravel.log` |
| `CORS_ALLOWED_ORIGINS` | Origins allowed to call the API (the frontend address) |

### 4.2 AI virtual try-on
| Provider | Variables | Notes |
|---|---|---|
| **Hugging Face** (free) | `TRYON_DRIVER=huggingface`, `HF_TOKEN` (free account, strongly recommended) | Public Space `yisol/IDM-VTON` (tops), with automatic free fallback to `Kwai-Kolors/Kolors-Virtual-Try-On` (all garments, no ZeroGPU quota). GPU quota is small without a token (per IP), **non-commercial licence**. Good for a student project or a demo. |
| **FASHN AI** (paid, commercial) | `TRYON_DRIVER=fashn`, `FASHN_API_KEY` | Recommended for a real shop. |
| **Replicate** (paid) | `TRYON_DRIVER=replicate`, `REPLICATE_API_TOKEN` | IDM-VTON model, non-commercial licence. |

**Free mode in detail (`TRYON_DRIVER=huggingface`).** IDM-VTON runs on Hugging Face *ZeroGPU*, whose quota is per user and shared by every ZeroGPU Space: without `HF_TOKEN` you get the tiny anonymous quota (per IP), with a free token a much larger daily quota. When IDM-VTON reports an exhausted quota, is saturated or asleep, and for bottoms / dresses, which IDM-VTON cannot do, LOOKIA automatically uses **Kolors Virtual Try-On** (`Kwai-Kolors/Kolors-Virtual-Try-On`, free, runs on Kuaishou's servers so it does not use ZeroGPU quota). The quota deadline announced by ZeroGPU is remembered so later jobs go straight to Kolors until it resets. Kolors can answer "too many users" at peak times: LOOKIA retries a few times, then fails with a clear message (the **Réessayer** button relaunches). Disable the fallback with `HF_TRYON_FALLBACK_URL=none`.

Without a configured provider the feature is **disabled and says so**: no fake image is ever produced.

### 4.3 AI Instagram Studio
| Step | Free providers | Variables |
|---|---|---|
| Texts (hooks, captions, hashtags, CTAs, carousel slides) | **Pollinations** (no key, default), **Gemini** (free key, also reads the photo), Groq, OpenRouter, Hugging Face. Automatic fallback to Pollinations. | `AI_TEXT_DRIVER`, `AI_TEXT_API_KEY`, `AI_TEXT_MODEL`, `AI_TEXT_FALLBACK` |
| Backgrounds (FLUX.1 schnell) | **Pollinations** (no key: 1 image / 45 s, ~690 px, small watermark), **Cloudflare Workers AI** (10,000 free neurons/day, HD, no watermark), Hugging Face Space (`HF_TOKEN`) | `AI_IMAGE_DRIVER`, `POLLINATIONS_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` |
| Product cut-out | BiRefNet model running **in the browser** (free, unlimited, the photo stays on the device). First use downloads ~100–225 MB, then it is cached. | None |

Recommended free setup: a Gemini key from https://aistudio.google.com/apikey (`AI_TEXT_DRIVER=gemini`, `AI_TEXT_API_KEY=...`) and Cloudflare Workers AI (`AI_IMAGE_DRIVER=cloudflare` + account id + API token). The daily AI limit per merchant is set by the admin (default 80).

### 4.4 Social networks (official OAuth)
| Platform | Variables | What you must create |
|---|---|---|
| Facebook Pages + Instagram linked to a Page | `META_APP_ID`, `META_APP_SECRET` | A Meta app (Business type) with "Facebook Login for Business". Permissions: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `business_management`. In development mode only app roles (admins/testers) can connect; for the public: App Review + Meta business verification. |
| Instagram professional account (no Page) | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET` | Product "Instagram API with Instagram Login", permissions `instagram_business_basic`, `instagram_business_content_publish`. |
| TikTok | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | App on developers.tiktok.com with Login Kit (Web) and Content Posting API; scopes `user.info.basic`, `video.upload`, `video.publish`; verify the image domain. Until TikTok audits the app: private posts only (or "send to inbox"). |

Redirect URLs to declare in each app: `{APP_URL}/api/social/oauth/facebook/callback`, `.../instagram/callback`, `.../tiktok/callback` (shown in the admin Integrations panel).

**Public images.** Facebook receives the file directly (works locally). **Instagram and TikTok download the image from a public HTTPS URL**: in production set `PUBLIC_MEDIA_URL`; locally, run the free Cloudflare tunnel (no account needed):
```bash
winget install --id Cloudflare.cloudflared   # once
start-tunnel.bat                             # or: cd backend && php artisan lookia:tunnel
start-tunnel.bat --full                      # whole app public: needed for Instagram/TikTok OAuth logins
```
The default mode exposes **only the public images, read-only** (never the API or private photos). LOOKIA uses the tunnel address while its window is open and ignores it automatically when it stops. The `*.trycloudflare.com` address changes at every start; for fixed OAuth URLs use a named tunnel (free Cloudflare account + a domain). Set `APP_DEBUG=false` in `--full` mode.

If direct publishing is not possible (no account, no public URL, TikTok app not audited), the network is marked **"À publier vous-même"** and the publication appears in **À traiter** with its media to download and its text to copy. A network is never marked "published" without the platform's confirmation or the merchant's own confirmation. TikTok videos are sent by LOOKIA in chunks (`FILE_UPLOAD`): they do not need a public address, TikTok photos do.

LOOKIA's own accounts (step-by-step setup, 12 ready posts): [docs/social/GUIDE-COMPTES.md](docs/social/GUIDE-COMPTES.md). Public legal pages required by Meta and TikTok: `/confidentialite` and `/conditions`; fill in `CONTACT` in `frontend/src/features/public/legalTexts.js` before opening the service.

Publishing rules applied before any send (official Meta and TikTok documentation): Instagram text ≤ 2,200 characters including hashtags and ≤ 30 hashtags, Stories video 3–60 s, Reels 3 s–15 min; Facebook Reels 3–90 s vertical (otherwise Page video); TikTok photo 1–35 images, video 3 s up to the creator's limit, no Stories. Video size limit: `SOCIAL_VIDEO_MAX_MB` (default 250).

---

## 5. Database

- Schema: Laravel migrations in `backend/database/migrations` (8 files). A full SQL export is in `backend/database/lookia_schema.sql` (for reading or importing in phpMyAdmin).
- In Docker and Kubernetes the schema is applied by **Liquibase** (`devops/liquibase/`), which produces exactly the same schema as the migrations (checked by the Jenkins pipeline). A schema change needs both a migration and a Liquibase changeset: see [DEVOPS.md](DEVOPS.md).
- Social tables: `publications` (content type post / story / video, media, video + cover, per-network state in `platform_status`), `social_accounts` (one row per shop, network and account).
- Main tables: `users`, `roles`, `products`, `product_images`, `product_variants`, `categories`, `suppliers`, `stock_movements`, `customers`, `sales`, `sale_details`, `sale_payments`, `sale_returns`, `sale_return_items`, `purchases`, `purchase_details`, `personal_images`, `generated_images`, `social_accounts`, `publications`, `brand_kits`, `studio_projects`, `studio_assets`, `notifications`, `activity_logs`, `settings`, plus Laravel's `jobs`, `cache`, `sessions`, `personal_access_tokens`.
- Files: `storage/app/public` (product photos, generated images, Studio files, served under `/storage`) and `storage/app/private` (photos of people for try-on, never public).
- After changing the schema: create a new migration (`php artisan make:migration ...`), never edit an old one that has already run.
- House typography: the interface never uses the em dash. AI texts and notifications are cleaned automatically (`App\Support\Typography`); `php artisan lookia:strip-em-dashes --dry-run` reports stored content that still contains one, and the same command without `--dry-run` fixes it.

---

## 6. Architecture in one picture

```
Browser (React app, :5173)
   │  axios → /api/*   (Bearer token)
   ▼
Laravel API (:8000) ── routes/api.php ── Controllers (validation, JSON)
   │                                         │
   │                                         ├── Services (business rules: stock, AI, social, Studio)
   │                                         ├── Models (Eloquent, merchant isolation)
   │                                         └── Jobs → queue:work (AI generations)
   ├── MySQL
   ├── storage/ (images)
   └── External APIs: Hugging Face / FASHN / Replicate, Pollinations / Gemini / Cloudflare,
       Meta Graph API, TikTok API  (keys only on the server)
```

---

## 7. Tests and quality

```bash
cd backend  && php artisan test     # 82 tests: business rules, till, permissions, AI and social integrations (APIs mocked: Stories, Reels, videos, chunked TikTok upload, OAuth confirmation, no double publishing, recovery), try-on formats, security, health and Prometheus metrics endpoints
cd frontend && npm test             # 43 unit tests (network rules, time zones, chunked upload, till calculations, API client, Studio design engine, menu permissions, try-on formats)
cd frontend && npm run lint         # oxlint
cd frontend && npm run build        # production build
```
External APIs are simulated in automated tests (`Http::fake`) so they run without keys or Internet. The real services available for free (Pollinations text and images, Hugging Face, browser cut-out, Cloudflare tunnel) were also tested end to end.

---

## 8. Production checklist

- Backend: `APP_ENV=production`, `APP_DEBUG=false`, a real `APP_URL` (HTTPS), `FRONTEND_URL` and `CORS_ALLOWED_ORIGINS` set to the frontend domain, an SMTP mailer, new admin password.
- Run `php artisan config:cache && php artisan route:cache` after each deploy.
- Keep `queue:work` running (Supervisor or a Windows service) and add the cron `* * * * * php artisan schedule:run`.
- Frontend: `VITE_API_URL=https://api.your-domain.com/api npm run build`, then serve `frontend/dist` with every route redirected to `index.html`.
- Serve `storage/app/public` at `/storage` on a public HTTPS domain (or set `PUBLIC_MEDIA_URL`) so Instagram and TikTok can download images.
- Use a commercial try-on provider (FASHN) if the shop sells with these images.

---

## 9. DevOps

The project ships with a full DevOps toolchain that runs for free on one PC. Details (in French) in **[DEVOPS.md](DEVOPS.md)**.

| Tool | Use |
|---|---|
| **Docker** | Production images for the backend (PHP 8.3 + Apache) and the frontend (Nginx); `docker compose up -d --build` starts everything |
| **PHPUnit** | 82 backend tests, JUnit and coverage reports in Jenkins |
| **Liquibase** | Versioned MariaDB schema with rollbacks, identical to the Laravel migrations |
| **Prometheus + Grafana** | `GET /api/metrics` (sales, stock, queue, try-on, publications) and a ready-made dashboard |
| **Jenkins** | Pipeline: tests → schema check → images → push → GitOps deploy |
| **Terraform** | Local Kubernetes cluster (kind), image registry, secrets, ArgoCD |
| **ArgoCD** | Keeps the cluster in sync with `devops/` in Git |

