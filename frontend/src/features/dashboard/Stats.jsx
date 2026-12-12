import { useState } from 'react'
import { CategoryDoughnut, MarketingBars, SalesLine } from '../../components/ui/Charts'
import { Async, Empty, PageHead, Segmented, StatCard, fmtDate, money, useCurrency, useFetch } from '../../components/ui'
import { activityLabel } from './activity'

const PERIODS = [[7, '7 jours'], [30, '30 jours'], [90, '3 mois'], [365, '1 an']]

export default function Stats() {
  const [days, setDays] = useState(30)
  const cur = useCurrency()
  const stats = useFetch('/stats', { days })
  const amount = (v) => money(v, '').trim()
  return (
    <>
      <PageHead title="Statistiques" subtitle="Vos ventes, votre stock et vos réseaux sociaux.">
        <Segmented label="Période" value={days} onChange={setDays} options={PERIODS} />
      </PageHead>
      <Async state={stats} kind="page">{({ commercial: c, marketing: m, activity }) => <>
        <section className="section" aria-labelledby="st-com">
          <h2 id="st-com" className="section-head">Ventes et stock</h2>
          <div className="kpi-grid">
            <StatCard label="Chiffre d'affaires" value={amount(c.revenue)} unit={cur} icon="trend" />
            <StatCard label="Ventes" value={c.sales_count.toLocaleString('fr-FR')} icon="receipt" />
            <StatCard label="Achats reçus" value={amount(c.purchases_total)} unit={cur} icon="purchase" />
            <StatCard label="Valeur du stock" value={amount(c.stock_value)} unit={cur} icon="box" foot={<span className="muted">Prix d'achat, {c.products} produits</span>} />
          </div>
          <div className="dash-row">
            <div className="card"><div className="card-title"><h3>Évolution des ventes</h3></div><SalesLine series={c.sales_chart} currency={cur} /></div>
            <div className="card"><div className="card-title"><h3>Stock par catégorie</h3></div><CategoryDoughnut rows={c.by_category} /></div>
          </div>
          <div className="card card-flush">
            <div className="card-title card-title-flush"><div><h3>Produits les plus vendus</h3><p>Quantités et montants avant retours et remises</p></div></div>
            {!c.top_products.length ? <p className="muted card-pad">Aucune vente sur la période.</p>
              : <div className="table-wrap"><table className="table"><thead><tr><th>Produit</th><th className="num">Quantité</th><th className="num">Montant</th></tr></thead>
                <tbody>{c.top_products.map((t) => <tr key={t.product_id}><td><span className="cell-product"><span><strong>{t.product?.name || 'Produit supprimé'}</strong><small>{t.product?.sku}</small></span></span></td><td className="num">{t.qty}</td><td className="num">{money(t.revenue, cur)}</td></tr>)}</tbody></table></div>}
          </div>
        </section>

        <section className="section" aria-labelledby="st-soc">
          <h2 id="st-soc" className="section-head">Réseaux sociaux</h2>
          <p className="muted section-note">Chiffres renvoyés par Instagram, Facebook et TikTok quand ils les fournissent, depuis le début (la période choisie ne s'applique pas ici).</p>
          <div className="kpi-grid">
            <StatCard label="Publications en ligne" value={m.publications} icon="send" />
            <StatCard label="Vues" value={m.views.toLocaleString('fr-FR')} icon="eye" />
            <StatCard label="J'aime" value={m.likes.toLocaleString('fr-FR')} icon="heart" foot={<span className="muted">{m.comments} commentaires, {m.shares} partages</span>} />
            <StatCard label="Taux d'engagement" value={m.engagement_rate !== null ? `${m.engagement_rate.toLocaleString('fr-FR')} %` : 'n. d.'} icon="chart" foot={m.engagement_rate === null && <span className="muted">Vues non communiquées</span>} />
          </div>
          <div className="dash-row">
            <div className="card"><div className="card-title"><h3>Six derniers mois</h3></div>
              {m.chart.pubs.some(Boolean) ? <MarketingBars series={m.chart} /> : <Empty icon="share" title="Aucune publication en ligne">Les statistiques apparaîtront après vos premières publications.</Empty>}</div>
            <div className="card"><div className="card-title"><h3>Journal d'activité</h3></div>
              <div className="list list-scroll">{activity.map((a) => (
                <div key={a.id} className="list-item"><span><strong>{activityLabel(a.action)}</strong><br /><small className="muted">{a.user?.name}</small></span><small className="muted">{fmtDate(a.created_at, true)}</small></div>))}
                {!activity.length && <p className="muted">Aucune activité.</p>}</div></div>
          </div>
        </section>
      </>}</Async>
    </>
  )
}
