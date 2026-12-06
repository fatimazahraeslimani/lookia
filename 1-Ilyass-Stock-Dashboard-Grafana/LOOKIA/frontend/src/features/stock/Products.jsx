import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import ProductForm from './ProductForm'
import { EMPTY, Empty, PageHead, Pagination, Segmented, Spinner, StockBadge, Thumb, money, stockColor, useCurrency, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

/** Quantity against the alert threshold: a full bar is 4× the threshold. */
function StockMeter({ p }) {
  const pct = p.quantity <= 0 ? 0 : Math.max(6, Math.min(100, Math.round((p.quantity / Math.max(1, p.min_threshold * 4)) * 100)))
  return (
    <div className="stock-meter" style={{ color: stockColor(p.stock_status) }}>
      <span style={{ color: 'var(--text-2)', fontVariantNumeric: 'tabular-nums' }}><strong style={{ color: 'var(--text)' }}>{p.quantity}</strong> <span className="muted">· seuil {p.min_threshold}</span></span>
      <span className="stock-meter-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
    </div>
  )
}

export default function Products() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const cur = useCurrency()
  const [creating, setCreating] = useState(false)
  const filters = Object.fromEntries(params.entries())
  const { data, loading, reload } = useFetch('/products', filters)
  const cats = useFetch('/categories').data || []
  const summary = useFetch('/dashboard').data
  const setFilter = (k, v) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v); else p.delete(k)
    if (k !== 'page') p.delete('page')
    setParams(p)
  }
  const merchant = can('merchant')
  const k = summary?.kpis

  return (
    <>
      <PageHead title="Produits" subtitle="Catalogue, prix, quantités et seuils d'alerte.">
        <button className="btn btn-primary" onClick={() => setCreating(true)}><Icon name="plus" />Ajouter un produit</button>
      </PageHead>

      {summary && (
        <div className="kpi-grid">
          <div className="card kpi"><span className="kpi-head">Produits actifs</span><div className="kpi-value"><strong>{k.products.toLocaleString('fr-FR')}</strong></div></div>
          <div className="card kpi"><span className="kpi-head">Valeur du stock (achat)</span><div className="kpi-value"><strong>{money(k.stock_value, '').trim()}</strong><span>{cur}</span></div></div>
          <button type="button" className="card kpi" style={{ textAlign: 'left', font: 'inherit', cursor: 'pointer' }} onClick={() => setFilter('stock', 'low')}>
            <span className="kpi-head">Stock faible</span><div className="kpi-value"><strong style={{ color: 'var(--warning)' }}>{summary.alerts.low_count}</strong></div></button>
          <button type="button" className="card kpi" style={{ textAlign: 'left', font: 'inherit', cursor: 'pointer' }} onClick={() => setFilter('stock', 'out')}>
            <span className="kpi-head">Rupture</span><div className="kpi-value"><strong style={{ color: 'var(--danger)' }}>{summary.alerts.out_count}</strong></div></button>
        </div>
      )}

      <section className="card card-flush">
        <div className="toolbar card-toolbar">
          <Segmented label="Statut" value={filters.archived || ''} onChange={(v) => setFilter('archived', v)} options={[['', 'Actifs'], ['1', 'Archivés']]} />
          <input className="input grow" type="search" aria-label="Rechercher par nom ou SKU" placeholder="Rechercher par nom ou SKU…" defaultValue={filters.q || ''}
            onKeyDown={(e) => e.key === 'Enter' && setFilter('q', e.target.value)} onBlur={(e) => setFilter('q', e.target.value)} />
          <select className="select" aria-label="Catégorie" value={filters.category_id || ''} onChange={(e) => setFilter('category_id', e.target.value)}>
            <option value="">Toutes les catégories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <div className="chips" role="group" aria-label="État du stock">
            {[['', 'Tous les stocks'], ['low', 'Stock faible'], ['out', 'Rupture']].map(([v, l]) => (
              <button key={v} type="button" className={`chip ${(filters.stock || '') === v ? 'is-active' : ''}`} aria-pressed={(filters.stock || '') === v} onClick={() => setFilter('stock', v)}>{l}</button>))}
          </div>
        </div>

        {loading || !data ? <Spinner /> : data.data.length === 0 ? (
          <Empty icon="box" title="Aucun produit" action={<button className="btn btn-primary" onClick={() => setCreating(true)}>Ajouter un produit</button>}>Aucun produit ne correspond à ces critères.</Empty>
        ) : <>
          {/* Desktop / tablet: table */}
          <div className="table-wrap only-desktop"><table className="table no-stack">
            <thead><tr><th>Produit</th><th>Catégorie</th><th className="num">Prix d'achat</th><th className="num">Prix de vente</th><th>Quantité</th><th>État</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{data.data.map((p) => (
              <tr key={p.id} className="clickable" onClick={() => navigate(`/produits/${p.id}`)}>
                <td><div className="cell-product"><Thumb src={p.image_url} alt="" /><div><Link to={`/produits/${p.id}`} onClick={(e) => e.stopPropagation()} style={{ color: 'var(--text)' }}><strong>{p.name}</strong></Link><small>{p.sku}</small></div></div></td>
                <td>{p.category?.name || <span className="muted">{EMPTY}</span>}</td>
                <td className="num">{money(p.purchase_price, cur)}</td>
                <td className="num"><strong style={{ fontWeight: 500, color: 'var(--text)' }}>{money(p.sale_price, cur)}</strong></td>
                <td><StockMeter p={p} /></td>
                <td><div className="row" style={{ gap: 4 }}><StockBadge status={p.stock_status} />{p.is_archived && <span className="badge badge-neutral">Archivé</span>}</div></td>
                <td className="actions" onClick={(e) => e.stopPropagation()}>
                  {merchant && p.image_url && !p.is_archived && <Link to={`/essayage-virtuel?product=${p.id}`} className="icon-btn" title="Essayage virtuel IA" aria-label={`Essayer ${p.name} en essayage virtuel`} style={{ color: 'var(--accent-text)' }}><Icon name="shirt" size={16} /></Link>}{' '}
                  <Link to={`/produits/${p.id}`} className="icon-btn" aria-label={`Ouvrir ${p.name}`}><Icon name="right" size={16} /></Link>
                </td>
              </tr>))}</tbody>
          </table></div>

          {/* Mobile: cards */}
          <ul className="product-cards only-mobile">
            {data.data.map((p) => (
              <li key={p.id}>
                <Link to={`/produits/${p.id}`} className="product-card">
                  <Thumb src={p.image_url} alt="" size="lg" />
                  <div className="product-card-body">
                    <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}><strong>{p.name}</strong><small>{p.sku}{p.category?.name ? ` · ${p.category.name}` : ''}</small></span>
                    <div className="product-card-row"><strong style={{ fontVariantNumeric: 'tabular-nums' }}>{money(p.sale_price, cur)}</strong><span className="row" style={{ gap: 4 }}><StockBadge status={p.stock_status} /><span className="muted" style={{ fontSize: '.8rem' }}>Qté {p.quantity}</span></span></div>
                    {p.is_archived && <span className="badge badge-neutral" style={{ alignSelf: 'flex-start' }}>Archivé</span>}
                  </div>
                </Link>
              </li>))}
          </ul>
          <Pagination meta={data} onPage={(n) => setFilter('page', n)} />
        </>}
      </section>
      {creating && <ProductForm onClose={() => setCreating(false)} onSaved={(p) => { setCreating(false); reload(); navigate(`/produits/${p.id}`) }} />}
    </>
  )
}
