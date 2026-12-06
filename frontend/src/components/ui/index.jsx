import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import api, { errorMessage } from '../../api/client'
import Icon from './Icon'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export function Spinner({ center = true }) {
  return center ? <div style={{ display: 'grid', placeItems: 'center', padding: 48 }}><div className="spinner" /></div> : <div className="spinner" />
}

export function Empty({ icon = 'box', title, children, action }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><Icon name={icon} /></div>
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  )
}

export function PageHead({ title, subtitle, eyebrow, children }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <span className="page-eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>{subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  )
}

/** Product image (from the API) with a neutral icon when the product has no photo. */
export function Thumb({ src, alt = '', size = '', icon = 'image' }) {
  return src
    ? <img className={`thumb ${size ? `thumb-${size}` : ''}`} src={src} alt={alt} loading="lazy" />
    : <span className={`thumb ${size ? `thumb-${size}` : ''}`} role={alt ? 'img' : undefined} aria-label={alt || undefined}><Icon name={icon} /></span>
}

/** Segmented control: options = [[value, label, count?]] */
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map(([k, l, count]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} className={value === k ? 'is-active' : ''} onClick={() => onChange(k)}>
          {l}{count !== undefined && count !== null && <span className="count">{count}</span>}
        </button>))}
    </div>
  )
}

const MODAL_LEAVE_MS = 160

const ModalContext = createContext(null)
const coarsePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

/**
 * Dialog. Escape, the backdrop and the close button play a short exit animation before onClose.
 * With `dirty`, closing first asks "Abandonner les modifications ?" (and a stray tap on the dark
 * backdrop of a phone does nothing), so a sale or a form being typed is never lost by accident.
 */
export function Modal({ title, onClose, children, footer, size, dirty = false }) {
  const [closing, setClosing] = useState(false)
  const [asking, setAsking] = useState(false)
  const closeRef = useRef(onClose)
  const closingRef = useRef(false)
  const dirtyRef = useRef(dirty)
  useEffect(() => { closeRef.current = onClose }, [onClose])
  useEffect(() => { dirtyRef.current = dirty }, [dirty])
  const close = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)
    setTimeout(() => closeRef.current(), MODAL_LEAVE_MS)
  }, [])
  const requestClose = useCallback(() => (dirtyRef.current ? setAsking(true) : close()), [close])
  useEffect(() => {
    const k = (e) => {
      if (e.key !== 'Escape') return
      if (asking) setAsking(false)
      else requestClose()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [requestClose, asking])
  const onBackdrop = (e) => {
    if (e.target !== e.currentTarget) return
    if (dirtyRef.current && coarsePointer()) return
    requestClose()
  }
  const foot = asking
    ? <div className="modal-ask" role="alertdialog" aria-label="Modifications non enregistrées">
        <span><Icon name="alert" size={16} />Abandonner les modifications non enregistrées ?</span>
        <button type="button" className="btn btn-outline" onClick={() => setAsking(false)} autoFocus>Continuer la saisie</button>
        <button type="button" className="btn btn-danger" onClick={close}>Abandonner</button>
      </div>
    : footer
  return (
    <ModalContext.Provider value={requestClose}>
      <div className={`modal-backdrop ${closing ? 'is-closing' : ''}`} onMouseDown={onBackdrop}>
        <div className={`modal ${size === 'lg' ? 'modal-lg' : ''} ${size === 'xl' ? 'modal-lg modal-xl' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
          <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={requestClose} aria-label="Fermer"><Icon name="x" /></button></div>
          <div className="modal-body">{children}</div>
          {foot && <div className={`modal-foot ${asking ? 'is-asking' : ''}`}>{foot}</div>}
        </div>
      </div>
    </ModalContext.Provider>
  )
}

/** "Annuler" button for a modal footer: goes through the unsaved-changes check. */
export function ModalCancel({ children = 'Annuler', className = 'btn btn-outline' }) {
  const requestClose = useContext(ModalContext)
  return <button type="button" className={className} onClick={() => requestClose?.()}>{children}</button>
}

export function Field({ label, error, hint, children, className = '' }) {
  return (
    <div className={`field ${className}`}>
      {label && <label>{label}</label>}
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.last_page <= 1) return null
  return (
    <div className="pagination">
      <span>{meta.from}–{meta.to} sur {meta.total}</span>
      <div className="row">
        <button className="icon-btn" disabled={meta.current_page <= 1} onClick={() => onPage(meta.current_page - 1)} aria-label="Page précédente"><Icon name="left" /></button>
        <span>Page {meta.current_page} sur {meta.last_page}</span>
        <button className="icon-btn" disabled={meta.current_page >= meta.last_page} onClick={() => onPage(meta.current_page + 1)} aria-label="Page suivante"><Icon name="right" /></button>
      </div>
    </div>
  )
}

const STOCK = { ok: ['success', 'En stock'], low: ['warning', 'Stock faible'], out: ['danger', 'Rupture'] }
export const StockBadge = ({ status }) => status ? <span className={`badge badge-dot badge-${STOCK[status][0]}`}>{STOCK[status][1]}</span> : null
/** Colour token of a stock status (for meters). */
export const stockColor = (status) => `var(--${STOCK[status]?.[0] || 'muted'})`

const STATUS = {
  paid: ['success', 'Payée'], pending: ['warning', 'En attente'], cancelled: ['danger', 'Annulée'], received: ['success', 'Réceptionné'],
  processing: ['info', 'En cours'], completed: ['success', 'Terminée'], failed: ['danger', 'Échec'],
  partial: ['warning', 'Partiellement payée'], returned: ['neutral', 'Retournée'],
  draft: ['primary', 'Brouillon'], scheduled: ['info', 'Programmée'], publishing: ['info', 'Publication…'], published: ['success', 'Publiée'],
  manual_required: ['warning', 'Action manuelle'], connected: ['success', 'Connecté'], expired: ['warning', 'Expiré'], disconnected: ['danger', 'Déconnecté'],
}
export const StatusBadge = ({ status }) => { const [c, l] = STATUS[status] || ['primary', status]; return <span className={`badge badge-dot badge-${c}`}>{l}</span> }

export const MOVE_TYPES = { in: ['success', 'Entrée'], out: ['danger', 'Sortie'], return: ['info', 'Retour'], adjustment: ['warning', 'Inventaire'] }

export function useCurrency() {
  const { user } = useAuth()
  return user?.shop_currency || 'DH'
}
export function money(v, cur = 'DH') {
  return `${Number(v || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`
}
/** Placeholder shown for a missing value (tables, details). */
export const EMPTY = '-'
export const fmtDate = (d, time = false) => d ? new Date(d).toLocaleString('fr-FR', time ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'medium' }) : EMPTY

/* Protected images are fetched once per session and shared (pickers, previews, comparisons). */
const blobCache = new Map()
const BLOB_CACHE_MAX = 40
function loadAuthBlob(src) {
  if (!blobCache.has(src)) {
    if (blobCache.size >= BLOB_CACHE_MAX) {
      const [oldest, p] = blobCache.entries().next().value
      blobCache.delete(oldest); p.then((u) => u && URL.revokeObjectURL(u))
    }
    const p = api.get(src.replace(/^.*\/api/, ''), { responseType: 'blob' })
      .then((r) => URL.createObjectURL(r.data))
      .catch(() => { blobCache.delete(src); return null })
    blobCache.set(src, p)
  }
  return blobCache.get(src)
}

/** Object URL of a protected image (personal photo), loaded with the auth token. */
export function useAuthBlob(src) {
  const [state, setState] = useState({ src: null, url: null })
  useEffect(() => {
    if (!src) return undefined
    let alive = true
    loadAuthBlob(src).then((url) => alive && setState({ src, url }))
    return () => { alive = false }
  }, [src])
  return state.src === src ? state.url : null
}

/** Image protégée (photo personnelle) chargée avec le jeton d'authentification. */
export function AuthImage({ src, alt = '', ...rest }) {
  const url = useAuthBlob(src)
  return url ? <img src={url} alt={alt} {...rest} /> : <div className="thumb" style={{ width: '100%', height: '100%' }} />
}

/** Petit hook de chargement de données. */
/** Transient failure worth one automatic retry: network error, timeout or server error (5xx). */
const isTransient = (e) => !e.response || e.code === 'ECONNABORTED' || e.response.status >= 500

/**
 * Loads `url` (GET) and reloads when url/params/deps change.
 * Transient failures are retried once after 800 ms; if loading still fails, an error toast
 * explains it (event `lookia:fetch-error`), so a page never stays on an endless spinner silently.
 */
export function useFetch(url, params, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)
  const key = JSON.stringify(params || {})
  useEffect(() => {
    if (!url) return undefined // nothing to load (e.g. a tab without remote data)
    let alive = true
    setLoading(true)
    const get = () => api.get(url, { params })
    get().catch((e) => (isTransient(e) ? new Promise((res) => setTimeout(res, 800)).then(get) : Promise.reject(e)))
      .then((r) => alive && (setData(r.data), setError(null)))
      .catch((e) => {
        if (!alive) return
        setError(e)
        if (e.response?.status !== 401) window.dispatchEvent(new CustomEvent('lookia:fetch-error', { detail: errorMessage(e) }))
      })
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, key, tick, ...deps])
  return { data, setData, loading, error, reload: () => setTick((t) => t + 1) }
}

/** Confirmation dialog. An error thrown by onConfirm is shown (toast) instead of being lost. */
export function Confirm({ message, onConfirm, onClose, danger = true, label = 'Confirmer', title = 'Confirmation' }) {
  const [busy, setBusy] = useState(false)
  const notify = useToast()
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Annuler</button>
      <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy}
        onClick={async () => { setBusy(true); try { await onConfirm() } catch (e) { notify(errorMessage(e), 'error') } finally { setBusy(false); onClose() } }}>{label}</button>
    </>}>
      <p>{message}</p>
    </Modal>
  )
}
