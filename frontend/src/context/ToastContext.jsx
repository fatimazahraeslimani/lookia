import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import Icon from '../components/ui/Icon'

/**
 * Toast notifications: notify('Message', 'success' | 'error' | 'info').
 * Enter animation comes from CSS (@starting-style); on exit the toast gets
 * `is-leaving` for 160 ms before being removed, so it never just vanishes.
 */
const ToastContext = createContext(() => {})
const ICONS = { success: 'check', error: 'alert', info: 'info' }
const LEAVE_MS = 160

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x)))
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), LEAVE_MS)
  }, [])

  const notify = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t.slice(-3), { id, message, type }]) // 4 toasts maximum on screen
    setTimeout(() => dismiss(id), type === 'error' ? 7000 : 4500) // errors stay longer: they need reading
  }, [dismiss])

  // Loading failures reported by useFetch (components/ui): one toast per distinct message at a time
  useEffect(() => {
    let last = ''
    const onError = (e) => { if (e.detail !== last) { last = e.detail; notify(`Chargement impossible : ${e.detail}`, 'error'); setTimeout(() => { last = '' }, 5000) } }
    window.addEventListener('lookia:fetch-error', onError)
    return () => window.removeEventListener('lookia:fetch-error', onError)
  }, [notify])

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type} ${t.leaving ? 'is-leaving' : ''}`}>
            <Icon name={ICONS[t.type] || 'info'} size={16} />
            <span>{t.message}</span>
            <button className="toast-close" onClick={() => dismiss(t.id)} aria-label="Fermer la notification"><Icon name="x" size={14} /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext)
