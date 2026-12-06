import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { SalesLine, MarketingBars } from '../../components/ui/Charts'
import { EMPTY, Empty, PageHead, Spinner, StatusBadge, Thumb, MOVE_TYPES, money, fmtDate, useCurrency, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

/** Tiny trend line from a real numeric series (no axes, decorative: the value is printed next to it). */
function Sparkline({ values }) {
  const v = (values || []).map(Number).filter((n) => Number.isFinite(n))
  if (v.length < 2 || v.every((n) => n === 0)) return null
  const max = Math.max(...v); const min = Math.min(...v)
  const d = v.map((n, i) => `${i ? 'L' : 'M'}${((i * 96) / (v.length - 1)).toFixed(1)} ${(25 - ((n - min) / (max - min || 1)) * 22).toFixed(1)}`).join(' ')
  return <svg className="spark" viewBox="0 0 96 28" aria-hidden="true"><path d={d} /></svg>
}

function Kpi({ icon, label, value, unit, foot, series }) {
  return (
    <section className="card kpi">
      <div className="kpi-head"><span>{label}</span><Icon name={icon} size={16} /></div>
      <div className="kpi-value"><strong>{value}</strong>{unit && <span>{unit}</span>}</div>
      <div className="kpi-foot">{foot}<Sparkline values={series} /></div>
    </section>
  )
}

/** Best sellers over 30 days (merchant only: /stats). Thumbnails come from the product list. */
function TopProducts({ images }) {
  const { data, loading } = useFetch('/stats', { days: 30 })
  const top = (data?.commercial?.top_products || []).slice(0, 5)
  const max = Math.max(1, ...top.map((t) => Number(t.qty)))
  return (
    <section className="card" data-reveal style={{ '--d': 1 }}>
      <div className="card-title"><div><h2>Meilleures ventes</h2><p>Unités vendues, 30 jours</p></div><Link to="/statistiques" className="card-link">Statistiques</Link></div>
      {loading && !data ? <Spinner /> : !top.length ? <p className="muted">Aucune vente sur la période.</p> : (
        <ol className="rank">
          {top.map((t) => (
            <li key={t.product_id}>
              <Thumb src={images.get(t.product_id)} alt="" size="sm" />
              <div className="rank-body">
                <div className="rank-line"><strong>{t.product?.name || 'Produit supprimé'}</strong><span className="muted">{Number(t.qty)} u.</span></div>
                <div className="rank-bar"><span style={{ width: `${Math.round((Number(t.qty) / max) * 100)}%` }} /></div>
              </div>
            </li>))}
        </ol>)}
    </section>
  )
}

function Activity({ data }) {
  return (
    <section className="card" data-reveal style={{ '--d': 2 }}>
      <div className="card-title"><h2>Activité récente</h2><Link to="/mouvements-stock" className="card-link">Mouvements</Link></div>
      <div className="list">
        {data.recent_movements.map((m) => (
          <div key={m.id} className="list-item"><span className="list-media"><span><strong>{m.product?.name}</strong><small>{m.user?.name || EMPTY} · {fmtDate(m.created_at, true)}</small></span></span>
            <span className={`badge badge-${MOVE_TYPES[m.type][0]}`}>{MOVE_TYPES[m.type][1]} {m.type === 'out' ? `−${m.quantity}` : m.quantity > 0 ? `+${m.quantity}` : m.quantity}</span></div>))}
        {data.recent_generations.map((g) => (
          <div key={`g${g.id}`} className="list-item"><span className="list-media"><span><strong>Génération IA · {g.product?.name || 'image importée'}</strong><small>{fmtDate(g.created_at, true)}</small></span></span><StatusBadge status={g.status} /></div>))}
        {!data.recent_movements.length && !data.recent_generations.length && <p className="muted">Aucune activité.</p>}
      </div>
    </section>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const cur = useCurrency()
  const { data, loading } = useFetch('/dashboard')
  // Product photos for thumbnails (the dashboard endpoint returns names only)
  const products = useFetch('/products', { per_page: 100 }).data
  const images = useMemo(() => new Map((products?.data || []).map((p) => [p.id, p.image_url])), [products])
  const merchant = user.role === 'merchant'
  const [today] = useState(() => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))
  if (loading || !data) return <Spinner />

  const k = data.kpis
  const delta = k.revenue_prev_month > 0 ? Math.round(((k.revenue_month - k.revenue_prev_month) / k.revenue_prev_month) * 100) : null
  const alerts = [...data.alerts.out, ...data.alerts.low].slice(0, 6)

  return (
    <>
      <section className="dash-welcome">
        <PageHead title={`Bonjour, ${user.name.split(' ')[0]}`} subtitle="Voici l'activité de votre boutique." eyebrow={today.charAt(0).toUpperCase() + today.slice(1)}>
          {merchant && <Link to="/ventes?new=1" className="btn btn-primary"><Icon name="plus" />Nouvelle vente</Link>}
        </PageHead>
        {/* Licensed photograph (Pexels License): see /assets/photos/CREDITS.md */}
        <img className="dash-welcome-img" src="/assets/photos/dashboard-casablanca.jpg" alt="" />
      </section>

      <div className="kpi-grid">
        <Kpi icon="trend" label="Chiffre d'affaires (mois)" value={money(k.revenue_month, '').trim()} unit={cur} series={data.sales_chart.values}
          foot={delta !== null ? <span className={`kpi-trend ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '+' : '−'}{Math.abs(delta)} % vs mois dernier</span> : <span className="muted">{k.sales_month} vente(s) ce mois</span>} />
        <Kpi icon="box" label="Produits actifs" value={k.products.toLocaleString('fr-FR')} foot={<span className="muted">Valeur stock : {money(k.stock_value, cur)}</span>} />
        <Kpi icon="send" label="Publications en ligne" value={k.publications.toLocaleString('fr-FR')} series={data.marketing_chart.pubs}
          foot={merchant && k.todo > 0
            ? <Link className="kpi-trend down" to="/reseaux-sociaux/publications?tab=todo">{k.todo} à traiter</Link>
            : merchant
              ? <Link className="kpi-trend" style={{ background: 'var(--primary-50)', color: 'var(--accent-text)' }} to="/reseaux-sociaux/publications?tab=scheduled">{k.scheduled} programmée(s)</Link>
              : <span className="kpi-trend" style={{ background: 'var(--primary-50)', color: 'var(--accent-text)' }}>{k.scheduled} programmée(s)</span>} />
        <Kpi icon="chat" label="Interactions" value={(k.interactions ?? 0).toLocaleString('fr-FR')} series={data.marketing_chart.likes} foot={<span className="muted">J'aime, commentaires et partages · {k.generations} image(s) IA</span>} />
      </div>

      <div className="dash-row">
        <section className="card">
          <div className="card-title"><div><h2>Évolution des ventes (30 jours)</h2><p>Chiffre d'affaires quotidien, en {cur}</p></div></div>
          <SalesLine series={data.sales_chart} currency={cur} />
        </section>

        <section className="card">
          <div className="card-title"><h2>Alertes stock</h2><Link to="/produits?stock=low" className="card-link">Tout voir</Link></div>
          <div className="row" style={{ gap: 6, marginBottom: 6 }}>
            <Link to="/produits?stock=out" className="badge badge-danger">{data.alerts.out_count} rupture(s)</Link>
            <Link to="/produits?stock=low" className="badge badge-warning">{data.alerts.low_count} stock(s) faible(s)</Link>
          </div>
          <div className="list">
            {alerts.map((p) => (
              <Link key={p.id} to={`/produits/${p.id}`} className="list-item">
                <span className="list-media"><Thumb src={images.get(p.id)} alt="" size="sm" /><span><strong className="truncate">{p.name}</strong><small>{p.sku} · seuil {p.min_threshold}</small></span></span>
                <span className={`badge badge-${p.quantity <= 0 ? 'danger' : 'warning'}`}>{p.quantity <= 0 ? 'Rupture' : p.quantity}</span>
              </Link>))}
            {!alerts.length && <p className="muted">Aucune alerte de stock.</p>}
          </div>
          {alerts.length > 0 && <Link to="/mouvements-stock" className="btn btn-outline btn-block" style={{ marginTop: 12 }}>Réapprovisionner</Link>}
        </section>
      </div>

      <div className="dash-row">
        <section className="card card-flush" data-reveal>
          <div className="card-title" style={{ padding: '16px 18px 0' }}><h2>Dernières ventes</h2>{merchant && <Link to="/ventes" className="card-link">Tout voir</Link>}</div>
          {!data.recent_sales.length ? <p className="muted" style={{ padding: '0 18px 18px' }}>Aucune vente enregistrée.</p> : <>
            <div className="table-wrap only-desktop"><table className="table no-stack">
              <thead><tr><th>Référence</th><th>Client</th><th>Date</th><th>Statut</th><th className="num">Montant</th></tr></thead>
              <tbody>{data.recent_sales.map((s) => (
                <tr key={s.id}>
                  <td>{merchant ? <Link to={`/ventes/${s.id}`} style={{ color: 'var(--text)', fontWeight: 500 }}>{s.reference}</Link> : <strong style={{ fontWeight: 500, color: 'var(--text)' }}>{s.reference}</strong>}</td>
                  <td>{s.customer?.name || 'Client comptoir'}</td>
                  <td className="muted">{fmtDate(s.sale_date)}</td>
                  <td><StatusBadge status={s.status} /></td>
                  <td className="num"><strong style={{ fontWeight: 500, color: 'var(--text)' }}>{money(s.total_amount, cur)}</strong></td>
                </tr>))}</tbody>
            </table></div>
            <ul className="product-cards only-mobile">
              {data.recent_sales.map((s) => (
                <li key={s.id} className="product-card">
                  <div className="product-card-body">
                    <div className="product-card-row"><strong>{s.customer?.name || 'Client comptoir'}</strong><strong>{money(s.total_amount, cur)}</strong></div>
                    <div className="product-card-row"><small>{s.reference} · {fmtDate(s.sale_date)}</small><StatusBadge status={s.status} /></div>
                  </div>
                </li>))}
            </ul>
          </>}
        </section>
        {merchant ? <TopProducts images={images} /> : <Activity data={data} />}
      </div>

      <div className={`grid ${merchant ? 'grid-3' : 'grid-2'}`}>
        <section className="card" data-reveal>
          <div className="card-title"><h2>Raccourcis</h2></div>
          <div className="quick-links">
            {merchant && <Link to="/ventes?new=1" className="quick-link"><span className="stat-icon neutral"><Icon name="cart" /></span><span><strong>Nouvelle vente</strong><small>Encaisser une commande</small></span><Icon name="right" size={15} /></Link>}
            <Link to="/produits" className="quick-link"><span className="stat-icon neutral"><Icon name="box" /></span><span><strong>Gestion de stock</strong><small>Produits, mouvements, alertes</small></span><Icon name="right" size={15} /></Link>
            {merchant && <Link to="/essayage-virtuel" className="quick-link"><span className="stat-icon"><Icon name="shirt" /></span><span><strong>Essayage virtuel IA</strong><small>Porter un produit sur une photo</small></span><Icon name="right" size={15} /></Link>}
            {merchant && <Link to="/reseaux-sociaux/studio" className="quick-link"><span className="stat-icon"><Icon name="studio" /></span><span><strong>Créer un visuel</strong><small>Post, story ou carrousel pour vos réseaux</small></span><Icon name="right" size={15} /></Link>}
            {merchant && <Link to="/reseaux-sociaux/publications" className="quick-link"><span className="stat-icon"><Icon name="megaphone" /></span><span><strong>Publier sur mes réseaux</strong><small>Instagram, Facebook et TikTok</small></span><Icon name="right" size={15} /></Link>}
          </div>
        </section>
        <section className="card" data-reveal style={{ '--d': 1 }}>
          <div className="card-title"><div><h2>Performances marketing (6 mois)</h2><p>Publications en ligne</p></div></div>
          {data.marketing_chart.pubs.some(Boolean) ? <MarketingBars series={data.marketing_chart} small />
            : <Empty icon="share" title="Aucune publication en ligne">Les statistiques apparaîtront après vos premières publications.</Empty>}
        </section>
        {merchant && <Activity data={data} />}
      </div>
    </>
  )
}
