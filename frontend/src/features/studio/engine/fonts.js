/** Polices Google Fonts proposées (licence OFL, usage commercial libre) + police de marque importée. */
export const FONTS = [
  'Playfair Display', 'DM Serif Display', 'Cormorant Garamond', 'Instrument Serif', 'Bodoni Moda',
  'Inter', 'Montserrat', 'Poppins', 'DM Sans', 'Space Grotesk', 'Outfit',
  'Bebas Neue', 'Anton', 'Archivo Black', 'Syne', 'Cairo', 'Tajawal',
]
export const BRAND_FONT = 'LookiaBrandFont'

const loaded = new Set()

/** Charge une police Google (graisses 400 et 700) et attend qu'elle soit utilisable par le canvas. */
export async function ensureFont(family) {
  if (!family || family === BRAND_FONT || loaded.has(family)) return
  const id = `gf-${family.replace(/\s+/g, '-')}`
  if (!document.getElementById(id)) {
    const link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@400;700&display=swap`
    document.head.appendChild(link)
    await new Promise((res) => { link.onload = res; link.onerror = res })
  }
  try { await Promise.all([document.fonts.load(`400 40px "${family}"`), document.fonts.load(`700 40px "${family}"`)]) } catch { /* police de repli */ }
  loaded.add(family)
}

/** Police de marque importée (woff2/ttf/otf), servie par l'API. */
export async function loadBrandFont(arrayBuffer) {
  const face = new FontFace(BRAND_FONT, arrayBuffer)
  await face.load()
  document.fonts.add(face)
}
