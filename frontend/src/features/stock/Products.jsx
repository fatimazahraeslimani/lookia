import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import ProductForm from './ProductForm'
import useUrlFilters from '../../hooks/useUrlFilters'
import { Async, EMPTY, Empty, FilterBar, PageHead, Pagination, SearchInput, Segmented, StatCard, StockBadge, Thumb, money, stockColor, useCurrency, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

const SORTS = [['', 'Plus récents'], ['name:asc', 'Nom (A à Z)'], ['quantity:asc', 'Stock le plus bas'], ['sale_price:desc', 'Prix le plus élevé'], ['sale_price:asc', 'Prix le plus bas']]

/** Quantity against the alert threshold: a full bar is 4× the threshold. */
function StockMeter({ p }) {
  const pct = p.quantity <= 0 ? 0 : Math.max(6, Math.min(100, Math.round((p.quantity / Math.max(1, p.min_threshold * 4)) * 100)))
  return (
    <div className="stock-meter" style={{ color: stockColor(p.stock_status) }}>
      <span className="stock-meter-text"><strong>{p.quantity}</strong> <span className="muted">· seuil {p.min_threshold}</span></span>
      <span className="stock-meter-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
    </div>
  )
}

export default function Products() {
  const navigate = useNavigate()
  const { can } = useAuth()
  const cur = useCurrency()
  const [params] = useSearchParams()
  const [filters, update, reset, active] = useUrlFilters(['q', 'category_id', 'stock', 'archived', 'sort'])
  const creating = params.get('new') === '1'
  const [sort, dir] = filters.sort.split(':')
  const list = useFetch('/products', { ...filters, sort: sort || undefined, dir: dir || undefined })
  const cats = useFetch('/categories').data || []
  const summary = useFetch('/dashboard').data
  const merchant = can('merchant')
  const k = summary?.kpis
  const toggleStock = (v) => update({ stock: filters.stock === v ? '' : v })
  const add = () => update({ new: '1' })

  return (
    <>
      <PageHead title="Produits" subtitle="Votre catalogue : prix, quantités et seuils d'alerte.">
        <button type="button" className="btn btn-primary" onClick={add}><Icon name="plus" />Ajouter un produit</button>
      </PageHead>

      {summary && (
        <div className="kpi-grid">
          <StatCard label="Produits actifs" value={k.products.toLocaleString('fr-FR')} />
          <StatCard label="Valeur du stock" value={money(k.stock_value, '').trim()} unit={cur} />
          <StatCard label="Stock faible" value={summary.alerts.low_count} tone={summary.alerts.low_count ? 'warning' : ''} active={filters.stock === 'low'} onClick={() => toggleStock('low')} />
          <StatCard label="En rupture" value={summary.alerts.out_count} tone={summary.alerts.out_count ? 'danger' : ''} active={filters.stock === 'out'} onClick={() => toggleStock('out')} />
        </div>
      )}

      <section className="card card-flush">
        <FilterBar className="card-toolbar" active={active} onReset={reset}>
          <SearchInput value={filters.q} onChange={(q) => update({ q })} placeholder="Nom ou référence…" label="Rechercher un produit" />
          <select className="select" aria-label="Catégorie" value={filters.category_id} onChange={(e) => update({ category_id: e.target.value })}>
            <option value="">Toutes les catégories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select className="select" aria-label="Trier par" value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <Segmented label="Statut" value={filters.archived} onChange={(v) => update({ archived: v })} options={[['', 'Actifs'], ['1', 'Archivés']]} />
        </FilterBar>

        <Async state={list}>{(data) => data.data.length === 0 ? (active
          ? <Empty icon="search" title="Aucun produit ne correspond" action={<button type="button" className="btn btn-outline" onClick={reset}>Effacer les filtres</button>}>Essayez un autre mot ou retirez un filtre.</Empty>
          : <Empty icon="hanger" title="Votre catalogue est vide" action={<button type="button" className="btn btn-primary" onClick={add}><Icon name="plus" />Ajouter un produit</button>}>Ajoutez vos pièces pour suivre le stock, vendre en caisse et lancer des essayages IA.</Empty>
        ) : <>
          {/* Desktop / tablet: table */}
          <div className="table-wrap only-desktop"><table className="table no-stack">
            <thead><tr><th>Produit</th><th>Catégorie</th><th className="num">Prix d'achat</th><th className="num">Prix de vente</th><th>Quantité</th><th>État</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{data.data.map((p) => (
              <tr key={p.id} className="clickable" onClick={() => navigate(`/produits/${p.id}`)}>
                <td><div className="cell-product"><Thumb src={p.image_url} alt="" /><div><Link to={`/produits/${p.id}`} onClick={(e) => e.stopPropagation()}><strong>{p.name}</strong></Link><small>{p.sku}</small></div></div></td>
                <td>{p.category?.name || <span className="muted">{EMPTY}</span>}</td>
                <td className="num">{money(p.purchase_price, cur)}</td>
                <td className="num strong">{money(p.sale_price, cur)}</td>
                <td><StockMeter p={p} /></td>
                <td><span className="badge-row"><StockBadge status={p.stock_status} />{p.is_archived && <span className="badge badge-neutral">Archivé</span>}</span></td>
                <td className="actions" onClick={(e) => e.stopPropagation()}>
                  {merchant && p.image_url && !p.is_archived && <Link to={`/essayage-virtuel?product=${p.id}`} className="btn btn-sm btn-ghost" title="Essayer ce produit avec l'IA"><Icon name="sparkles" />Essayer</Link>}
                </td>
              </tr>))}</tbody>
          </table></div>

          {/* Mobile: cards */}
          <ul className="product-cards only-mobile">
            {data.data.map((p) => (
              <li key={p.id}>
                <Link to={`/produits/${p.id}`} className="product-card">
                  <Thumb src={p.image_url} alt="" size="lg" />
                  <span className="product-card-body">
                    <span className="product-card-name"><strong>{p.name}</strong><small>{p.sku}{p.category?.name ? ` · ${p.category.name}` : ''}</small></span>
                    <span className="product-card-row"><strong className="num">{money(p.sale_price, cur)}</strong><span className="badge-row">{p.is_archived && <span className="badge badge-neutral">Archivé</span>}<StockBadge status={p.stock_status} /><span className="muted">{p.quantity} u.</span></span></span>
                  </span>
                </Link>
              </li>))}
          </ul>
          <Pagination meta={data} onPage={(page) => update({ page })} />
        </>}</Async>
      </section>
      {creating && <ProductForm onClose={() => update({ new: '' })} onSaved={(p) => navigate(`/produits/${p.id}`, { replace: true })} />}
    </>
  )
}
