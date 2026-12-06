import { Link } from 'react-router-dom'
import api from '../../api/client'
import Icon from '../../components/ui/Icon'
import { Empty, PageHead, Spinner, fmtDate, useFetch } from '../../components/ui'

const ICON = { low_stock: ['alert', 'warning'], out_of_stock: ['alert', 'danger'], sale: ['cart', 'success'], purchase: ['purchase', 'info'], generation: ['sparkles', 'primary'], publication: ['megaphone', 'info'], system: ['info', 'primary'] }

export default function Notifications() {
  const { data, reload } = useFetch('/notifications')
  if (!data) return <Spinner />
  const read = async (n) => { if (!n.is_read) { await api.patch(`/notifications/${n.id}/read`); reload() } }
  return (
    <>
      <PageHead title="Notifications" subtitle={`${data.unread} non lue(s)`}>
        {data.unread > 0 && <button className="btn btn-outline" onClick={async () => { await api.post('/notifications/read-all'); reload() }}><Icon name="check" />Tout marquer comme lu</button>}
      </PageHead>
      <div className="card">
        {!data.items.data.length ? <Empty icon="bell" title="Aucune notification" /> : <div className="list">
          {data.items.data.map((n) => { const [ic, c] = ICON[n.type] || ICON.system; return (
            <div key={n.id} className="list-item notif-item" style={{ opacity: n.is_read ? .65 : 1 }}>
              <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                <span className="stat-icon" style={{ width: 38, height: 38, background: `var(--${c}-50)`, color: `var(--${c})` }}><Icon name={ic} /></span>
                <div><strong>{n.title}</strong>{!n.is_read && <span className="badge badge-primary" style={{ marginLeft: 8 }}>Nouveau</span>}<br /><span className="muted">{n.message}</span><br /><small className="muted">{fmtDate(n.created_at, true)}</small></div>
              </div>
              <div className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>
                {n.link && <Link className="btn btn-sm btn-secondary" to={n.link} onClick={() => read(n)}>Voir</Link>}
                {!n.is_read && <button className="btn btn-sm btn-outline" onClick={() => read(n)} aria-label="Marquer comme lu"><Icon name="check" /></button>}
                <button className="btn btn-sm btn-outline" onClick={async () => { await api.delete(`/notifications/${n.id}`); reload() }} aria-label="Supprimer"><Icon name="trash" /></button>
              </div>
            </div>) })}
        </div>}
      </div>
    </>
  )
}
