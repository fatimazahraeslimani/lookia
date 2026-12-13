import { useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errorMessage } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import Icon from '../../components/ui/Icon'
import { Async, Confirm, Empty, PageHead, fmtDate, useFetch } from '../../components/ui'

const ICON = { low_stock: ['alert', 'warning'], out_of_stock: ['alert', 'danger'], sale: ['cart', 'success'], purchase: ['purchase', 'info'], generation: ['sparkles', 'primary'], publication: ['megaphone', 'info'], system: ['info', 'primary'] }

export default function Notifications() {
  const notify = useToast()
  const list = useFetch('/notifications')
  const { data, reload } = list
  const [del, setDel] = useState(null)
  const run = async (call) => { try { await call(); reload() } catch (e) { notify(errorMessage(e), 'error') } }
  const read = (n) => !n.is_read && run(() => api.patch(`/notifications/${n.id}/read`))
  return (
    <>
      <PageHead title="Notifications" subtitle={!data ? 'Stock, ventes, essayages et publications.' : data.unread ? `${data.unread} non lue${data.unread > 1 ? 's' : ''}` : 'Tout est lu.'}>
        {data?.unread > 0 && <button type="button" className="btn btn-outline" onClick={() => run(() => api.post('/notifications/read-all'))}><Icon name="check" />Tout marquer comme lu</button>}
      </PageHead>
      <Async state={list}>{(d) => <div className="card">
        {!d.items.data.length ? <Empty icon="bell" title="Aucune notification">Les alertes de stock, les ventes et les publications à traiter apparaîtront ici.</Empty> : <div className="list">
          {d.items.data.map((n) => { const [ic, c] = ICON[n.type] || ICON.system; return (
            <div key={n.id} className={`list-item notif-item ${n.is_read ? 'is-read' : ''}`}>
              <div className="row notif-main">
                <span className="stat-icon" style={{ background: `var(--${c}-50)`, color: `var(--${c})` }}><Icon name={ic} /></span>
                <div><strong>{n.title}</strong>{!n.is_read && <span className="badge badge-primary">Nouveau</span>}<br /><span className="muted">{n.message}</span><br /><small className="muted">{fmtDate(n.created_at, true)}</small></div>
              </div>
              <div className="row notif-actions">
                {n.link && <Link className="btn btn-sm btn-outline" to={n.link} onClick={() => read(n)}>Voir</Link>}
                {!n.is_read && <button type="button" className="icon-btn" onClick={() => read(n)} aria-label="Marquer comme lu" title="Marquer comme lu"><Icon name="check" size={16} /></button>}
                <button type="button" className="icon-btn" onClick={() => setDel(n)} aria-label="Supprimer la notification" title="Supprimer"><Icon name="trash" size={16} /></button>
              </div>
            </div>) })}
        </div>}
      </div>}</Async>
      {del && <Confirm title="Supprimer cette notification ?" label="Supprimer" message={del.title} onClose={() => setDel(null)} onConfirm={async () => { await api.delete(`/notifications/${del.id}`); reload() }} />}
    </>
  )
}
