# Brand images: what exists, what remains

Every image of the public pages is shown by `frontend/src/components/ui/Picture.jsx` (AVIF / WebP, two widths). Origins and
licences: `frontend/public/assets/brand/CREDITS.md`.

**Art direction:** warm late-day light; ivory, sand, terracotta and deep green; contemporary Moroccan setting; adult women of
varied looks; no logo or readable text. Each face, hand and fabric is checked before use.

| Status | Images |
|---|---|
| Licensed photo, retouched | `hero-model`, `hero-garment`, `hero-result`: one real photo, dress recoloured for the "before" side (script `hero.mjs`, see below) |
| Licensed photo | `cap-*`, `etape-*`, `format-*`, `post-feed`, `type-robes`, `type-caftans`, `type-chemises`, `auth-login`, `auth-register`, `auth-password`, `auth-reset` |
| Licensed clip and its still | `type-boutique`, `cta-boutique` |

**Decision of 12 December 2026:** the homepage shows real photographs and footage, not AI images or drawings.

**To create AI images again:** put a free key in `backend/.env` (`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`, or `HF_TOKEN`).
Without one, the free quota allowed three images per day. Sources, prompts and scripts are kept outside the repository in
`D:/Devlopmment/LOOKIA-originals/brand-images/` (first set) and `D:/Devlopmment/LOOKIA-originals/homepage-photos/` (photos and clips).
