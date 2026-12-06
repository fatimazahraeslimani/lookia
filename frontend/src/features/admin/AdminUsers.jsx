import { useState } from 'react'
import api, { errorMessage } from '../../api/client'
import { EMPTY, PageHead, Pagination, Spinner, fmtDate, useFetch } from '../../components/ui'
import { useToast } from '../../context/ToastContext'

export default function AdminUsers() {
  const notify = useToast()
  const [filters, setFilters] = useState({ q: '', role: '', page: 1 })
  const { data, reload } = useFetch('/admin/users', filters)
  const update = async (u, body) => { try { await api.patch(`/admin/users/${u.id}`, body); notify('Utilisateur mis à jour.'); reload() } catch (e) { notify(errorMessage(e), 'error') } }
  return (
    <>
      <PageHead title="Utilisateurs" subtitle="Comptes, rôles et accès." />
      <div className="toolbar">
        <input className="input grow" placeholder="Nom, e-mail, boutique…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value, page: 1 })} />
        <select className="select" value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value, page: 1 })}><option value="">Tous les rôles</option><option value="admin">Administrateur</option><option value="merchant">Commerçant</option><option value="stock_manager">Gestionnaire de stock</option></select>
      </div>
      {!data ? <Spinner /> : <>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Utilisateur</th><th>Boutique</th><th>Rôle</th><th>Inscription</th><th>Dernière connexion</th><th>Statut</th></tr></thead>
          <tbody>{data.data.map((u) => (
            <tr key={u.id}><td><strong>{u.name}</strong><br /><small className="muted">{u.email}</small></td><td>{u.shop || u.owner?.shop_name || EMPTY}</td>
              <td><select className="select" style={{ height: 34 }} value={u.role} onChange={(e) => update(u, { role: e.target.value })}><option value="admin">Administrateur</option><option value="merchant">Commerçant</option><option value="stock_manager">Gestionnaire de stock</option></select></td>
              <td>{fmtDate(u.created_at)}</td><td>{fmtDate(u.last_login_at, true)}</td>
              <td><button className={`btn btn-sm ${u.is_active ? 'btn-secondary' : 'btn-danger'}`} onClick={() => update(u, { is_active: !u.is_active })}>{u.is_active ? 'Actif' : 'Désactivé'}</button></td></tr>))}</tbody>
        </table></div>
        <Pagination meta={data} onPage={(page) => setFilters({ ...filters, page })} />
      </>}
    </>
  )
}
