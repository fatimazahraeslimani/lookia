# LOOKIA: Project structure

This file explains **what every important folder and file does** and **where to add new things**.
Read it with the [README](README.md) (installation, configuration, running).

```
LOOKIA/
├── backend/              Laravel API (PHP): data, business rules, AI and social integrations
├── frontend/             React application (what the user sees)
├── start-lookia.bat      Starts API + queue + scheduler + frontend, opens the browser (Windows)
├── start-tunnel.bat      Free HTTPS tunnel so Instagram/TikTok can download images (Windows)
├── docs/social/          LOOKIA's own social accounts: setup guide, profiles, content calendar, visuals
├── README.md             Overview, installation, configuration, running, production
└── PROJECT_STRUCTURE.md  This file
```

---

## 1. How a feature flows through the code

Example: the merchant clicks **"Nouveau produit"** and saves.

1. `frontend/src/features/stock/ProductForm.jsx` sends `POST /api/products` with `api` (`frontend/src/api/client.js`).
2. `backend/routes/api.php` maps that URL to `ProductController@store` and checks the role (`role:merchant,stock_manager`).
3. `backend/app/Http/Controllers/Api/ProductController.php` **validates** the data and calls the models/services.
4. `backend/app/Services/StockService.php` records the initial stock movement (the only place that changes stock quantities).
5. `backend/app/Models/Product.php` saves to MySQL; the `BelongsToMerchant` trait automatically adds the merchant id.
6. The controller returns JSON; the React page reloads its list and shows a toast.

Keep this order when adding a feature: **route → controller (validation) → service (rules) → model**, then the React page.

---

## 2. Backend (`backend/`)

```
backend/
├── app/
│   ├── Console/Commands/LookiaTunnel.php   `php artisan lookia:tunnel` (Cloudflare tunnel)
│   ├── Http/
│   │   ├── Controllers/Api/                One controller per area (see table below)
│   │   └── Middleware/EnsureRole.php       `role:...` middleware used in routes/api.php
│   ├── Jobs/                               Long tasks run by `queue:work`
│   ├── Models/                             Database tables as PHP classes (Eloquent)
│   │   └── Concerns/BelongsToMerchant.php  Multi-shop isolation (very important, see §2.3)
│   ├── Providers/AppServiceProvider.php    App start-up (password-reset link, tunnel address)
│   └── Services/                           Business rules and external APIs (see §2.2)
├── bootstrap/app.php                       Routing, middleware aliases, JSON errors for /api
├── config/services.php                     All external services (AI, Meta, TikTok) read from .env
├── config/sanctum.php                      Login token lifetime
├── database/
│   ├── migrations/                         Table definitions (run with `php artisan migrate`)
│   ├── seeders/                            DatabaseSeeder (roles, admin) · DemoSeeder (demo shop)
│   └── lookia_schema.sql                   SQL export of the whole schema
├── lang/fr/                                French validation and password-reset messages
├── routes/
│   ├── api.php                             EVERY API URL, grouped by role
│   ├── console.php                         Artisan commands + scheduler (publish, sync, refresh, prune)
│   └── web.php                             `/` redirects to the React app
├── storage/app/public/                     Public files (served as /storage/...)
├── storage/app/private/                    Private files (photos of people), never public
├── tests/Feature/                          Automated tests (PHPUnit)
├── tunnel/media-router.php                 Read-only image server used by the tunnel
└── .env / .env.example                     Configuration and secrets (never commit .env)
```

### 2.1 Controllers (`app/Http/Controllers/Api/`)
| File | Area |
|---|---|
| `AuthController` | Register, login (5 attempts/min), logout, forgot / reset password |
| `ProfileController`, `TeamController` | User profile, password, shop team (stock managers) |
| `DashboardController` | Dashboard KPIs and statistics |
| `ProductController`, `CategoryController`, `SupplierController`, `StockMovementController` | Stock management |
| `SaleController`, `PurchaseController`, `CustomerController` | Sales, purchases, customers |
| `NotificationController` | In-app notifications |
| `TryOnController` | AI virtual try-on (person photos, generations, retry, download) |
| `StudioController` | AI Instagram Studio (brand kit, projects, AI texts, backgrounds, cut-out, exports, publication) |
| `SocialAccountController`, `PublicationController` | Social accounts (OAuth), publications, scheduling |
| `PublicController` | Public landing page data |
| `AdminController` | Platform stats, users, settings, integrations status |

### 2.2 Services (`app/Services/`)
| Folder / file | Responsibility |
|---|---|
| `StockService.php` | **Only** place that changes product quantities (logs every movement) |
| `ImageTools.php` | Image loading, EXIF rotation, JPEG conversion, social formats |
| `CaptionService.php` | Caption + hashtag suggestions for publications (uses the AI, labelled fallback) |
| `ActivityLogger.php`, `ReferenceGenerator.php` | Activity log, sale/purchase references |
| `Tunnel.php` | Reads the running tunnel's address (heartbeat file) |
| `TryOn/` | Try-on providers: `TryOnManager` picks the provider from `.env`; `HuggingFaceTryOnProvider`, `FashnTryOnProvider`, `ReplicateTryOnProvider` all implement `TryOnProvider` |
| `AI/` | Studio AI: `AiTextService` (OpenAI-compatible text APIs + fallback), `MarketingCopyService` (prompt + cleaning of AI answers), `ImageGenService` (backgrounds), `GradioClient` (Hugging Face Spaces API) |
| `Social/` | `OAuthService` (connect accounts), `TokenManager` (refresh tokens), `PublicationService` (publish to each platform), `MetaPublisher`, `TikTokPublisher`, `MetaGraph`/`TikTokApi` (HTTP clients), `Media` (public URLs) |

### 2.3 Data isolation between shops
Every model that belongs to a shop uses the trait `Models/Concerns/BelongsToMerchant.php`. It
1. adds `where merchant_id = <logged-in merchant>` to **every** query, and
2. fills `merchant_id` automatically when a record is created.

So a merchant can never read or change another shop's data, even with a guessed id. **Any new shop table must have a `merchant_id` column and use this trait.**

### 2.4 Background work
| What | Where | Started by |
|---|---|---|
| Try-on generation | `Jobs/GenerateTryOnImage.php` | `queue:work` |
| Studio AI background | `Jobs/GenerateStudioBackground.php` (waits politely when a free quota is reached) | `queue:work` |
| Scheduled posts, TikTok sync, token refresh, expired-token cleanup | `routes/console.php` | `schedule:work` |

---

## 3. Frontend (`frontend/src/`)

The code is organised **by feature**: everything about one area of the app sits in one folder.

```
frontend/src/
├── main.jsx                    Entry point: router + toast + auth providers, global CSS
├── App.jsx                     ALL page routes and who may open them (role guard)
├── api/
│   └── client.js               Axios instance (token, timeout, French error messages, FormData helper)
├── context/
│   ├── AuthContext.jsx         Logged-in user, login / register / logout, `can(role)`
│   └── ToastContext.jsx        `notify(message, type)` toasts (+ loading-error toasts)
├── components/                 Shared building blocks used by many features
│   ├── layout/
│   │   ├── AppLayout.jsx       Sidebar, top bar, search, notifications badge, mobile drawer
│   │   └── menu.js             Sidebar entries, sections, roles and phone bar (single source of truth)
│   └── ui/
│       ├── index.jsx           useFetch(), Async (loading / error / content), Field, Modal, Confirm, SearchInput, FilterBar, StatCard, badges, money()…
│       ├── Brand.jsx           The LOOKIA logo (only one)
│       ├── Menu.jsx            « Plus » menu for secondary actions
│       ├── Picture.jsx         Brand images (AVIF / WebP, sizes in images.json)
│       ├── Icon.jsx            All icons (Lucide, add new ones here)
│       ├── Charts.jsx          Line / bar / doughnut charts (validated colour order)
│       └── CrudPage.jsx        Generic list + add/edit/delete page (categories, suppliers, customers)
├── features/
│   ├── auth/                   Login, Register, ForgotPassword, ResetPassword, AuthShell (shared frame)
│   ├── dashboard/              Dashboard (home), Stats
│   ├── stock/                  Products, ProductDetail, ProductForm, Categories, Suppliers, Movements, MovementForm
│   ├── sales/                  Sales, SaleDetail, Purchases, Customers, OrderForm (sale & purchase form)
│   ├── tryon/                  TryOn (virtual try-on page), ShareDialog
│   ├── studio/                 AI Instagram Studio
│   │   ├── Studio.jsx          Create a project + history
│   │   ├── StudioEditor.jsx    Editor (AI texts, slides, design, backgrounds, export, publish)
│   │   ├── BrandKitModal.jsx   Logo, colours, fonts, tone
│   │   ├── studio.css          Studio-only styles (loaded with the Studio pages)
│   │   └── engine/             Pure logic, no React:
│   │       ├── render.js       Draws every template/slide on a canvas (+ unit tests)
│   │       ├── fonts.js        Google Fonts loading, brand font
│   │       ├── assets.js       Loads images through the API (keeps the canvas exportable)
│   │       ├── cutout.js       Starts background removal in a Web Worker (GPU → CPU fallback)
│   │       └── cutout.worker.js The AI model running in the browser
│   ├── social/                 SocialAccounts, Publications, Calendar, PublicationForm
│   ├── account/                Profile, Settings (shop + team), Notifications
│   ├── admin/                  AdminDashboard, AdminUsers, AdminSettings (+ integrations status)
│   └── public/                 Landing (home page for visitors) + TryOnDemo, HeroVideo, AmbientClip, landing.css; Legal (texts in legalTexts.js); NotFound
└── styles/
    └── lookia.css              The design system (tokens, components, layouts, responsive, motion)
```

Tests live next to the code they test (`*.test.js`), run with `npm test`.

### 3.1 The design system (`styles/lookia.css`)
- **Tokens** at the top (`:root`): colours (`--primary`, `--text`, `--muted`, status colours), radii, shadows, fonts (`--font` Geist, `--display` Fraunces for page titles and key moments), type scale (`--fs-*`, 12 px minimum), radii (`--radius-*`) and spacing (`--sp-*`): use the scales, never raw values, motion (`--ease-out`, `--dur-fast`, `--dur`, `--dur-enter`, `--stagger`).
- **Colour rule:** terracotta (`btn-primary`) marks the one main action of a screen; every other button is neutral.
- **Lists:** filters live in the address (`hooks/useUrlFilters.js`); `Async` shows the placeholder, the error with « Réessayer », or the content; phones get two-line rows (`row-cards`) instead of tables.
- **Use the existing classes** instead of inline styles: `card`, `btn btn-primary|btn-secondary|btn-outline|btn-danger|btn-sm`, `icon-btn`, `input`, `select`, `textarea`, `field`, `form-grid`, `chips/chip`, `badge badge-*`, `alert alert-*`, `table-wrap/table`, `empty-state`, `toolbar`, `grid grid-2|3|4`, `row`, `stack`.
- Rules followed: edges come from soft shadows (`--ring`, `--shadow`), not hard borders; buttons give press feedback (`:active` scale); hover effects only exist on devices with a real mouse; animations use `transform`/`opacity`, stay under 250 ms and respect "reduce motion".

---

## 4. Where to add things

| I want to… | Do this |
|---|---|
| Add a new **page** | Create `features/<area>/MyPage.jsx` → add a `<Route>` in `App.jsx` (with `g(roles, …)` for permissions) → add an entry in `components/layout/menu.js` |
| Add a simple **list/CRUD page** | Reuse `components/ui/CrudPage.jsx` (see `features/stock/Categories.jsx`, 10 lines) |
| Add an **API endpoint** | Route in `backend/routes/api.php` (inside the right role group) → method in a controller → rules in a service if non-trivial |
| Add a **database table/column** | `php artisan make:migration ...` → model in `app/Models` (with `BelongsToMerchant` if it belongs to a shop) → re-export `database/lookia_schema.sql` |
| Add an **AI provider** | Try-on: a class implementing `TryOnProvider` + register it in `TryOnManager`. Studio text: add an entry in `AiTextService::DRIVERS`. Images: a method in `ImageGenService` |
| Add a **social platform** | A publisher implementing `SocialPublisher` + OAuth flow in `OAuthService` + `PublicationService::publisher()` |
| Add a **setting** for the admin | Validate it in `AdminController::saveSettings` → field in `features/admin/AdminSettings.jsx` → read it with `Setting::get('key', default)` |
| Add an **icon** | Map a Lucide icon to a name in `components/ui/Icon.jsx` |
| Change LOOKIA's **own posts** | `docs/social/posts.json` → `node docs/social/render.mjs` → `php artisan lookia:import-drafts <shop e-mail>` (drafts only) |
| Add a **scheduled task** | `Schedule::command(...)` in `backend/routes/console.php` |
| Add a **test** | Backend: `backend/tests/Feature/*Test.php` (use `Http::fake` for external APIs). Frontend: `*.test.js` next to the file |
| Translate a **validation message** | `backend/lang/fr/validation.php` (messages and field names) |

---

## 5. Conventions
- **Language:** user-facing text in French; code, comments and documentation in English (older comments may be in French).
- **Naming:** React components `PascalCase.jsx`; helpers `camelCase.js`; PHP classes `PascalCase`; database tables `snake_case` plural.
- **Secrets:** only in `backend/.env`. The frontend never receives an API key; it only knows `VITE_API_URL`.
- **No fake results:** if a service is not configured or fails, the UI says so clearly. Never add demo/mock data to the real flows.
- **Git:** the original project is on branch `main` (commit "Baseline"); the redesign is on branch `redesign`.
