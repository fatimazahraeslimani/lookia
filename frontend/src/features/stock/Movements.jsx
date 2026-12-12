import { useSearchParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import MovementForm from './MovementForm'
import useUrlFilters from '../../hooks/useUrlFilters'
import { Async, DateRange, EMPTY, Empty, FilterBar, MOVE_TYPES, PageHead, Pagination, fmtDate, signed, useFetch } from '../../components/ui'

export default function Movements() {
  const [params] = useSearchParams()
  const [filters, update, reset, active] = useUrlFilters(['type', 'from', 'to'])
  const list = useFetch('/stock/movements', filters)
  const add = () => update({ new: '1' })
  return (
    <>
      <PageHead title="Mouvements de stock" subtitle="Chaque entrée, sortie, retour ou correction, avec son auteur.">
        <button type="button" className="btn btn-primary" onClick={add}><Icon name="plus" />Nouveau mouvement</button>
      </PageHead>
      <FilterBar active={active} onReset={reset}>
        <select className="select" aria-label="Type de mouvement" value={filters.type} onChange={(e) => update({ type: e.target.value })}><option value="">Tous les types</option>{Object.entries(MOVE_TYPES).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select>
        <DateRange from={filters.from} to={filters.to} onChange={update} />
      </FilterBar>
      <Async state={list}>{(data) => !data.data.length ? <div className="card">{active
        ? <Empty icon="search" title="Aucun mouvement sur ces critères" action={<button type="button" className="btn btn-outline" onClick={reset}>Effacer les filtres</button>} />
        : <Empty icon="swap" title="Aucun mouvement" action={<button type="button" className="btn btn-primary" onClick={add}><Icon name="plus" />Nouveau mouvement</button>}>Les ventes et les achats reçus s'ajoutent ici automatiquement.</Empty>}</div> : <section className="card card-flush">
        <div className="table-wrap only-desktop"><table className="table no-stack">
          <thead><tr><th>Date</th><th>Produit</th><th>Type</th><th className="num">Quantité</th><th className="num">Stock</th><th>Motif</th><th>Par</th></tr></thead>
          <tbody>{data.data.map((m) => (
            <tr key={m.id}><td>{fmtDate(m.created_at, true)}</td><td><span className="cell-product"><span><strong>{m.product?.name}</strong><small>{m.product?.sku}</small></span></span></td>
              <td><span className={`badge badge-${MOVE_TYPES[m.type][0]}`}>{MOVE_TYPES[m.type][1]}</span></td>
              <td className="num">{signed(m)}</td>
              <td className="num">{m.quantity_before} → <strong className="strong">{m.quantity_after}</strong></td><td>{m.reason || EMPTY}</td><td>{m.user?.name || EMPTY}</td></tr>))}</tbody>
        </table></div>
        <ul className="row-cards only-mobile">{data.data.map((m) => (
          <li key={m.id}><div className="row-card">
            <span className="row-card-line"><strong>{m.product?.name}</strong><span className={`badge badge-${MOVE_TYPES[m.type][0]}`}>{MOVE_TYPES[m.type][1]} {signed(m)}</span></span>
            <span className="row-card-line"><small>{fmtDate(m.created_at, true)}{m.reason ? ` · ${m.reason}` : ''}</small><small className="num">{m.quantity_before} → {m.quantity_after}</small></span>
          </div></li>))}</ul>
        <Pagination meta={data} onPage={(page) => update({ page })} />
      </section>}</Async>
      {params.get('new') === '1' && <MovementForm onClose={() => update({ new: '' })} onSaved={() => { update({ new: '' }); list.reload() }} />}
    </>
  )
}
