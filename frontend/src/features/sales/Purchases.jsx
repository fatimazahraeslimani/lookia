import { useState } from 'react'
import api, { errorMessage } from '../../api/client'
import Icon from '../../components/ui/Icon'
import OrderForm from './OrderForm'
import { EMPTY, Empty, Modal, PageHead, Pagination, Spinner, StatusBadge, fmtDate, money, useCurrency, useFetch } from '../../components/ui'
import { useToast } from '../../context/ToastContext'

export default function Purchases() {
  const cur = useCurrency()
  const notify = useToast()
  const [filters, setFilters] = useState({ status: '', page: 1 })
  const { data, loading, reload } = useFetch('/purchases', filters)
  const [creating, setCreating] = useState(false)
  const [detail, setDetail] = useState(null)
  const act = async (p, action) => {
    try { const r = await api.post(`/purchases/${p.id}/${action}`); notify(action === 'receive' ? 'Achat réceptionné : stock augmenté.' : 'Achat annulé.'); setDetail(r.data.details ? r.data : null); reload() } catch (e) { notify(errorMessage(e), 'error') }
  }
  return (
    <>
      <PageHead title="Achats" subtitle="Approvisionnements auprès des fournisseurs.">
        <button className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="plus" />Nouvel achat</button>
      </PageHead>
      <div className="toolbar"><select className="select" value={filters.status} onChange={(e) => setFilters({ status: e.target.value, page: 1 })}>
        <option value="">Tous les statuts</option><option value="pending">En attente</option><option value="received">Réceptionné</option><option value="cancelled">Annulé</option></select></div>
      {loading || !data ? <Spinner /> : !data.data.length ? <div className="card"><Empty icon="truck" title="Aucun achat" /></div> : <>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Référence</th><th>Date</th><th>Fournisseur</th><th className="num">Lignes</th><th>Statut</th><th className="num">Montant</th><th /></tr></thead>
          <tbody>{data.data.map((p) => (
            <tr key={p.id} className="clickable" onClick={async () => setDetail((await api.get(`/purchases/${p.id}`)).data)}>
              <td><strong>{p.reference}</strong></td><td>{fmtDate(p.purchase_date)}</td><td>{p.supplier?.name || EMPTY}</td><td className="num">{p.details_count}</td>
              <td><StatusBadge status={p.status} /></td><td className="num">{money(p.total_amount, cur)}</td>
              <td className="actions" onClick={(e) => e.stopPropagation()}>{p.status === 'pending' && <button className="btn btn-sm btn-secondary" onClick={() => act(p, 'receive')}><Icon name="check" />Réceptionner</button>}</td></tr>))}</tbody>
        </table></div>
        <Pagination meta={data} onPage={(page) => setFilters({ ...filters, page })} />
      </>}
      {creating && <OrderForm kind="purchase" onClose={() => setCreating(false)} onSaved={() => { setCreating(false); reload() }} />}
      {detail && <Modal title={`Achat ${detail.reference}`} size="lg" onClose={() => setDetail(null)} footer={detail.status === 'pending' && <>
        <button className="btn btn-outline" onClick={() => act(detail, 'cancel')}>Annuler l'achat</button><button className="btn btn-primary" onClick={() => act(detail, 'receive')}>Réceptionner</button></>}>
        <p className="muted" style={{ marginBottom: 12 }}>{detail.supplier?.name || 'Sans fournisseur'} · {fmtDate(detail.purchase_date)} · <StatusBadge status={detail.status} /></p>
        <div className="table-wrap"><table className="table"><thead><tr><th>Produit</th><th className="num">Qté</th><th className="num">Coût</th><th className="num">Total</th></tr></thead>
          <tbody>{detail.details.map((d) => <tr key={d.id}><td>{d.product?.name}</td><td className="num">{d.quantity}</td><td className="num">{money(d.unit_cost, cur)}</td><td className="num">{money(d.line_total, cur)}</td></tr>)}
            <tr><td colSpan="3" className="num"><strong>Total</strong></td><td className="num"><strong>{money(detail.total_amount, cur)}</strong></td></tr></tbody></table></div>
      </Modal>}
    </>
  )
}
