import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api, { errorMessage } from '../../api/client'
import Icon from '../../components/ui/Icon'
import OrderForm from './OrderForm'
import useUrlFilters from '../../hooks/useUrlFilters'
import { Async, EMPTY, Empty, FilterBar, Modal, PageHead, Pagination, SearchInput, Segmented, StatusBadge, fmtDate, money, useCurrency, useFetch } from '../../components/ui'
import { useToast } from '../../context/ToastContext'

const STATUSES = [['', 'Tous'], ['pending', 'En attente'], ['received', 'Reçus'], ['cancelled', 'Annulés']]

export default function Purchases() {
  const cur = useCurrency()
  const notify = useToast()
  const [params] = useSearchParams()
  const [filters, update, reset, active] = useUrlFilters(['q', 'status'])
  const list = useFetch('/purchases', filters)
  const [detail, setDetail] = useState(null)
  const [busy, setBusy] = useState(false)
  const add = () => update({ new: '1' })
  const open = async (p) => { try { setDetail((await api.get(`/purchases/${p.id}`)).data) } catch (e) { notify(errorMessage(e), 'error') } }
  const act = async (p, action) => {
    setBusy(true)
    try { const r = await api.post(`/purchases/${p.id}/${action}`); notify(action === 'receive' ? 'Achat reçu : stock augmenté.' : 'Achat annulé.'); setDetail(r.data.details ? r.data : null); list.reload() } catch (e) { notify(errorMessage(e), 'error') } finally { setBusy(false) }
  }
  return (
    <>
      <PageHead title="Achats" subtitle="Vos commandes auprès des fournisseurs. Le stock augmente à la réception.">
        <button type="button" className="btn btn-primary" onClick={add}><Icon name="plus" />Nouvel achat</button>
      </PageHead>
      <FilterBar active={active} onReset={reset}>
        <SearchInput value={filters.q} onChange={(q) => update({ q })} placeholder="Référence de l'achat…" label="Rechercher un achat" />
        <Segmented label="Statut" value={filters.status} onChange={(status) => update({ status })} options={STATUSES} />
      </FilterBar>
      <Async state={list}>{(data) => !data.data.length ? <div className="card">{active
        ? <Empty icon="search" title="Aucun achat ne correspond" action={<button type="button" className="btn btn-outline" onClick={reset}>Effacer les filtres</button>} />
        : <Empty icon="purchase" title="Aucun achat pour l'instant" action={<button type="button" className="btn btn-primary" onClick={add}><Icon name="plus" />Nouvel achat</button>}>Enregistrez vos commandes fournisseurs : le stock et le prix d'achat se mettent à jour à la réception.</Empty>}</div> : <section className="card card-flush">
        <div className="table-wrap only-desktop"><table className="table no-stack">
          <thead><tr><th>Référence</th><th>Date</th><th>Fournisseur</th><th className="num">Articles</th><th>Statut</th><th className="num">Montant</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{data.data.map((p) => (
            <tr key={p.id} className="clickable" onClick={() => open(p)}>
              <td><button type="button" className="cell-btn" onClick={(e) => { e.stopPropagation(); open(p) }}>{p.reference}</button></td><td>{fmtDate(p.purchase_date)}</td><td>{p.supplier?.name || EMPTY}</td><td className="num">{p.details_count}</td>
              <td><StatusBadge status={p.status} /></td><td className="num strong">{money(p.total_amount, cur)}</td>
              <td className="actions" onClick={(e) => e.stopPropagation()}>{p.status === 'pending' && <button type="button" className="btn btn-sm btn-outline" disabled={busy} onClick={() => act(p, 'receive')}><Icon name="check" />Marquer reçu</button>}</td></tr>))}</tbody>
        </table></div>
        <ul className="row-cards only-mobile">{data.data.map((p) => (
          <li key={p.id}><button type="button" className="row-card" onClick={() => open(p)}>
            <span className="row-card-line"><strong>{p.supplier?.name || 'Sans fournisseur'}</strong><strong className="num">{money(p.total_amount, cur)}</strong></span>
            <span className="row-card-line"><small>{p.reference} · {fmtDate(p.purchase_date)}</small><StatusBadge status={p.status} /></span></button></li>))}</ul>
        <Pagination meta={data} onPage={(page) => update({ page })} />
      </section>}</Async>
      {params.get('new') === '1' && <OrderForm kind="purchase" onClose={() => update({ new: '' })} onSaved={() => { update({ new: '' }); list.reload() }} />}
      {detail && <Modal title={`Achat ${detail.reference}`} size="lg" onClose={() => setDetail(null)} footer={detail.status === 'pending' && <>
        <button type="button" className="btn btn-ghost-danger" disabled={busy} onClick={() => act(detail, 'cancel')}>Annuler l'achat</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => act(detail, 'receive')}><Icon name="check" />Marquer reçu</button></>}>
        <p className="form-subject">{detail.supplier?.name || 'Sans fournisseur'} · {fmtDate(detail.purchase_date)} <StatusBadge status={detail.status} /></p>
        <div className="table-wrap"><table className="table no-stack table-fit"><thead><tr><th>Produit</th><th className="num">Qté</th><th className="num">Coût</th><th className="num">Total</th></tr></thead>
          <tbody>{detail.details.map((d) => <tr key={d.id}><td>{d.product?.name}</td><td className="num">{d.quantity}</td><td className="num">{money(d.unit_cost, cur)}</td><td className="num">{money(d.line_total, cur)}</td></tr>)}</tbody></table></div>
        <dl className="till-summary"><dt className="till-total">Total</dt><dd className="till-total">{money(detail.total_amount, cur)}</dd></dl>
        {detail.notes && <p className="muted prose">{detail.notes}</p>}
      </Modal>}
    </>
  )
}
