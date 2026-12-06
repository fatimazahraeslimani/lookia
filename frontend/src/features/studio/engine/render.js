/**
 * Moteur de rendu des visuels Instagram (canvas 2D) : 100 % local, déterministe et modifiable.
 * Entrées : design (modèle, couleurs, polices, textes par diapositive) + ressources (photo, détourage IA,
 * fonds IA, logo). Le logo est toujours dessiné en « contain » : jamais recadré ni déformé.
 */
import { BRAND_FONT } from './fonts'

export const TEMPLATES = {
  editorial: 'Éditorial',
  bold: 'Impact',
  frame: 'Cadre',
  split: 'Duo',
  minimal: 'Épuré',
}
/** Noms affichés des palettes (clés internes conservées pour les designs enregistrés). */
export const PALETTE_LABELS = { marque: 'Ma marque', image: 'Couleurs de la photo', noir: 'Noir et or', lilas: 'Lilas', sable: 'Sable', ocean: 'Océan' }
export const LOGO_POSITIONS = { 'top-left': 'Haut gauche', 'top-center': 'Haut centre', 'top-right': 'Haut droite', 'bottom-left': 'Bas gauche', 'bottom-center': 'Bas centre', 'bottom-right': 'Bas droite' }
export const SLIDE_KINDS = { cover: 'Couverture', benefit: 'Avantage', detail: 'Détail', offer: 'Offre', cta: 'Appel à l\'action' }

// ------------------------------------------------------------------ Couleurs
const hexToRgb = (h) => { const n = parseInt((h || '#000000').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const rgbToHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
export const luminance = (h) => { const [r, g, b] = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const readableOn = (bg) => (luminance(bg) > 0.42 ? '#141414' : '#ffffff')
const mix = (a, b, t) => { const x = hexToRgb(a); const y = hexToRgb(b); return rgbToHex(...x.map((v, i) => v + (y[i] - v) * t)) }
const rgba = (h, a) => { const [r, g, b] = hexToRgb(h); return `rgba(${r},${g},${b},${a})` }

/** Palette extraite de l'image (couleur dominante saturée + tons clair/foncé). */
export function extractPalette(img) {
  const c = document.createElement('canvas'); c.width = 48; c.height = 48
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 48, 48)
  const d = x.getImageData(0, 0, 48, 48).data
  const buckets = new Map()
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]]
    const max = Math.max(r, g, b); const min = Math.min(r, g, b)
    const sat = max ? (max - min) / max : 0
    const key = (r >> 4) << 8 | (g >> 4) << 4 | (b >> 4)
    const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0, sat: 0, l: 0 }
    e.n++; e.r += r; e.g += g; e.b += b; e.sat += sat; e.l += (max + min) / 510
    buckets.set(key, e)
  }
  const list = [...buckets.values()].map((e) => ({ hex: rgbToHex(e.r / e.n, e.g / e.n, e.b / e.n), n: e.n, sat: e.sat / e.n, l: e.l / e.n }))
  const vivid = list.filter((e) => e.sat > 0.25 && e.l > 0.15 && e.l < 0.85).sort((a, b) => b.n * (0.5 + b.sat) - a.n * (0.5 + a.sat))
  const primary = (vivid[0] || list.sort((a, b) => b.n - a.n)[0] || { hex: '#6246ea' }).hex
  const accent = (vivid.find((e) => Math.abs(luminance(e.hex) - luminance(primary)) > 0.12) || { hex: mix(primary, '#ffffff', 0.45) }).hex
  return { primary: mix(primary, '#000000', 0.15), secondary: mix(primary, '#ffffff', 0.86), accent, text: '#141414' }
}

export const PRESET_PALETTES = {
  noir: { primary: '#141414', secondary: '#f4efe8', accent: '#c9a36b', text: '#141414' },
  lilas: { primary: '#5b3fd6', secondary: '#f1edfd', accent: '#ffb547', text: '#1c1f2e' },
  sable: { primary: '#8a5a3b', secondary: '#f6eee4', accent: '#2f4f4f', text: '#2b1d14' },
  ocean: { primary: '#0f4c5c', secondary: '#e8f3f1', accent: '#ff7f50', text: '#10262c' },
}

// ------------------------------------------------------------------ Outils de dessin
function font(family, size, weight = 700) {
  const f = family === BRAND_FONT ? `"${BRAND_FONT}"` : `"${family}"`
  return `${weight} ${Math.round(size)}px ${f}, "Inter", system-ui, sans-serif`
}

function wrap(ctx, text, maxW) {
  const lines = []
  for (const para of String(text || '').split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word
      if (ctx.measureText(test).width <= maxW || !line) { line = test } else { lines.push(line); line = word }
      // mot plus long que la ligne : coupé
      while (ctx.measureText(line).width > maxW && line.length > 4) {
        let cut = line.length - 1
        while (cut > 1 && ctx.measureText(line.slice(0, cut) + '-').width > maxW) cut--
        lines.push(line.slice(0, cut) + '-'); line = line.slice(cut)
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

/** Ajuste la taille du texte pour tenir dans maxW × maxLines (réduction progressive). */
function fit(ctx, text, family, size, maxW, maxLines, weight = 700, min = 18) {
  let s = size
  for (; s > min; s *= 0.92) {
    ctx.font = font(family, s, weight)
    const lines = wrap(ctx, text, maxW)
    if (lines.length <= maxLines) return { lines, size: s }
  }
  ctx.font = font(family, min, weight)
  const lines = wrap(ctx, text, maxW)
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…' }
  return { lines, size: min }
}

/** Écrit un bloc de texte ; renvoie la hauteur utilisée. */
function text(ctx, str, { x, y, maxW, family, size, weight = 700, color, align = 'left', maxLines = 3, lh = 1.12, upper = false, spacing = 0, baseline = 'top' }) {
  if (!str) return 0
  const t = upper ? String(str).toUpperCase() : String(str)
  const rtl = /[֐-ࣿ]/.test(t)
  const { lines, size: s } = fit(ctx, t, family, size, maxW, maxLines, weight)
  ctx.save()
  ctx.font = font(family, s, weight)
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'top'
  ctx.direction = rtl ? 'rtl' : 'ltr'
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing * s}px`
  const total = lines.length * s * lh
  const y0 = baseline === 'bottom' ? y - total : baseline === 'middle' ? y - total / 2 : y
  lines.forEach((l, i) => ctx.fillText(l, x, y0 + i * s * lh))
  ctx.restore()
  return total
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}

/** Image en « cover » dans un rectangle (recadrage centré, focus vertical optionnel). */
function cover(ctx, img, x, y, w, h, { blur = 0, focusY = 0.5, zoom = 1, ox = 0, oy = 0 } = {}) {
  if (!img) return
  const iw = img.width; const ih = img.height
  const s = Math.max(w / iw, h / ih) * zoom
  const dw = iw * s; const dh = ih * s
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  if (blur) { ctx.filter = `blur(${blur}px)`; }
  const pad = blur ? blur * 2 : 0
  ctx.drawImage(img, x + (w - dw) / 2 + ox * w - pad, y + (h - dh) * focusY + oy * h - pad, dw + pad * 2, dh + pad * 2)
  ctx.restore()
}

/** Image entière dans un rectangle (« contain »), sans aucune déformation. */
function contain(ctx, img, x, y, w, h, alignX = 0.5, alignY = 0.5) {
  if (!img) return null
  const s = Math.min(w / img.width, h / img.height)
  const dw = img.width * s; const dh = img.height * s
  const dx = x + (w - dw) * alignX; const dy = y + (h - dh) * alignY
  ctx.drawImage(img, dx, dy, dw, dh)
  return { x: dx, y: dy, w: dw, h: dh }
}

function pill(ctx, label, { x, y, family, size, bg, color, align = 'center', padX = 0.9, padY = 0.55 }) {
  if (!label) return { w: 0, h: 0 }
  ctx.save()
  ctx.font = font(family, size, 700)
  const tw = ctx.measureText(label).width
  const w = tw + size * padX * 2; const h = size * (1 + padY * 2)
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
  ctx.fillStyle = bg; roundRect(ctx, x0, y, w, h, h / 2); ctx.fill()
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(label, x0 + w / 2, y + h / 2 + size * 0.04)
  ctx.restore()
  return { w, h, x: x0 }
}

function badge(ctx, label, { cx, cy, r, family, bg, color, rot = -12 }) {
  if (!label) return
  ctx.save()
  ctx.translate(cx, cy); ctx.rotate((rot * Math.PI) / 180)
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill()
  text(ctx, label, { x: 0, y: 0, maxW: r * 1.6, family, size: r * 0.5, color, align: 'center', maxLines: 2, baseline: 'middle', lh: 1 })
  ctx.restore()
}

function scrim(ctx, x, y, w, h, color, from, to, dir = 'down') {
  const g = dir === 'down' ? ctx.createLinearGradient(0, y, 0, y + h) : ctx.createLinearGradient(0, y + h, 0, y)
  g.addColorStop(0, rgba(color, from)); g.addColorStop(1, rgba(color, to))
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h)
}

/** Produit : détourage (avec ombre portée) ou photo. */
function drawProduct(ctx, A, d, box, { shadow = true } = {}) {
  const p = d.product || {}
  const useCut = p.cutout && A.cutout
  const img = useCut ? A.cutout : A.source
  if (!img) return null
  const sc = p.scale || 1
  const w = box.w * sc; const h = box.h * sc
  const x = box.x + (box.w - w) / 2 + (p.x || 0) * box.w
  const y = box.y + (box.h - h) + (p.y || 0) * box.h
  ctx.save()
  if (useCut && shadow && p.shadow !== false) {
    // ombre au sol + ombre portée douce
    const fit = Math.min(w / img.width, h / img.height)
    const gw = img.width * fit * 0.8
    const g = ctx.createRadialGradient(x + w / 2, y + h, 2, x + w / 2, y + h, gw / 2)
    g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g; ctx.save(); ctx.translate(x + w / 2, y + h); ctx.scale(1, 0.12); ctx.beginPath(); ctx.arc(0, 0, gw / 2, 0, Math.PI * 2); ctx.restore(); ctx.fill()
    ctx.shadowColor = 'rgba(0,0,0,.30)'; ctx.shadowBlur = box.w * 0.05; ctx.shadowOffsetY = box.w * 0.02
  }
  const r = useCut ? contain(ctx, img, x, y, w, h, 0.5, 1) : null
  ctx.restore()
  if (!useCut) {
    ctx.save(); roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.04); ctx.clip(); cover(ctx, img, x, y, w, h, { focusY: 0.35 }); ctx.restore()
    return { x, y, w, h }
  }
  return r
}

/**
 * Zones protégées d'une story (9:16) : Instagram et Facebook y affichent le nom du compte (haut)
 * et la zone de réponse (bas). Logo, prix et bouton restent en dehors.
 */
const zone = (W, H, s) => (H / W > 1.6 ? { top: 250 * s, bottom: 340 * s } : { top: 0, bottom: 0 })

/** Prix en pastille, en haut à droite (sous le logo s'il est à droite), dans la zone visible. */
function priceTag(ctx, d, sl, W, H, s, pal, F) {
  if (!sl.price) return
  const z = zone(W, H, s)
  const logoRight = d.logo?.show !== false && (d.logo?.position || 'top-left') === 'top-right'
  pill(ctx, sl.price, { x: W - 64 * s, y: Math.max(64 * s, z.top) + (logoRight ? 120 * s : 0), family: F.body, size: 36 * s, bg: pal.accent, color: readableOn(pal.accent), align: 'right' })
}

function drawLogo(ctx, A, d, W, H, s, fallbackColor) {
  const L = d.logo || {}
  if (L.show === false) return
  const pos = L.position || 'top-left'
  const m = 56 * s
  const z = zone(W, H, s)
  const bw = 230 * s * (L.size || 1); const bh = 96 * s * (L.size || 1)
  const x = pos.endsWith('left') ? m : pos.endsWith('right') ? W - m - bw : (W - bw) / 2
  const y = pos.startsWith('top') ? Math.max(m, z.top) : H - Math.max(m, z.bottom) - bh
  const ax = pos.endsWith('left') ? 0 : pos.endsWith('right') ? 1 : 0.5
  if (A.logo) {
    if (L.plate) {
      const sc = Math.min(bw / A.logo.width, bh / A.logo.height); const lw = A.logo.width * sc; const lh = A.logo.height * sc; const pad = 16 * s
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.92)'; roundRect(ctx, x + (bw - lw) * ax - pad, y + (bh - lh) / 2 - pad, lw + pad * 2, lh + pad * 2, 14 * s); ctx.fill(); ctx.restore()
    }
    contain(ctx, A.logo, x, y, bw, bh, ax, 0.5)
  } else if (A.brandName) {
    text(ctx, A.brandName, { x: x + bw * ax, y: y + bh / 2, maxW: bw * 1.4, family: d.fonts?.heading || 'Inter', size: 40 * s, color: fallbackColor, align: ax === 0 ? 'left' : ax === 1 ? 'right' : 'center', maxLines: 1, baseline: 'middle', upper: true, spacing: 0.12 })
  }
}

function background(ctx, A, d, W, H, pal, { allowPhoto = true } = {}) {
  const bg = d.background || {}
  const ai = bg.mode === 'ai' && A.backgrounds?.[bg.assetId]
  if (ai) { cover(ctx, ai, 0, 0, W, H, { blur: (bg.blur || 0) * W / 1080 }); return 'image' }
  if (bg.mode === 'photo' && allowPhoto && A.source) { cover(ctx, A.source, 0, 0, W, H, { blur: Math.max(18, (bg.blur || 0)) * W / 1080 }); return 'image' }
  if (bg.mode === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, pal.secondary); g.addColorStop(1, mix(pal.primary, pal.secondary, 0.35))
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); return 'color'
  }
  ctx.fillStyle = bg.color || pal.secondary; ctx.fillRect(0, 0, W, H); return 'color'
}

// ------------------------------------------------------------------ Modèles de couverture
function coverEditorial(ctx, A, d, sl, W, H, s, pal, F) {
  const kind = background(ctx, A, d, W, H, pal)
  const useCut = d.product?.cutout && A.cutout
  if (!useCut) cover(ctx, A.source, 0, 0, W, H, { focusY: 0.3 })
  const onImage = kind === 'image' || !useCut
  const tc = onImage ? '#ffffff' : pal.text
  if (onImage) { scrim(ctx, 0, 0, W, H * 0.42, '#000000', 0.55, 0); scrim(ctx, 0, H * 0.72, W, H * 0.28, '#000000', 0, 0.5) }
  if (useCut) drawProduct(ctx, A, d, { x: W * 0.1, y: H * 0.3, w: W * 0.8, h: H * 0.6 })
  const z = zone(W, H, s)
  const top = z.top ? z.top + 120 * s : 150 * s
  const hh = text(ctx, sl.headline, { x: W / 2, y: top, maxW: W - 140 * s, family: F.heading, size: 104 * s, color: tc, align: 'center', maxLines: 2 })
  text(ctx, sl.subline, { x: W / 2, y: top + hh + 22 * s, maxW: W - 220 * s, family: F.body, size: 38 * s, weight: 400, color: tc, align: 'center', maxLines: 2, lh: 1.3 })
  pill(ctx, sl.cta, { x: W / 2, y: H - Math.max(150 * s, z.bottom + 40 * s), family: F.body, size: 34 * s, bg: pal.accent, color: readableOn(pal.accent) })
  badge(ctx, sl.badge, { cx: W - 150 * s, cy: H * 0.33, r: 88 * s, family: F.heading, bg: pal.accent, color: readableOn(pal.accent) })
  priceTag(ctx, d, sl, W, H, s, pal, F)
  return tc
}

function coverBold(ctx, A, d, sl, W, H, s, pal, F) {
  const useCut = d.product?.cutout && A.cutout
  if (useCut) { background(ctx, A, d, W, H, pal); drawProduct(ctx, A, d, { x: W * 0.08, y: H * 0.06, w: W * 0.84, h: H * 0.62 }) } else cover(ctx, A.source, 0, 0, W, H, { focusY: 0.25 })
  scrim(ctx, 0, H * 0.42, W, H * 0.58, '#000000', 0, 0.86)
  const m = 72 * s
  const z = zone(W, H, s)
  let y = H - Math.max(120 * s, z.bottom + 20 * s)
  const cta = sl.cta ? `${sl.cta}  →` : ''
  if (cta) { text(ctx, cta, { x: m, y, maxW: W - 2 * m, family: F.body, size: 36 * s, color: pal.accent, maxLines: 1, baseline: 'bottom' }); y -= 70 * s }
  if (sl.subline) y -= text(ctx, sl.subline, { x: m, y, maxW: W - 2 * m, family: F.body, size: 38 * s, weight: 400, color: '#ffffff', maxLines: 2, lh: 1.3, baseline: 'bottom' }) + 26 * s
  text(ctx, sl.headline, { x: m, y, maxW: W - 2 * m, family: F.heading, size: 150 * s, color: '#ffffff', maxLines: 3, lh: 0.98, upper: true, baseline: 'bottom' })
  priceTag(ctx, d, sl, W, H, s, pal, F)
  badge(ctx, sl.badge, { cx: W - 150 * s, cy: Math.max(260 * s, z.top + 230 * s), r: 80 * s, family: F.heading, bg: pal.accent, color: readableOn(pal.accent) })
  return '#ffffff'
}

function coverFrame(ctx, A, d, sl, W, H, s, pal, F) {
  const kind = background(ctx, A, d, W, H, { ...pal, secondary: d.background?.mode === 'color' ? (d.background.color || pal.primary) : pal.primary })
  const tc = kind === 'image' ? '#ffffff' : readableOn(d.background?.color || pal.primary)
  if (kind === 'image') scrim(ctx, 0, H * 0.55, W, H * 0.45, '#000000', 0, 0.65)
  const z = zone(W, H, s)
  const fw = W * 0.78; const fh = H * (z.top ? 0.5 : 0.56); const fx = (W - fw) / 2; const fy = Math.max(170 * s, z.top + 40 * s)
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 50 * s; ctx.shadowOffsetY = 20 * s
  ctx.fillStyle = '#ffffff'; roundRect(ctx, fx - 14 * s, fy - 14 * s, fw + 28 * s, fh + 28 * s, 34 * s); ctx.fill(); ctx.restore()
  ctx.save(); roundRect(ctx, fx, fy, fw, fh, 24 * s); ctx.clip()
  if (d.product?.cutout && A.cutout) { ctx.fillStyle = pal.secondary; ctx.fillRect(fx, fy, fw, fh); if (A.backgrounds?.[d.background?.assetId] && d.background?.mode === 'ai') cover(ctx, A.backgrounds[d.background.assetId], fx, fy, fw, fh); drawProduct(ctx, A, d, { x: fx + fw * 0.06, y: fy + fh * 0.05, w: fw * 0.88, h: fh * 0.92 }) } else cover(ctx, A.source, fx, fy, fw, fh, { focusY: 0.3 })
  ctx.restore()
  const ty = fy + fh + 64 * s
  const hh = text(ctx, sl.headline, { x: W / 2, y: ty, maxW: W - 160 * s, family: F.heading, size: 84 * s, color: tc, align: 'center', maxLines: 2 })
  text(ctx, sl.subline, { x: W / 2, y: ty + hh + 16 * s, maxW: W - 220 * s, family: F.body, size: 34 * s, weight: 400, color: tc, align: 'center', maxLines: 2, lh: 1.3 })
  pill(ctx, sl.cta, { x: W / 2, y: H - Math.max(130 * s, z.bottom + 30 * s), family: F.body, size: 32 * s, bg: pal.accent, color: readableOn(pal.accent) })
  badge(ctx, sl.badge, { cx: fx + fw - 10 * s, cy: fy + 10 * s, r: 80 * s, family: F.heading, bg: pal.accent, color: readableOn(pal.accent) })
  if (sl.price) pill(ctx, sl.price, { x: fx + 24 * s, y: fy + fh - 90 * s, family: F.body, size: 36 * s, bg: pal.accent, color: readableOn(pal.accent), align: 'left' })
  return tc
}

function coverSplit(ctx, A, d, sl, W, H, s, pal, F) {
  const ph = H * (H > W * 1.5 ? 0.36 : 0.4)
  ctx.fillStyle = pal.primary; ctx.fillRect(0, 0, W, ph)
  ctx.save(); ctx.beginPath(); ctx.rect(0, ph, W, H - ph); ctx.clip()
  if (d.product?.cutout && A.cutout) {
    ctx.translate(0, ph); background(ctx, A, d, W, H - ph, pal); ctx.translate(0, -ph)
    drawProduct(ctx, A, d, { x: W * 0.12, y: ph + (H - ph) * 0.05, w: W * 0.76, h: (H - ph) * 0.9 })
  } else cover(ctx, A.source, 0, ph, W, H - ph, { focusY: 0.3 })
  ctx.restore()
  const tc = readableOn(pal.primary)
  const m = 80 * s
  const z = zone(W, H, s)
  const top = Math.max((d.logo?.show !== false && (d.logo?.position || 'top-left').startsWith('top')) ? 170 * s : 90 * s, z.top ? z.top + 120 * s : 0)
  const hh = text(ctx, sl.headline, { x: m, y: top, maxW: W - 2 * m, family: F.heading, size: 96 * s, color: tc, maxLines: 2 })
  const sh = text(ctx, sl.subline, { x: m, y: top + hh + 18 * s, maxW: W * 0.7, family: F.body, size: 34 * s, weight: 400, color: tc, maxLines: 2, lh: 1.3 })
  if (top + hh + sh + 140 * s < ph) pill(ctx, sl.cta, { x: m, y: Math.min(ph - 100 * s, top + hh + sh + 50 * s), family: F.body, size: 30 * s, bg: pal.accent, color: readableOn(pal.accent), align: 'left' })
  else pill(ctx, sl.cta, { x: W / 2, y: H - Math.max(120 * s, z.bottom + 30 * s), family: F.body, size: 30 * s, bg: pal.accent, color: readableOn(pal.accent) })
  badge(ctx, sl.badge, { cx: W - 140 * s, cy: ph, r: 84 * s, family: F.heading, bg: pal.accent, color: readableOn(pal.accent) })
  if (sl.price) pill(ctx, sl.price, { x: m, y: H - Math.max(120 * s, z.bottom + 30 * s) - (sl.cta && top + 260 * s >= ph ? 90 * s : 0), family: F.body, size: 36 * s, bg: '#ffffff', color: '#141414', align: 'left' })
  return tc
}

function coverMinimal(ctx, A, d, sl, W, H, s, pal, F) {
  const kind = background(ctx, A, d, W, H, pal, { allowPhoto: false })
  const tc = kind === 'image' ? pal.text : readableOn(d.background?.color || pal.secondary)
  if (kind === 'image') {
    // voile clair derrière les textes : lisibilité quel que soit le fond IA
    const veil = readableOn(pal.text) === '#ffffff' ? '#ffffff' : '#000000'
    scrim(ctx, 0, 0, W, H * 0.34, veil, 0.82, 0); scrim(ctx, 0, H * 0.7, W, H * 0.3, veil, 0, 0.82)
  }
  const useCut = d.product?.cutout && A.cutout
  const z = zone(W, H, s)
  const top = z.top ? z.top + 110 * s : 150 * s
  const foot = Math.max(0, z.bottom - 120 * s)
  text(ctx, sl.headline, { x: W / 2, y: top, maxW: W - 200 * s, family: F.heading, size: 64 * s, color: tc, align: 'center', maxLines: 2, upper: true, spacing: 0.14, weight: 400 })
  ctx.fillStyle = tc; ctx.fillRect(W / 2 - 40 * s, top + 190 * s, 80 * s, 3 * s)
  const box = { x: W * 0.16, y: top + 230 * s, w: W * 0.68, h: H - top - 230 * s - 260 * s - foot }
  if (useCut) drawProduct(ctx, A, d, box)
  else {
    // arche (haut arrondi) contenant la photo
    ctx.save(); ctx.beginPath(); const r = box.w / 2
    ctx.moveTo(box.x, box.y + box.h); ctx.lineTo(box.x, box.y + r); ctx.arc(box.x + r, box.y + r, r, Math.PI, 0); ctx.lineTo(box.x + box.w, box.y + box.h); ctx.closePath(); ctx.clip()
    cover(ctx, A.source, box.x, box.y, box.w, box.h, { focusY: 0.3 }); ctx.restore()
  }
  text(ctx, sl.subline, { x: W / 2, y: H - 230 * s - foot, maxW: W - 220 * s, family: F.body, size: 34 * s, weight: 400, color: tc, align: 'center', maxLines: 2, lh: 1.3 })
  if (sl.cta) {
    ctx.save(); ctx.font = font(F.body, 30 * s, 700); const w = ctx.measureText(sl.cta.toUpperCase()).width; ctx.restore()
    text(ctx, sl.cta, { x: W / 2, y: H - 125 * s - foot, maxW: W, family: F.body, size: 30 * s, color: tc, align: 'center', maxLines: 1, upper: true, spacing: 0.12 })
    ctx.fillStyle = tc; ctx.fillRect(W / 2 - w * 0.62, H - 82 * s - foot, w * 1.24, 2 * s)
  }
  badge(ctx, sl.badge, { cx: W - 170 * s, cy: top + 330 * s, r: 76 * s, family: F.heading, bg: pal.accent, color: readableOn(pal.accent) })
  if (sl.price) pill(ctx, sl.price, { x: box.x + 24 * s, y: box.y + box.h - 90 * s, family: F.body, size: 36 * s, bg: pal.accent, color: readableOn(pal.accent), align: 'left' })
  return tc
}

const COVERS = { editorial: coverEditorial, bold: coverBold, frame: coverFrame, split: coverSplit, minimal: coverMinimal }

// ------------------------------------------------------------------ Diapositives de carrousel
function infoSlide(ctx, A, d, sl, W, H, s, pal, F, index, total) {
  const dark = index % 2 === 1
  const bg = dark ? pal.primary : pal.secondary
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
  const tc = readableOn(bg)
  const m = 90 * s
  // vignette produit (cercle)
  const r = 190 * s; const cx = W - m - r + 40 * s; const cy = H - m - r + 40 * s
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = dark ? pal.secondary : '#ffffff'; ctx.fill(); ctx.clip()
  if (d.product?.cutout && A.cutout) contain(ctx, A.cutout, cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7)
  else cover(ctx, A.source, cx - r, cy - r, r * 2, r * 2, { focusY: 0.3 })
  ctx.restore()
  text(ctx, String(index + 1).padStart(2, '0'), { x: m, y: 200 * s, maxW: 400 * s, family: F.heading, size: 150 * s, color: pal.accent, maxLines: 1 })
  const hh = text(ctx, sl.headline, { x: m, y: 400 * s, maxW: W - 2 * m, family: F.heading, size: 88 * s, color: tc, maxLines: 3 })
  text(ctx, sl.body || sl.subline, { x: m, y: 400 * s + hh + 34 * s, maxW: W - 2 * m - 40 * s, family: F.body, size: 40 * s, weight: 400, color: tc, maxLines: 6, lh: 1.4 })
  swipe(ctx, W, H, s, tc, index, total, F)
  return tc
}

function offerSlide(ctx, A, d, sl, W, H, s, pal, F, index, total) {
  background(ctx, A, d, W, H, { ...pal, secondary: pal.accent }, { allowPhoto: false })
  const tc = d.background?.mode === 'ai' && A.backgrounds?.[d.background.assetId] ? '#ffffff' : readableOn(pal.accent)
  if (tc === '#ffffff' && d.background?.mode === 'ai') { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H) }
  badge(ctx, sl.badge || sl.price || '%', { cx: W / 2, cy: H * 0.3, r: 200 * s, family: F.heading, bg: pal.primary, color: readableOn(pal.primary), rot: -8 })
  const hh = text(ctx, sl.headline, { x: W / 2, y: H * 0.52, maxW: W - 180 * s, family: F.heading, size: 90 * s, color: tc, align: 'center', maxLines: 2 })
  text(ctx, sl.body || sl.subline, { x: W / 2, y: H * 0.52 + hh + 26 * s, maxW: W - 220 * s, family: F.body, size: 40 * s, weight: 400, color: tc, align: 'center', maxLines: 4, lh: 1.35 })
  swipe(ctx, W, H, s, tc, index, total, F)
  return tc
}

function ctaSlide(ctx, A, d, sl, W, H, s, pal, F, index, total) {
  ctx.fillStyle = pal.primary; ctx.fillRect(0, 0, W, H)
  const tc = readableOn(pal.primary)
  const showLogo = d.logo?.show !== false
  if (showLogo && A.logo) contain(ctx, A.logo, W * 0.3, H * 0.16, W * 0.4, H * 0.14)
  else if (showLogo && A.brandName) text(ctx, A.brandName, { x: W / 2, y: H * 0.2, maxW: W - 200 * s, family: F.heading, size: 70 * s, color: tc, align: 'center', maxLines: 2, upper: true, spacing: 0.1 })
  const hh = text(ctx, sl.headline, { x: W / 2, y: H * 0.4, maxW: W - 180 * s, family: F.heading, size: 96 * s, color: tc, align: 'center', maxLines: 3 })
  text(ctx, sl.body || sl.subline, { x: W / 2, y: H * 0.4 + hh + 26 * s, maxW: W - 220 * s, family: F.body, size: 40 * s, weight: 400, color: tc, align: 'center', maxLines: 3, lh: 1.35 })
  pill(ctx, sl.cta, { x: W / 2, y: H * 0.74, family: F.body, size: 40 * s, bg: pal.accent, color: readableOn(pal.accent) })
  if (A.handle) text(ctx, '@' + A.handle, { x: W / 2, y: H * 0.86, maxW: W, family: F.body, size: 34 * s, weight: 400, color: tc, align: 'center', maxLines: 1 })
  swipe(ctx, W, H, s, tc, index, total, F, false)
  return tc
}

function swipe(ctx, W, H, s, color, index, total, F, arrow = true) {
  // indicateur de progression du carrousel
  const dot = 12 * s; const gap = 14 * s; const tw = total * dot + (total - 1) * gap
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = color; ctx.globalAlpha = i === index ? 1 : 0.3
    ctx.beginPath(); ctx.arc(W / 2 - tw / 2 + i * (dot + gap) + dot / 2, H - 70 * s, dot / 2, 0, Math.PI * 2); ctx.fill()
  }
  ctx.globalAlpha = 1
  if (arrow && index < total - 1) text(ctx, '→', { x: W - 80 * s, y: H - 70 * s, maxW: 100 * s, family: F.body, size: 48 * s, color, align: 'right', maxLines: 1, baseline: 'middle' })
}

/**
 * Dessine la diapositive `index` du design sur ctx (W × H).
 * A = { source, cutout, backgrounds: {id: image}, logo, brandName, handle }
 */
export function renderSlide(ctx, W, H, design, index, A) {
  const s = W / 1080
  const pal = { ...PRESET_PALETTES.noir, ...(design.palette || {}) }
  const F = { heading: design.fonts?.heading || 'Playfair Display', body: design.fonts?.body || 'Inter' }
  const slides = design.slides || []
  const sl = slides[index] || {}
  const total = slides.length
  ctx.save()
  ctx.clearRect(0, 0, W, H)
  let tc
  const kind = index === 0 ? 'cover' : sl.kind
  if (kind === 'cover' || total <= 1) tc = (COVERS[design.template] || coverEditorial)(ctx, A, design, sl, W, H, s, pal, F)
  else if (kind === 'offer') tc = offerSlide(ctx, A, design, sl, W, H, s, pal, F, index, total)
  else if (kind === 'cta') tc = ctaSlide(ctx, A, design, sl, W, H, s, pal, F, index, total)
  else tc = infoSlide(ctx, A, design, sl, W, H, s, pal, F, index, total)
  if (index === 0 && total > 1) swipe(ctx, W, H, s, tc, 0, total, F)
  if (kind !== 'cta') drawLogo(ctx, A, design, W, H, s, tc)
  ctx.restore()
}

/** Rendu d'une diapositive en Blob (PNG pour le téléchargement, JPEG pour la publication). */
export function slideToBlob(design, index, A, [W, H], type = 'image/png', quality = 0.95) {
  const c = document.createElement('canvas'); c.width = W; c.height = H
  renderSlide(c.getContext('2d'), W, H, design, index, A)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Export impossible'))), type, quality))
}

/** Design initial à partir du contenu IA, de l'identité de marque et de l'image. */
export function initialDesign(project, content, brand, imagePalette) {
  const c = content || {}
  const brandPal = brand?.colors && Object.keys(brand.colors).length ? brand.colors : null
  const aiPal = c.palette?.length >= 2 ? { primary: c.palette[0], secondary: mix(c.palette[2] || c.palette[1], '#ffffff', 0.55), accent: c.palette[1], text: '#141414' } : null
  const palette = { ...PRESET_PALETTES.noir, ...(imagePalette || {}), ...(aiPal || {}), ...(brandPal || {}) }
  const n = project.format === 'carousel' ? Math.max(3, c.slides?.length || project.brief?.slides_count || 5) : 1
  const slides = Array.from({ length: n }, (_, i) => {
    const src = c.slides?.[i] || {}
    return {
      kind: i === 0 ? 'cover' : (src.kind || (i === n - 1 ? 'cta' : 'benefit')),
      headline: i === 0 ? (c.headlines?.[0] || src.title || project.product?.name || '') : (src.title || ''),
      subline: i === 0 ? (c.sublines?.[0] || src.body || '') : '',
      body: i === 0 ? '' : (src.body || ''),
      cta: i === 0 || i === n - 1 ? (c.ctas?.[0] || '') : '',
      badge: i === 0 || src.kind === 'offer' ? (c.badge || '') : '',
      price: i === 0 ? (project.brief?.price || '') : '',
    }
  })
  return {
    template: project.format === 'story' ? 'bold' : 'editorial',
    palette,
    fonts: { heading: brand?.has_font ? BRAND_FONT : (brand?.heading_font || 'Playfair Display'), body: brand?.body_font || 'Inter' },
    background: { mode: 'photo', assetId: null, blur: 0, color: null },
    product: { cutout: false, scale: 1, x: 0, y: 0, shadow: true },
    logo: { show: true, position: 'top-left', size: 1, plate: false },
    slides,
    captionIndex: 0,
  }
}

/** Variantes de design proposées (modèle × palette). */
export function variations(design, palettes) {
  const out = []
  const keys = Object.keys(palettes)
  Object.keys(TEMPLATES).forEach((t, i) => {
    out.push({ template: t, paletteKey: 'current', palette: design.palette })
    const k = keys[i % keys.length]
    if (k) out.push({ template: t, paletteKey: k, palette: palettes[k] })
  })
  return out
}
