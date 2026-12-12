import { Async, EMPTY, PageHead, StatCard, fmtDate, money, useFetch } from '../../components/ui'
import { activityLabel } from '../dashboard/activity'

export default function AdminDashboard() {
  const stats = useFetch('/admin/stats')
  const figures = (data) => [['Commerçants', data.merchants], ['Utilisateurs', data.users], ['Produits', data.products], ['Ventes', data.sales],
    ["Chiffre d'affaires cumulé", money(data.revenue)], ['Générations IA', data.generations], ['Publications', data.publications]]
  return (
    <>
      <PageHead title="Vue d'ensemble" subtitle="L'activité de toutes les boutiques de la plateforme." />
      <Async state={stats} kind="page">{(data) => <>
      <div className="kpi-grid">{figures(data).map(([l, v]) => <StatCard key={l} label={l} value={v} />)}</div>
      <div className="card card-flush"><div className="card-title card-title-flush"><h2>Activité récente</h2></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>Date</th><th>Utilisateur</th><th>Action</th><th>Élément</th><th>Adresse IP</th></tr></thead>
          <tbody>{data.activity.map((a) => <tr key={a.id}><td>{fmtDate(a.created_at, true)}</td><td>{a.user?.name}</td><td title={a.action}>{activityLabel(a.action)}</td><td>{a.entity_id ? `n° ${a.entity_id}` : EMPTY}</td><td>{a.ip_address}</td></tr>)}</tbody></table></div></div></>}</Async>
    </>
  )
}
