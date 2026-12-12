import { useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import SaleForm from './SaleForm'
import SaleRow from './SaleRow'
import useUrlFilters from '../../hooks/useUrlFilters'
import { Async, COUNTER, DateRange, EMPTY, Empty, FilterBar, PageHead, Pagination, SearchInput, StatusBadge, fmtDate, money, useCurrency, useFetch } from '../../components/ui'

const STATUSES = [['', 'Toutes les ventes'], ['due', 'À encaisser'], ['paid', 'Payées'], ['partial', 'Partiellement payées'], ['pending', 'À crédit'], ['returned', 'Retournées'], ['cancelled', 'Annulées']]
const net = (s) => s.total_amount - (s.returned_amount || 0)

export default function Sales() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const cur = useCurrency()
  const [filters, update, reset, active] = useUrlFilters(['q', 'status', 'from', 'to'])
  const { status } = filters
  const list = useFetch('/sales', { ...filters, status: status && status !== 'due' ? status : '', due: status === 'due' ? 1 : '' })
  const sell = () => update({ new: '1' })

  return (
    <>
      <PageHead title="Ventes" subtitle="Caisse, encaissements, retours et historique.">
        <button type="button" className="btn btn-primary" onClick={sell}><Icon name="plus" />Nouvelle vente</button>
      </PageHead>
      <FilterBar active={active} onReset={reset}>
        <SearchInput value={filters.q} onChange={(q) => update({ q })} placeholder="Référence, nom ou téléphone…" label="Rechercher une vente" />
        <select className="select" value={status} onChange={(e) => update({ status: e.target.value })} aria-label="Statut">{STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <DateRange from={filters.from} to={filters.to} onChange={update} />
      </FilterBar>
      <Async state={list}>{(data) => !data.data.length ? (
        <div className="card">{active
          ? <Empty icon="search" title="Aucune vente ne correspond" action={<button type="button" className="btn btn-outline" onClick={reset}>Effacer les filtres</button>} />
          : <Empty icon="receipt" title="Aucune vente pour l'instant" action={<button type="button" className="btn btn-primary" onClick={sell}><Icon name="plus" />Ouvrir la caisse</button>}>Enregistrez votre première vente : le stock se met à jour automatiquement.</Empty>}</div>
      ) : <section className="card card-flush">
        <div className="table-wrap only-desktop"><table className="table no-stack">
          <thead><tr><th>Référence</th><th>Date</th><th>Cliente</th><th className="num">Articles</th><th>Statut</th><th className="num">Montant</th><th className="num">Reste à payer</th></tr></thead>
          <tbody>{data.data.map((s) => (
            <tr key={s.id} className="clickable" onClick={() => navigate(`/ventes/${s.id}`)}>
              <td><span className="strong">{s.reference}</span></td><td>{fmtDate(s.sale_date, true)}</td><td>{s.customer?.name || <span className="muted">{COUNTER}</span>}</td>
              <td className="num">{s.details_count}</td><td><StatusBadge status={s.status} /></td>
              <td className="num strong">{money(net(s), cur)}</td>
              <td className="num">{s.balance_due > 0 ? <span className="badge badge-warning">{money(s.balance_due, cur)}</span> : <span className="muted">{EMPTY}</span>}</td></tr>))}</tbody>
        </table></div>
        <ul className="row-cards only-mobile">{data.data.map((s) => <li key={s.id}><SaleRow s={s} amount={net(s)} cur={cur} /></li>)}</ul>
        <Pagination meta={data} onPage={(page) => update({ page })} />
      </section>}</Async>
      {params.get('new') === '1' && <SaleForm initialCustomerId={params.get('customer')} onClose={() => update({ new: '', customer: '' })} onSaved={() => list.reload()} />}
    </>
  )
}
