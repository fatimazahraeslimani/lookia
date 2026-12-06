import JSZip from 'jszip'
import { downloadBlob, fetchBlob, slug } from './engine/assets'

/** Formats du Studio (dimensions : StudioProject::FORMATS côté serveur). */
export const FORMATS = {
  post: { label: 'Post', ratio: '4:5', hint: '1080 × 1350 · Instagram, Facebook' },
  square: { label: 'Carré', ratio: '1:1', hint: '1080 × 1080 · Facebook, Instagram' },
  story: { label: 'Story', ratio: '9:16', hint: '1080 × 1920 · stories, TikTok' },
  carousel: { label: 'Carrousel', ratio: '4:5', hint: '3 à 8 diapositives' },
}

/** Téléchargement des visuels enregistrés d'une création (JPEG, ZIP pour un carrousel). */
export async function downloadExports(p) {
  const name = slug(p.title)
  if (p.media.exports.length === 1) { downloadBlob(await fetchBlob(p.media.exports[0]), `${name}.jpg`); return }
  const zip = new JSZip()
  for (const [i, path] of p.media.exports.entries()) zip.file(`${name}-${String(i + 1).padStart(2, '0')}.jpg`, await fetchBlob(path))
  downloadBlob(await zip.generateAsync({ type: 'blob' }), `${name}.zip`)
}
