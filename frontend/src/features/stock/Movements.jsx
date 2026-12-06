import { useState } from 'react'
import Icon from '../../components/ui/Icon'
import MovementForm from './MovementForm'
import { EMPTY, Empty, MOVE_TYPES, PageHead, Pagination, Spinner, fmtDate, useFetch } from '../../components/ui'

export default function Movements() {
  const [filters, setFilters] = useState({ type: '', from: '', to: '', page: 1 })
  const { data, loading, reload } = useFetch('/stock/movements', filters)
  const [open, setOpen] = useState(false)
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value, page: 1 })
  return (
    <>
      <PageHead title="Mouvements de stock" subtitle="Entrées, sorties, retours et corrections d'inventaire.">
        <button className="btn btn-primary" onClick={() => setOpen(true)}><Icon name="plus" />Nouveau mouvement</button>
      </PageHead>
      <div className="toolbar">
        <select className="select" value={filters.type} onChange={set('type')}><option value="">Tous les types</option>{Object.entries(MOVE_TYPES).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className="row muted" style={{ gap: 6 }}>Du <input className="input" type="date" value={filters.from} onChange={set('from')} /></label>
        <label className="row muted" style={{ gap: 6 }}>au <input className="input" type="date" value={filters.to} onChange={set('to')} /></label>
      </div>
      {loading || !data ? <Spinner /> : !data.data.length ? <div className="card"><Empty icon="refresh" title="Aucun mouvement" /></div> : <>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Date</th><th>Produit</th><th>Type</th><th className="num">Quantité</th><th className="num">Stock</th><th>Motif</th><th>Responsable</th></tr></thead>
          <tbody>{data.data.map((m) => (
            <tr key={m.id}><td>{fmtDate(m.created_at, true)}</td><td><strong>{m.product?.name}</strong><br /><small className="muted">{m.product?.sku}</small></td>
              <td><span className={`badge badge-${MOVE_TYPES[m.type][0]}`}>{MOVE_TYPES[m.type][1]}</span></td>
              <td className="num">{m.type === 'out' ? `−${m.quantity}` : m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
              <td className="num">{m.quantity_before} → <strong>{m.quantity_after}</strong></td><td>{m.reason || EMPTY}</td><td>{m.user?.name || EMPTY}</td></tr>))}</tbody>
        </table></div>
        <Pagination meta={data} onPage={(page) => setFilters({ ...filters, page })} />
      </>}
      {open && <MovementForm onClose={() => setOpen(false)} onSaved={() => { setOpen(false); reload() }} />}
    </>
  )
}
