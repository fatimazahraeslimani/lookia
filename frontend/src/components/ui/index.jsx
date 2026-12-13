import { Children, cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errorMessage } from '../../api/client'
import Icon from './Icon'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export function Spinner({ center = true }) {
  return <div className={center ? 'spinner-box' : undefined} role="status"><div className="spinner" /><span className="sr-only">Chargement…</span></div>
}

/** Loading placeholder with the shape of the content to come: rows of a list, or figures then rows ('page'). */
export function Skeleton({ kind = 'list', rows = 6 }) {
  return (
    <div className="page-loader" role="status">
      <span className="sr-only">Chargement…</span>
      {kind === 'page' && <div className="kpi-grid" aria-hidden="true">{[0, 1, 2, 3].map((i) => <span key={i} className="skeleton" style={{ height: 108 }} />)}</div>}
      <div className="card skeleton-rows" aria-hidden="true">{Array.from({ length: rows }, (_, i) => (
        <div key={i}><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>))}</div>
    </div>
  )
}

/** Loading failed: says so and offers to try again (instead of an endless spinner). */
export function ErrorState({ error, onRetry }) {
  return (
    <div className="card">
      <Empty icon="alert" title="Chargement impossible" action={onRetry && <button type="button" className="btn btn-primary" onClick={onRetry}><Icon name="refresh" />Réessayer</button>}>
        {error ? errorMessage(error) : 'Vérifiez votre connexion puis réessayez.'}</Empty>
    </div>
  )
}

/**
 * Renders a useFetch result: placeholder, error with retry, then children(data).
 * While reloading, the previous content stays in place (dimmed), so lists never flash.
 */
export function Async({ state, kind, rows, children }) {
  if (!state.data) return state.error ? <ErrorState error={state.error} onRetry={state.reload} /> : <Skeleton kind={kind} rows={rows} />
  return <div className={`async ${state.loading ? 'is-refreshing' : ''}`} aria-busy={state.loading}>{children(state.data)}</div>
}

/** One figure: label, value and an optional note. With `onClick` or `to` the whole card is the control. */
export function StatCard({ label, value, unit, icon, foot, tone, to, onClick, active }) {
  const body = <>
    <span className="kpi-head"><span>{label}</span>{icon && <Icon name={icon} size={16} />}</span>
    <span className={`kpi-value ${tone ? `is-${tone}` : ''}`}><strong>{value}</strong>{unit && <span>{unit}</span>}</span>
    {foot && <span className="kpi-foot">{foot}</span>}
  </>
  if (to) return <Link to={to} className="card kpi is-interactive">{body}</Link>
  if (onClick) return <button type="button" className={`card kpi is-interactive ${active ? 'is-active' : ''}`} aria-pressed={!!active} onClick={onClick}>{body}</button>
  return <div className="card kpi">{body}</div>
}

/** Search field used on every list: searches 300 ms after the last key (Enter: at once), with a clear button. */
export function SearchInput({ value = '', onChange, placeholder = 'Rechercher…', label, delay = 300 }) {
  const [text, setText] = useState(value)
  const [seen, setSeen] = useState(value)
  const [sent, setSent] = useState(value)
  const timer = useRef(0)
  if (value !== seen) { // changed from outside (filters cleared, back button): follow it
    setSeen(value)
    if (value !== sent) { setText(value); setSent(value) }
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  const send = (v) => { clearTimeout(timer.current); setSent(v); if (v !== value) onChange(v) }
  const type = (v) => { setText(v); clearTimeout(timer.current); timer.current = setTimeout(() => send(v), delay) }
  return (
    <div className="search" role="search">
      <Icon name="search" />
      <input type="text" inputMode="search" enterKeyHint="search" value={text} onChange={(e) => type(e.target.value)} placeholder={placeholder} aria-label={label || placeholder}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(text) } }} />
      {text && <button type="button" className="search-clear" onClick={() => { setText(''); send('') }} aria-label="Effacer la recherche"><Icon name="x" size={14} /></button>}
    </div>
  )
}

/** Row of filters above a list. `onReset` shows « Effacer les filtres » while a filter is active. */
export function FilterBar({ children, active, onReset, className = '' }) {
  return (
    <div className={`toolbar ${className}`}>
      {children}
      {active && onReset && <button type="button" className="btn btn-sm btn-ghost" onClick={onReset}><Icon name="x" />Effacer les filtres</button>}
    </div>
  )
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

/** « ‹ Produits » above the title of a detail page. */
export const BackLink = ({ to, children }) => <Link to={to} className="back-link"><Icon name="left" size={16} />{children}</Link>

/** Two dates « Du … au … »; onChange({ from }) or onChange({ to }). */
export function DateRange({ from, to, onChange }) {
  return (
    <span className="date-range">
      <label>Du <input className="input" type="date" value={from} max={to || undefined} onChange={(e) => onChange({ from: e.target.value })} /></label>
      <label>au <input className="input" type="date" value={to} min={from || undefined} onChange={(e) => onChange({ to: e.target.value })} /></label>
    </span>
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
    <div className="seg" role="group" aria-label={label}>
      {options.map(([k, l, count]) => (
        <button key={k} type="button" aria-pressed={value === k} className={value === k ? 'is-active' : ''} onClick={() => onChange(k)}>
          {l}{count !== undefined && count !== null && <span className="count">{count}</span>}
        </button>))}
    </div>
  )
}

const MODAL_LEAVE_MS = 160

const ModalContext = createContext(null)
const openModals = [] // last = on top: only that one reacts to Escape and Tab
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
const coarsePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

/**
 * Dialog. Escape, the backdrop and the close button play a short exit animation before onClose.
 * Once something has been typed in a form of the dialog (or with `dirty`), closing first asks
 * "Abandonner les modifications ?" (and a stray tap on the dark backdrop of a phone does nothing),
 * so a sale or a form is never lost by accident. `dirty={false}` switches this off.
 * Keyboard: focus enters the dialog, stays in it, and returns to the control that opened it.
 */
export function Modal({ title, onClose, children, footer, size, dirty }) {
  const [closing, setClosing] = useState(false)
  const [asking, setAsking] = useState(false)
  const closeRef = useRef(onClose)
  const closingRef = useRef(false)
  const dirtyRef = useRef(!!dirty)
  const boxRef = useRef(null)
  const titleId = useId()
  const [opener] = useState(() => (typeof document === 'undefined' ? null : document.activeElement))
  useEffect(() => { closeRef.current = onClose }, [onClose])
  useEffect(() => { if (dirty !== undefined) dirtyRef.current = dirty }, [dirty])
  const onTyped = (e) => { if (dirty === undefined && e.target.closest?.('form') && e.target.type !== 'search') dirtyRef.current = true }

  useEffect(() => {
    const me = {}
    const box = boxRef.current
    openModals.push(me)
    boxRef.current.dataset.modal = ''
    box.modalKey = me
    document.body.classList.add('modal-open')
    if (!box.contains(document.activeElement)) box.focus({ preventScroll: true })
    return () => {
      openModals.splice(openModals.indexOf(me), 1)
      if (!openModals.length) document.body.classList.remove('modal-open')
      if (opener?.isConnected) opener.focus?.({ preventScroll: true })
    }
  }, [opener])
  const close = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)
    setTimeout(() => closeRef.current(), MODAL_LEAVE_MS)
  }, [])
  const requestClose = useCallback(() => (dirtyRef.current ? setAsking(true) : close()), [close])
  useEffect(() => {
    const k = (e) => {
      if (openModals[openModals.length - 1] !== boxRef.current?.modalKey) return
      if (e.key === 'Tab') {
        const items = [...boxRef.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
        if (!items.length) { e.preventDefault(); return }
        const first = items[0]; const last = items[items.length - 1]; const on = document.activeElement
        if (!boxRef.current.contains(on) || (e.shiftKey && (on === first || on === boxRef.current))) { e.preventDefault(); (e.shiftKey ? last : first).focus() }
        else if (!e.shiftKey && on === last) { e.preventDefault(); first.focus() }
        return
      }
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
        <div className={`modal ${size === 'lg' ? 'modal-lg' : ''} ${size === 'xl' ? 'modal-lg modal-xl' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={boxRef} tabIndex={-1} onInput={onTyped}>
          <div className="modal-head"><h2 id={titleId}>{title}</h2><button type="button" className="icon-btn" onClick={requestClose} aria-label="Fermer"><Icon name="x" /></button></div>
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

const CONTROLS = new Set(['input', 'select', 'textarea'])
const isControl = (c) => isValidElement(c) && (CONTROLS.has(c.type) || c.type?.isControl)

/**
 * Label, control, hint and error. The label is tied to the first input / select / textarea, which also
 * gets aria-invalid and the hint or error as description. Other content (chips, upload…) becomes a named group.
 */
export function Field({ label, error, hint, children, className = '' }) {
  const id = useId()
  const items = Children.toArray(children)
  const at = items.findIndex(isControl)
  const note = error || hint ? `${id}-note` : undefined
  if (at >= 0) {
    const c = items[at]
    items[at] = cloneElement(c, {
      id: c.props.id || id, 'aria-describedby': note, 'aria-invalid': error ? true : undefined,
      className: `${c.props.className || ''}${error ? ' is-invalid' : ''}`,
    })
  }
  const group = at < 0 && label ? { role: 'group', 'aria-labelledby': `${id}-label` } : {}
  return (
    <div className={`field ${className}`} {...group}>
      {label && (at >= 0 ? <label htmlFor={items[at].props.id}>{label}</label> : <span className="field-label" id={`${id}-label`}>{label}</span>)}
      {items}
      {hint && !error && <span className="field-hint" id={note}>{hint}</span>}
      {error && <span className="field-error" id={note} role="alert">{error}</span>}
    </div>
  )
}

/** Password field with a show / hide button. */
export function PasswordInput({ className = '', ...props }) {
  const [shown, setShown] = useState(false)
  return (
    <span className="input-affix">
      <input {...props} className={`input ${className}`} type={shown ? 'text' : 'password'} />
      <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} aria-label={shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}><Icon name={shown ? 'eyeoff' : 'eye'} size={17} /></button>
    </span>
  )
}
PasswordInput.isControl = true

/** Amount field with the currency printed inside. */
export function MoneyInput({ currency, className = '', ...props }) {
  return <span className="input-affix"><input type="number" inputMode="decimal" step="0.01" min="0" {...props} className={`input ${className}`} /><span aria-hidden="true">{currency}</span></span>
}
MoneyInput.isControl = true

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
  paid: ['success', 'Payée'], pending: ['warning', 'En attente'], cancelled: ['danger', 'Annulée'], received: ['success', 'Reçu'],
  processing: ['info', 'En cours'], completed: ['success', 'Terminée'], failed: ['danger', 'Échec'],
  partial: ['warning', 'Partiellement payée'], returned: ['neutral', 'Retournée'],
  draft: ['primary', 'Brouillon'], scheduled: ['info', 'Programmée'], publishing: ['info', 'Publication…'], published: ['success', 'Publiée'],
  manual_required: ['warning', 'Action manuelle'], connected: ['success', 'Connecté'], expired: ['warning', 'Expiré'], disconnected: ['danger', 'Déconnecté'],
}
export const StatusBadge = ({ status }) => { const [c, l] = STATUS[status] || ['primary', status]; return <span className={`badge badge-dot badge-${c}`}>{l}</span> }

/** Quantity of a movement with its sign: +5, −2. */
export const signed = (m) => (m.type === 'out' ? `−${m.quantity}` : m.quantity > 0 ? `+${m.quantity}` : String(m.quantity).replace('-', '−'))
export const MOVE_TYPES = { in: ['success', 'Entrée'], out: ['danger', 'Sortie'], return: ['info', 'Retour'], adjustment: ['warning', 'Correction'] }

export function useCurrency() {
  const { user } = useAuth()
  return user?.shop_currency || 'DH'
}
export function money(v, cur = 'DH') {
  return `${Number(v || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`
}
/** Placeholder shown for a missing value (tables, details). */
export const EMPTY = '-'
/** Name shown for a sale without a customer file. */
export const COUNTER = 'Cliente de passage'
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
      <ModalCancel />
      <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy}
        onClick={async () => { setBusy(true); try { await onConfirm() } catch (e) { notify(errorMessage(e), 'error') } finally { setBusy(false); onClose() } }}>{label}</button>
    </>}>
      <p>{message}</p>
    </Modal>
  )
}
