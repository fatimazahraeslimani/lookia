import { useState } from 'react'
import { CategoryDoughnut, MarketingBars, SalesLine } from '../../components/ui/Charts'
import { PageHead, Spinner, fmtDate, money, useCurrency, useFetch } from '../../components/ui'

export default function Stats() {
  const [days, setDays] = useState(30)
  const cur = useCurrency()
  const { data, loading } = useFetch('/stats', { days })
  return (
    <>
      <PageHead title="Statistiques" subtitle="Indicateurs commerciaux et marketing.">
        <select className="select" style={{ width: 200 }} value={days} onChange={(e) => setDays(+e.target.value)}>
          {[7, 30, 90, 365].map((d) => <option key={d} value={d}>{d} derniers jours</option>)}
        </select>
      </PageHead>
      {loading || !data ? <Spinner /> : <>
        <h2 style={{ marginBottom: 12 }}>Commercial</h2>
        <div className="grid grid-4" style={{ marginBottom: 20 }}>
          {[['Produits', data.commercial.products], ['Valeur du stock (achat)', money(data.commercial.stock_value, cur)],
            ['Nombre de ventes', data.commercial.sales_count], ["Chiffre d'affaires", money(data.commercial.revenue, cur)]].map(([l, v]) => (
            <div key={l} className="card"><div className="muted" style={{ fontSize: '.85rem' }}>{l}</div><div className="stat-value">{v}</div></div>))}
        </div>
        <div className="grid grid-2" style={{ marginBottom: 20 }}>
          <div className="card"><h2 style={{ marginBottom: 14 }}>Évolution des ventes</h2><SalesLine series={data.commercial.sales_chart} currency={cur} /></div>
          <div className="card"><h2 style={{ marginBottom: 14 }}>Valeur du stock par catégorie</h2><CategoryDoughnut rows={data.commercial.by_category} /></div>
        </div>
        <div className="card" style={{ marginBottom: 28 }}>
          <h2 style={{ marginBottom: 14 }}>Produits les plus vendus</h2>
          <div className="table-wrap"><table className="table"><thead><tr><th>Produit</th><th className="num">Quantité</th><th className="num">CA</th></tr></thead>
            <tbody>{data.commercial.top_products.map((t) => <tr key={t.product_id}><td>{t.product?.name} <small className="muted">{t.product?.sku}</small></td><td className="num">{t.qty}</td><td className="num">{money(t.revenue, cur)}</td></tr>)}
              {!data.commercial.top_products.length && <tr><td colSpan="3" className="muted">Aucune vente sur la période.</td></tr>}</tbody></table></div>
        </div>

        <h2 style={{ marginBottom: 12 }}>Marketing</h2>
        <div className="grid grid-4" style={{ marginBottom: 20 }}>
          {[['Publications', data.marketing.publications], ['Vues', data.marketing.views], ["J'aime", data.marketing.likes],
            ["Taux d'engagement", data.marketing.engagement_rate !== null ? `${data.marketing.engagement_rate} %` : 'n/d']].map(([l, v]) => (
            <div key={l} className="card"><div className="muted" style={{ fontSize: '.85rem' }}>{l}</div><div className="stat-value">{v}</div></div>))}
        </div>
        <p className="muted" style={{ marginBottom: 12, fontSize: '.85rem' }}>Les vues, mentions J'aime, commentaires et partages proviennent des API des réseaux lorsqu'elles les fournissent (bouton « Actualiser les stats » sur une publication).</p>
        <div className="grid grid-2" style={{ marginBottom: 20 }}>
          <div className="card"><h2 style={{ marginBottom: 14 }}>Performances mensuelles</h2><MarketingBars series={data.marketing.chart} /></div>
          <div className="card"><h2 style={{ marginBottom: 14 }}>Historique des opérations</h2>
            <div className="list" style={{ maxHeight: 280, overflowY: 'auto' }}>{data.activity.map((a) => (
              <div key={a.id} className="list-item"><span><code>{a.action}</code><br /><small className="muted">{a.user?.name}</small></span><small className="muted">{fmtDate(a.created_at, true)}</small></div>))}
            </div></div>
        </div>
      </>}
    </>
  )
}
