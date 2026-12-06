import api from '../../../api/client'

/**
 * Les images sont chargées via l'API (jeton + CORS) en Blob puis décodées : le canvas n'est jamais
 * « contaminé » et l'export PNG/JPEG reste possible quel que soit le domaine des fichiers.
 */
export async function fetchBlob(path) {
  return (await api.get(path.replace(/^.*\/api(?=\/)/, ''), { responseType: 'blob' })).data
}

export async function fetchImage(path) {
  return createImageBitmap(await fetchBlob(path))
}

export function downloadBlob(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export const slug = (s) => (s || 'lookia').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'lookia'
