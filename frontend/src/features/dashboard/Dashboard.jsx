import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import { SalesLine } from '../../components/ui/Charts'
import SaleRow from '../sales/SaleRow'
import { Async, COUNTER, EMPTY, PageHead, Spinner, StatCard, StatusBadge, Thumb, MOVE_TYPES, money, fmtDate, useCurrency, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

/** Tiny trend line from a real numeric series (no axes, decorative: the value is printed next to it). */
function Sparkline({ values }) {
  const v = (values || []).map(Number).filter((n) => Number.isFinite(n))
  if (v.length < 2 || v.every((n) => n === 0)) return null
  const max = Math.max(...v); const min = Math.min(...v)
  const d = v.map((n, i) => `${i ? 'L' : 'M'}${((i * 96) / (v.length - 1)).toFixed(1)} ${(25 - ((n - min) / (max - min || 1)) * 22).toFixed(1)}`).join(' ')
  return <svg className="spark" viewBox="0 0 96 28" aria-hidden="true"><path d={d} /></svg>
}

function StockAlerts({ alerts, images }) {
  return (
    <section className="card">
      <div className="card-title"><h2>Stock à surveiller</h2><Link to="/produits?stock=low" className="card-link">Tout voir</Link></div>
      <div className="list">
        {alerts.map((p) => (
          <Link key={p.id} to={`/produits/${p.id}`} className="list-item">
            <span className="list-media"><Thumb src={images.get(p.id)} alt="" size="sm" /><span><strong className="truncate">{p.name}</strong><small>{p.sku} · seuil {p.min_threshold}</small></span></span>
            <span className={`badge badge-${p.quantity <= 0 ? 'danger' : 'warning'}`}>{p.quantity <= 0 ? 'Rupture' : `Reste ${p.quantity}`}</span>
          </Link>))}
        {!alerts.length && <p className="muted">Aucun article sous son seuil d'alerte.</p>}
      </div>
    </section>
  )
}

/** Best sellers over 30 days (merchant only: /stats). Thumbnails come from the product list. */
function TopProducts({ images }) {
  const { data, loading } = useFetch('/stats', { days: 30 })
  const top = (data?.commercial?.top_products || []).slice(0, 5)
  const max = Math.max(1, ...top.map((t) => Number(t.qty)))
  return (
    <section className="card">
      <div className="card-title"><div><h2>Meilleures ventes</h2><p>Unités vendues sur 30 jours</p></div><Link to="/statistiques" className="card-link">Statistiques</Link></div>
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
    <section className="card">
      <div className="card-title"><h2>Derniers mouvements</h2><Link to="/mouvements-stock" className="card-link">Tout voir</Link></div>
      <div className="list">
        {data.recent_movements.slice(0, 5).map((m) => (
          <div key={m.id} className="list-item"><span className="list-media"><span><strong>{m.product?.name}</strong><small>{m.user?.name || EMPTY} · {fmtDate(m.created_at, true)}</small></span></span>
            <span className={`badge badge-${MOVE_TYPES[m.type][0]}`}>{MOVE_TYPES[m.type][1]} {m.type === 'out' ? `−${m.quantity}` : m.quantity > 0 ? `+${m.quantity}` : m.quantity}</span></div>))}
        {data.recent_generations.slice(0, 2).map((g) => (
          <div key={`g${g.id}`} className="list-item"><span className="list-media"><span><strong>Essayage IA · {g.product?.name || 'image importée'}</strong><small>{fmtDate(g.created_at, true)}</small></span></span><StatusBadge status={g.status} /></div>))}
        {!data.recent_movements.length && !data.recent_generations.length && <p className="muted">Aucune activité.</p>}
      </div>
    </section>
  )
}

/** What needs attention now, from real counters only. Nothing to do: one reassuring line. */
function Todo({ data, merchant }) {
  const due = useFetch(merchant ? '/sales' : null, { due: 1, per_page: 1 }).data?.total || 0
  const n = (v, one, many) => `${v} ${v > 1 ? many : one}`
  const items = [
    data.alerts.out_count > 0 && ['danger', 'box', n(data.alerts.out_count, 'article en rupture', 'articles en rupture'), 'Réapprovisionner', '/produits?stock=out'],
    data.alerts.low_count > 0 && ['warning', 'alert', n(data.alerts.low_count, 'article bientôt épuisé', 'articles bientôt épuisés'), 'Voir les articles', '/produits?stock=low'],
    due > 0 && ['warning', 'collect', n(due, 'vente à encaisser', 'ventes à encaisser'), 'Encaisser', '/ventes?status=due'],
    merchant && data.kpis.todo > 0 && ['danger', 'megaphone', n(data.kpis.todo, 'publication à traiter', 'publications à traiter'), 'Traiter', '/reseaux-sociaux/publications?tab=todo'],
  ].filter(Boolean)
  return (
    <section aria-labelledby="todo-title" className="todo">
      <h2 id="todo-title">À faire</h2>
      {items.length ? (
        <ul>{items.map(([tone, icon, label, action, to]) => (
          <li key={to}><Link to={to} className={`todo-item is-${tone}`}><span className="todo-icon"><Icon name={icon} /></span><span><strong>{label}</strong><small>{action}</small></span><Icon name="right" size={16} /></Link></li>))}</ul>
      ) : <p className="todo-clear"><Icon name="done" />Tout est à jour : rien ne demande votre attention.</p>}
    </section>
  )
}

/** First visit: no product yet, so figures would all be zero. Shows where to start instead. */
function FirstSteps({ merchant }) {
  const steps = [
    ['hanger', 'Ajoutez votre premier produit', 'Nom, référence, prix, quantité et photo.', '/produits?new=1', 'Ajouter un produit'],
    merchant && ['receipt', 'Enregistrez une vente', 'La caisse met le stock à jour toute seule.', '/ventes', 'Voir les ventes'],
    merchant && ['sparkles', 'Essayez une pièce avec l\'IA', 'Une photo de personne et un article de votre stock.', '/essayage-virtuel', 'Ouvrir l\'essayage'],
  ].filter(Boolean)
  return (
    <section className="card first-steps">
      <h2>Pour bien démarrer</h2>
      <ol>{steps.map(([icon, title, text, to, cta], i) => (
        <li key={to}><span className="todo-icon"><Icon name={icon} /></span><div><strong>{title}</strong><p className="muted">{text}</p></div>
          <Link to={to} className={`btn ${i ? 'btn-outline' : 'btn-primary'}`}>{cta}</Link></li>))}</ol>
    </section>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const cur = useCurrency()
  const dash = useFetch('/dashboard')
  // Product photos for thumbnails (the dashboard endpoint returns names only)
  const products = useFetch('/products', { per_page: 100 }).data
  const images = useMemo(() => new Map((products?.data || []).map((p) => [p.id, p.image_url])), [products])
  const merchant = user.role === 'merchant'
  const [today] = useState(() => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))

  return (
    <>
      <PageHead title={`Bonjour, ${user.name.split(' ')[0]}`} subtitle={today.charAt(0).toUpperCase() + today.slice(1)}>
        {merchant ? <>
          <Link to="/reseaux-sociaux/publications" className="btn btn-outline only-desktop"><Icon name="megaphone" />Publier</Link>
          <Link to="/essayage-virtuel" className="btn btn-outline only-desktop"><Icon name="sparkles" />Essayage IA</Link>
          <Link to="/ventes?new=1" className="btn btn-primary"><Icon name="plus" />Nouvelle vente</Link>
        </> : <Link to="/mouvements-stock?new=1" className="btn btn-primary"><Icon name="plus" />Nouveau mouvement</Link>}
      </PageHead>
      <Async state={dash} kind="page">{(data) => {
        const k = data.kpis
        if (!k.products && !data.recent_sales.length) return <FirstSteps merchant={merchant} />
        const delta = k.revenue_prev_month > 0 ? Math.round(((k.revenue_month - k.revenue_prev_month) / k.revenue_prev_month) * 100) : null
        const day = data.sales_chart.values.at(-1) || 0
        const alerts = [...data.alerts.out, ...data.alerts.low].slice(0, 5)
        return <>
          <Todo data={data} merchant={merchant} />

          <div className="kpi-grid">
            <StatCard icon="trend" label="Chiffre d'affaires du mois" value={money(k.revenue_month, '').trim()} unit={cur}
              foot={<>{delta !== null ? <span className={`kpi-trend ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '+' : '−'}{Math.abs(delta)} % sur un mois</span> : <span className="muted">Mois en cours</span>}<Sparkline values={data.sales_chart.values} /></>} />
            <StatCard icon="receipt" label="Ventes du mois" value={k.sales_month.toLocaleString('fr-FR')} foot={<span className="muted">Aujourd'hui : {money(day, cur)}</span>} />
            <StatCard icon="box" label="Valeur du stock" value={money(k.stock_value, '').trim()} unit={cur} foot={<span className="muted">{k.products.toLocaleString('fr-FR')} produit{k.products > 1 ? 's' : ''}, au prix d'achat</span>} />
            <StatCard icon="send" label="Publications en ligne" value={k.publications.toLocaleString('fr-FR')} to={merchant ? '/reseaux-sociaux/publications?tab=scheduled' : undefined}
              foot={<span className="muted">{k.scheduled} programmée{k.scheduled > 1 ? 's' : ''}</span>} />
          </div>

          <div className="dash-row">
            <section className="card">
              <div className="card-title"><div><h2>Ventes des 30 derniers jours</h2><p>Chiffre d'affaires par jour, en {cur}</p></div></div>
              <SalesLine series={data.sales_chart} currency={cur} />
            </section>
            {merchant ? <TopProducts images={images} /> : <StockAlerts alerts={alerts} images={images} />}
          </div>

          <div className="dash-row">
            <section className="card card-flush">
              <div className="card-title card-title-flush"><h2>Dernières ventes</h2>{merchant && <Link to="/ventes" className="card-link">Tout voir</Link>}</div>
              {!data.recent_sales.length ? <p className="muted card-pad">Aucune vente enregistrée.</p> : <>
                <div className="table-wrap only-desktop"><table className="table no-stack">
                  <thead><tr><th>Référence</th><th>Cliente</th><th>Date</th><th>Statut</th><th className="num">Montant</th></tr></thead>
                  <tbody>{data.recent_sales.map((s) => (
                    <tr key={s.id}>
                      <td>{merchant ? <Link to={`/ventes/${s.id}`} className="strong">{s.reference}</Link> : <strong className="strong">{s.reference}</strong>}</td>
                      <td>{s.customer?.name || COUNTER}</td>
                      <td className="muted">{fmtDate(s.sale_date)}</td>
                      <td><StatusBadge status={s.status} /></td>
                      <td className="num strong">{money(s.total_amount, cur)}</td>
                    </tr>))}</tbody>
                </table></div>
                <ul className="row-cards only-mobile">
                  {data.recent_sales.map((s) => <li key={s.id}><SaleRow s={s} amount={s.total_amount} cur={cur} link={merchant} /></li>)}
                </ul>
              </>}
            </section>
            <div className="stack">
              {merchant && alerts.length > 0 && <StockAlerts alerts={alerts} images={images} />}
              <Activity data={data} />
            </div>
          </div>
        </>
      }}</Async>
    </>
  )
}
