import api from '../../api/client'

/*
 * Envoi de médias (images, vidéos) par morceaux : POST /social/uploads → /chunks (5 Mo) → /complete.
 * Une coupure réseau sur un morceau est retentée ; une vidéo de 200 Mo passe quelle que soit la limite de PHP.
 */

export const ACCEPT_IMAGES = 'image/jpeg,image/png,image/webp'
export const ACCEPT_VIDEOS = 'video/mp4,video/quicktime,.mov,.mp4'

export function guessType(file) {
  if (file.type) return file.type
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  return { mov: 'video/quicktime', mp4: 'video/mp4', m4v: 'video/mp4', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext] || ''
}

export const isVideo = (file) => guessType(file).startsWith('video/')

/** Nombre de morceaux pour un fichier. */
export const chunkCount = (size, chunk) => Math.max(1, Math.ceil(size / chunk))

const transient = (e) => !e.response || e.code === 'ECONNABORTED' || e.response.status >= 500

async function withRetry(fn, tries = 3) {
  for (let i = 0; ; i++) {
    try { return await fn() } catch (e) {
      if (i >= tries - 1 || !transient(e)) throw e
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)))
    }
  }
}

/** Envoie un fichier ; onProgress(0..1). Retourne { kind, path, url, width, height, duration?, size? }. */
export async function uploadFile(file, { onProgress, signal } = {}) {
  const type = guessType(file)
  const { data } = await api.post('/social/uploads', { name: file.name || 'media', size: file.size, type }, { signal })
  const n = chunkCount(file.size, data.chunk_size)
  for (let i = 0; i < n; i++) {
    const blob = file.slice(i * data.chunk_size, Math.min(file.size, (i + 1) * data.chunk_size))
    const form = new FormData()
    form.append('index', String(i))
    form.append('chunk', blob, 'chunk')
    try {
      await withRetry(() => api.post(`/social/uploads/${data.id}/chunks`, form, { signal, timeout: 180000 }))
    } catch (e) {
      // 409 après une nouvelle tentative : le morceau précédent était bien arrivé
      if (e.response?.status !== 409) throw e
    }
    onProgress?.((i + 1) / n)
  }
  return (await withRetry(() => api.post(`/social/uploads/${data.id}/complete`, null, { signal, timeout: 180000 }))).data
}

function withVideo(src, fn) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.muted = true
    v.playsInline = true
    v.crossOrigin = 'anonymous'
    const done = (r, ok = true) => { v.removeAttribute('src'); v.load(); (ok ? resolve : reject)(r) }
    v.onerror = () => done(new Error('Vidéo illisible par le navigateur.'), false)
    v.onloadedmetadata = () => fn(v, done)
    v.src = src
  })
}

/** Durée et dimensions d'une vidéo, lues par le navigateur. */
export function videoInfo(file) {
  const url = URL.createObjectURL(file)
  return withVideo(url, (v, done) => done({ duration: Math.round(v.duration * 100) / 100, width: v.videoWidth, height: v.videoHeight }))
    .finally(() => URL.revokeObjectURL(url))
}

/** Image JPEG d'un instant de la vidéo (couverture). src : File ou URL. */
export function captureFrame(src, seconds = 1) {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src)
  return withVideo(url, (v, done) => {
    v.onseeked = () => {
      const c = document.createElement('canvas')
      c.width = v.videoWidth; c.height = v.videoHeight
      c.getContext('2d').drawImage(v, 0, 0)
      c.toBlob((b) => done(b), 'image/jpeg', 0.9)
    }
    v.currentTime = Math.min(Math.max(0, seconds), Math.max(0, v.duration - 0.1))
  }).finally(() => { if (typeof src !== 'string') URL.revokeObjectURL(url) })
}

/** Dimensions d'une image affichable. */
export function imageSize(url) {
  return new Promise((resolve) => {
    const i = new Image()
    i.onload = () => resolve({ width: i.naturalWidth, height: i.naturalHeight })
    i.onerror = () => resolve({})
    i.src = url
  })
}

export const mb = (bytes) => `${(bytes / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
