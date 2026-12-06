import { PageHead, Spinner, fmtDate, money, useFetch } from '../../components/ui'

export default function AdminDashboard() {
  const { data } = useFetch('/admin/stats')
  if (!data) return <Spinner />
  const k = [['Commerçants', data.merchants], ['Utilisateurs', data.users], ['Produits', data.products], ['Ventes', data.sales],
    ["Chiffre d'affaires global", money(data.revenue)], ['Générations IA', data.generations], ['Publications', data.publications]]
  return (
    <>
      <PageHead title="Administration LOOKIA" subtitle="Statistiques globales de la plateforme." />
      <div className="grid grid-4" style={{ marginBottom: 20 }}>{k.map(([l, v]) => <div key={l} className="card"><div className="muted" style={{ fontSize: '.85rem' }}>{l}</div><div className="stat-value">{v}</div></div>)}</div>
      <div className="card"><h2 style={{ marginBottom: 12 }}>Activité récente (toutes boutiques)</h2>
        <div className="table-wrap"><table className="table"><thead><tr><th>Date</th><th>Utilisateur</th><th>Action</th><th>Entité</th><th>IP</th></tr></thead>
          <tbody>{data.activity.map((a) => <tr key={a.id}><td>{fmtDate(a.created_at, true)}</td><td>{a.user?.name}</td><td><code>{a.action}</code></td><td>{a.entity_type} #{a.entity_id}</td><td>{a.ip_address}</td></tr>)}</tbody></table></div></div>
    </>
  )
}
