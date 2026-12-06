/**
 * Output formats of a try-on result. The AI image is generated once; every format is derived from it
 * by post-processing (backend ImageTools::render), never by a new generation. The sizes below mirror
 * ImageTools::TARGETS so the live CSS preview has exactly the proportions of the downloaded file.
 */
export const FORMATS = {
  original: { label: 'Original', ratio: null, size: 'Format de la photo', shape: [18, 22] },
  square: { label: '1:1', ratio: 1, size: '1080 × 1080 px', shape: [18, 18] },
  portrait: { label: '4:5', ratio: 4 / 5, size: '1080 × 1350 px', shape: [17, 21] },
  vertical: { label: '9:16', ratio: 9 / 16, size: '1080 × 1920 px', shape: [13, 23] },
  landscape: { label: '16:9', ratio: 16 / 9, size: '1920 × 1080 px', shape: [24, 14] },
}

export const FILLS = { blur: 'Fond flou', solid: 'Couleur unie' }

/** Width / height of the frame: fixed for social formats, the uploaded photo's ratio for "original". */
export const ratioOf = (format, sourceRatio, naturalRatio) => FORMATS[format]?.ratio || sourceRatio || naturalRatio || 4 / 5

/** Ratio of the person photo recorded by the backend (null for older generations). */
export const sourceRatioOf = (g) => (g?.source_width && g?.source_height ? g.source_width / g.source_height : null)

/**
 * Storage URLs are absolute (APP_URL); the app also serves them same-origin under /storage
 * (Vite proxy), which lets the canvas read their pixels for the solid edge colour.
 */
export function sameOriginPath(url) {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url
  try {
    const u = new URL(url, window.location.href)
    return u.pathname.startsWith('/storage/') ? u.pathname + u.search : url
  } catch { return url }
}

/** Average colour of the image border, as used by the backend "solid" fill. */
export function edgeColor(img, size = 32) {
  const c = document.createElement('canvas')
  c.width = size; c.height = size
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, size, size)
  const d = ctx.getImageData(0, 0, size, size).data // throws on a cross-origin image: caller falls back
  let r = 0; let g = 0; let b = 0; let n = 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x !== 0 && y !== 0 && x !== size - 1 && y !== size - 1) continue
      const i = (y * size + x) * 4
      r += d[i]; g += d[i + 1]; b += d[i + 2]; n++
    }
  }
  return `rgb(${Math.round(r / n)} ${Math.round(g / n)} ${Math.round(b / n)})`
}

/** Processing stages reported by the backend job (GenerateTryOnImage). */
export const STAGES = [['analysis', 'Analyse de la photo'], ['garment', 'Ajustement du vêtement'], ['finalizing', 'Finalisation']]

/** Index of the current stage: -1 while queued, 3 when done. */
export function stageIndex(g) {
  if (!g) return -1
  if (g.status === 'completed') return STAGES.length
  if (g.status !== 'processing') return -1
  return Math.max(0, STAGES.findIndex(([k]) => k === g.stage))
}
