import axios from 'axios'

const TOKEN_KEY = 'lookia_token'

export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } },
  set: (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY) } catch { /* stockage indisponible */ } },
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 60000, // a stuck request ends with a clear error instead of an endless spinner (long AI calls pass their own timeout)
  headers: { Accept: 'application/json' },
})

api.interceptors.request.use((config) => {
  const t = tokenStore.get()
  if (t) config.headers.Authorization = `Bearer ${t}`
  return config
})

api.interceptors.response.use(
  (r) => r,
  (error) => {
    if (error.response?.status === 401 && tokenStore.get()) {
      tokenStore.set(null)
      window.dispatchEvent(new Event('lookia:logout'))
    }
    return Promise.reject(error)
  },
)

/** Message d'erreur lisible à partir d'une réponse Laravel. */
export function errorMessage(err) {
  const d = err?.response?.data
  if (d?.errors) return Object.values(d.errors).flat().join(' ')
  if (err?.code === 'ECONNABORTED') return 'Le serveur met trop de temps à répondre. Réessayez.'
  if (!err?.response && err?.request) return 'Serveur injoignable : vérifiez votre connexion ou que l\'API est démarrée.'
  if (err?.response?.status === 429) return 'Trop de requêtes : patientez quelques secondes puis réessayez.'
  return d?.message || err?.message || 'Une erreur est survenue.'
}

export function fieldErrors(err) {
  const e = err?.response?.data?.errors || {}
  return Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v[0]]))
}

/** Construit un FormData (fichiers + tableaux imbriqués) pour Laravel. */
export function toFormData(obj, form = new FormData(), prefix = '') {
  Object.entries(obj).forEach(([k, v]) => {
    const key = prefix ? `${prefix}[${k}]` : k
    if (v === undefined || v === null) return
    if (v instanceof File || v instanceof Blob) form.append(key, v)
    else if (Array.isArray(v)) v.forEach((item, i) => {
      if (item instanceof File) form.append(`${key}[]`, item)
      else if (typeof item === 'object') toFormData(item, form, `${key}[${i}]`)
      else form.append(`${key}[]`, item)
    })
    else if (typeof v === 'object') toFormData(v, form, key)
    else if (typeof v === 'boolean') form.append(key, v ? '1' : '0')
    else form.append(key, v)
  })
  return form
}

export default api
