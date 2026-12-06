# LOOKIA: Final redesign report

> Historical report of the first redesign. Since then the accent is Terracotta and every heading uses Fraunces (see `frontend/src/styles/lookia.css`).

Branch: `redesign` (never merged into `main`). Approved reference: the 10 mockups plus the mobile row
(https://claude.ai/artifact/AEEcz93azWk5cV5xRrA4Hn).

## 1. What changed

### Design system (applies to every screen)
- **Modern Luxury Fashion-Tech identity**: warm ivory, charcoal and bronze. Instrument Serif for headings, Geist for the interface.
- **Semantic tokens** in `styles/lookia.css` for every colour (backgrounds, surfaces, text, accent, status, overlay, charts). `<html data-theme>` switches all of them, so every page follows the theme, including pages whose JSX was not rewritten (Sales, Purchases, Customers, Calendar, Admin, Settings…).
- **Light / Dark / System themes**:
  - `context/ThemeContext.jsx` stores the preference in `localStorage` and follows live OS changes in "System" mode.
  - An inline script in `index.html` applies the theme before first paint, so the wrong theme never flashes.
  - `components/ui/ThemeToggle.jsx` puts the switch in the app topbar, the homepage navigation (and its mobile menu) and the login and sign-up pages.
- **Existing identity kept**: the "L" monogram, the "LOOKIA · Smart Store" wordmark and the French copy.
- **Components restyled** (all class names kept): cards, buttons, inputs, chips, badges with status dots, tables, modals, toasts, empty states, upload zones and pickers.
- **New shared pieces**: segmented control, option cards, ratio buttons, product thumbnail with an icon fallback, stock meter and an indeterminate progress bar.
- **Charts** (`components/ui/Charts.jsx`) read the active theme's tokens and redraw when the theme changes.

### App shell (`components/layout/`)
- **Navigation**: flat sections as in the mockup (Pilotage, Catalogue, Commerce, Création IA, Diffusion, Administration, Compte), with an "IA" tag on AI entries. Role rules are identical to before (`menu.js`).
- **Mobile and tablet (≤ 960 px)**: the sidebar becomes an off-canvas drawer.
  - Hamburger button with `aria-expanded`.
  - Backdrop that closes on click; close button inside the drawer; Escape closes it.
  - Page scroll is locked while it is open. Focus moves into the drawer and back to the hamburger.
  - It closes automatically on navigation and when the window grows back to desktop width.
  - Product search sits inside the drawer on phones.
- **Tables to cards**: `stackTables.js` copies each column header onto its cells, and on phones (≤ 640 px) every table in the app becomes labelled cards with no horizontal scrolling. Products and Dashboard use purpose-built image cards instead.
- **Touch targets**: 44 px minimum on touch layouts (nav links, buttons, inputs), and 16 px form text so iOS does not zoom into fields.

### Redesigned screens

**Homepage** (`features/public/Landing.jsx`, `landing.css`)
- Contents: navigation, hero with an editorial photo collage, publishing strip, features, the AI section, the four steps, showcase, social networks, closing call to action and footer, all in both themes.
- Still connected to the real public APIs:
  - `/public/showcase` shows real shop products when shops choose to expose them. Otherwise it shows catalogue categories, without prices.
  - `/public/platform` controls whether sign-up is offered and whether the AI service is available.
- The AI section shows the two inputs (person photo and garment) and an explicit "computed by the AI service · never simulated" slot. No image is presented as an AI result.

**Dashboard** (`features/dashboard/Dashboard.jsx`). All figures come from the API:
- **KPIs** come from `/dashboard`, with sparklines drawn from the real 30-day sales and 6-month marketing series.
- **Sales chart** comes from `/dashboard`.
- **Stock-alert thumbnails** come from `/products` (`/dashboard` returns names only).
- **"Meilleures ventes"** comes from `/stats` (`top_products`) and is shown to merchants only.
- **Unchanged features**: recent sales (a table on desktop, cards on mobile), recent activity, shortcuts and the marketing chart.

**Products** (`features/stock/Products.jsx`)
- Summary tiles from `/dashboard`; the low-stock and out-of-stock tiles apply the matching filter.
- Toolbar: Active/Archived tabs, search, category filter and stock chips. All filters stay in the URL, as before.
- Desktop table with thumbnails, a stock meter against the alert threshold and a shortcut to Virtual Try-On (merchants only). Mobile uses image cards.

**AI Virtual Try-On** (`features/tryon/TryOn.jsx`)
- Three step cards (person, garment, options with quality cards and format buttons).
- New **Résultat** panel that follows the generation the API returned when it was launched:
  - empty state before any launch;
  - pending or processing state with the server status and elapsed time;
  - the real `result_url` once completed;
  - the service's own error message and Relancer on failure.
- The history only ever shows images returned by the service.
- Every API call, the polling, the consent flow at photo import, sharing, download and deletion are unchanged.

**AI Instagram Studio** (`features/studio/Studio.jsx`, `studio.css`)
- Source tabs (Produits, Essayages IA, Importer), format cards (the three formats the backend supports), brief form, brand card and history.
- New **live preview** for Post (4:5), Story (9:16) and Carousel (with dots and slide count). It shows the image the user actually selected, plus the brand, product name and price they entered.
- The caption is an explicit placeholder until the AI writes it in the editor. Project creation still goes through the existing `/studio/projects` AI flow.

**Auth pages** (`features/auth/AuthShell.jsx`): editorial photo panel, theme switch, and a brand header on mobile.

### Photography
- 13 real photographs from Unsplash, under the Unsplash License, each verified on its photo page, in `frontend/public/assets/photos/`. `CREDITS.md` gives photographer, source page and licence for every file.
- They are used only on public pages (homepage, auth). Inside the app every image comes from the API. The stock "person" photo is never used as a Try-On input or shown as a result.

### Bugs fixed along the way
- **Products pagination**: the old `setFilter` deleted `page` even when pagination itself called it, so next and previous never worked. Fixed.
- **Products at tablet width**: a visually hidden table header label escaped its scroll container and widened the page by 12 px. `.table-wrap` is now its containing block.
- React warning: `fetchpriority` changed to `fetchPriority`.

## 2. Files
Modified:
- `frontend/index.html`
- `frontend/src/main.jsx`
- `frontend/src/styles/lookia.css`
- `frontend/src/components/layout/AppLayout.jsx`, `menu.js`, `menu.test.js`
- `frontend/src/components/ui/Charts.jsx`, `Icon.jsx`, `index.jsx`
- `frontend/src/features/auth/AuthShell.jsx`
- `frontend/src/features/dashboard/Dashboard.jsx`
- `frontend/src/features/public/Landing.jsx`, `landing.css`
- `frontend/src/features/stock/Products.jsx`
- `frontend/src/features/studio/Studio.jsx`, `studio.css`
- `frontend/src/features/tryon/TryOn.jsx`

New:
- `frontend/src/context/ThemeContext.jsx`, `theme.test.js`
- `frontend/src/components/ui/ThemeToggle.jsx`
- `frontend/src/components/layout/stackTables.js`, `stackTables.test.js`
- `frontend/public/assets/photos/*` (13 photos and `CREDITS.md`, committed earlier as a checkpoint)

Not modified: the backend, database, migrations, API routes and controllers, authentication, and business logic (`git diff -- backend` is empty). No dependency was added to the project.

## 3. Tests
| Check | Result |
|---|---|
| Unit tests (`npm test`) | 21/21 pass (17 existing + 4 new: theme resolution, table labelling, menu sections) |
| Lint (`npm run lint`) | 0 errors, 28 warnings, the same as before the redesign (all in existing patterns) |
| Production build (`npm run build`) | OK |
| End-to-end, real app against the local Laravel API, headless Chrome | **334/334 checks pass** |

The end-to-end suite was read-only: no data was created, edited or deleted, and no AI generation was launched. It covered:
- the homepage at 1440, 1024, 768 and 390 px in light and dark (rendering, images, no horizontal overflow, no console errors, mobile menu);
- the theme switch (light, dark, system, persistence, live OS change);
- all 17 merchant routes on desktop, tablet and mobile in both themes (rendering, theme, overflow, errors, failed API calls);
- the drawer (hidden by default, hamburger, scroll lock, focus, Escape, backdrop, close button, link navigation, search, 44 px links);
- mobile table cards and Products cards;
- Products filters in the URL;
- Try-On honesty (results only from the API, no stock photo, Generate disabled until ready);
- Studio previews for Post, Story and Carousel, and the caption placeholder;
- stock-manager menu and guarded routes;
- admin pages on desktop and mobile;
- the login page.

## 4. Notes
- The demo products have no photos, so inside the app their thumbnails show the neutral image icon. Real product photos appear automatically once uploaded.
- One test session token was left in the local database after an interrupted probe. Logging out of all sessions removes it, as does deleting the most recent token for `demo@lookia.ma`.
- The over-500 kB chunk notice at build time concerns the existing main bundle and the in-browser cutout model; it is unrelated to the redesign.
