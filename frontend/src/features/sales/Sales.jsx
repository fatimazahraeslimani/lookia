import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import SaleForm from './SaleForm'
import { Empty, PageHead, Pagination, Spinner, StatusBadge, fmtDate, money, useCurrency, useFetch } from '../../components/ui'

const STATUSES = [['', 'Toutes les ventes'], ['due', 'À encaisser'], ['paid', 'Payées'], ['partial', 'Partiellement payées'], ['pending', 'À crédit'], ['returned', 'Retournées'], ['cancelled', 'Annulées']]

export default function Sales() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const cur = useCurrency()
  // Filtres dans l'URL : ils sont conservés en ouvrant une vente puis en revenant
  const get = (k) => params.get(k) || ''
  const status = get('status')
  const filters = { q: get('q'), status: status && status !== 'due' ? status : '', due: status === 'due' ? 1 : '', from: get('from'), to: get('to'), page: Number(get('page')) || 1 }
  const { data, loading, reload } = useFetch('/sales', filters)
  const creating = params.get('new') === '1'
  const [q, setQ] = useState(filters.q)
  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }
  useEffect(() => {
    const t = setTimeout(() => { if (q !== filters.q) update({ q }) }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])
  const filtered = filters.q || status || filters.from || filters.to

  return (
    <>
      <PageHead title="Ventes" subtitle="Caisse, encaissements, retours et historique.">
        <button className="btn btn-primary" onClick={() => update({ new: '1' })}><Icon name="plus" />Nouvelle vente</button>
      </PageHead>
      <div className="toolbar">
        <input className="input grow" type="search" placeholder="Référence, nom ou téléphone de la cliente…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher une vente" />
        <select className="select" value={status} onChange={(e) => update({ status: e.target.value })} aria-label="Statut">{STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input className="input" type="date" value={filters.from} onChange={(e) => update({ from: e.target.value })} aria-label="Du" />
        <input className="input" type="date" value={filters.to} onChange={(e) => update({ to: e.target.value })} aria-label="Au" />
      </div>
      {loading || !data ? <Spinner /> : !data.data.length ? (
        <div className="card">{filtered
          ? <Empty icon="search" title="Aucune vente ne correspond" action={<button className="btn btn-outline" onClick={() => { setQ(''); setParams({}, { replace: true }) }}>Effacer les filtres</button>} />
          : <Empty icon="cart" title="Aucune vente pour l'instant" action={<button className="btn btn-primary" onClick={() => update({ new: '1' })}><Icon name="plus" />Ouvrir la caisse</button>}>Enregistrez votre première vente : le stock se met à jour automatiquement.</Empty>}</div>
      ) : <>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Référence</th><th>Date</th><th>Cliente</th><th className="num">Articles</th><th>Statut</th><th className="num">Montant</th><th className="num">Reste à payer</th></tr></thead>
          <tbody>{data.data.map((s) => (
            <tr key={s.id} className="clickable" onClick={() => navigate(`/ventes/${s.id}`)}>
              <td><strong>{s.reference}</strong></td><td>{fmtDate(s.sale_date, true)}</td><td>{s.customer?.name || <span className="muted">Client comptoir</span>}</td>
              <td className="num">{s.details_count}</td><td><StatusBadge status={s.status} /></td>
              <td className="num"><strong>{money(s.total_amount - (s.returned_amount || 0), cur)}</strong></td>
              <td className="num">{s.balance_due > 0 ? <span className="badge badge-warning">{money(s.balance_due, cur)}</span> : <span className="muted">-</span>}</td></tr>))}</tbody>
        </table></div>
        <Pagination meta={data} onPage={(page) => update({ page: String(page) })} />
      </>}
      {creating && <SaleForm initialCustomerId={params.get('customer')} onClose={() => update({ new: '', customer: '' })} onSaved={() => reload()} />}
    </>
  )
}
