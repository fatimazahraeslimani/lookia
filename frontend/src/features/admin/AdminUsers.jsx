import { useState } from 'react'
import api, { errorMessage } from '../../api/client'
import { Async, Confirm, EMPTY, FilterBar, PageHead, Pagination, SearchInput, fmtDate, useFetch } from '../../components/ui'
import { useToast } from '../../context/ToastContext'

const ROLES = { admin: 'Administrateur', merchant: 'Commerçant', stock_manager: 'Gestionnaire de stock' }
const roleOptions = Object.entries(ROLES).map(([v, l]) => <option key={v} value={v}>{l}</option>)

export default function AdminUsers() {
  const notify = useToast()
  const [filters, setFilters] = useState({ q: '', role: '', page: 1 })
  const [ask, setAsk] = useState(null) // { u, body, title, message, label }
  const list = useFetch('/admin/users', filters)
  const { reload } = list
  const toggle = (u) => setAsk({ u, body: { is_active: !u.is_active }, danger: u.is_active, label: u.is_active ? 'Désactiver' : 'Réactiver',
    title: u.is_active ? `Désactiver ${u.name} ?` : `Réactiver ${u.name} ?`, message: u.is_active ? 'Cette personne sera déconnectée et ne pourra plus se connecter.' : 'Cette personne pourra de nouveau se connecter.' })
  const changeRole = (u, role) => setAsk({ u, body: { role }, danger: false, label: 'Changer le rôle', title: `Changer le rôle de ${u.name} ?`, message: `Nouveau rôle : ${ROLES[role]}. Ses droits d'accès changent immédiatement.` })
  const update = async (u, body) => { try { await api.patch(`/admin/users/${u.id}`, body); notify('Utilisateur mis à jour.'); reload() } catch (e) { notify(errorMessage(e), 'error') } }
  return (
    <>
      <PageHead title="Utilisateurs" subtitle="Comptes, rôles et accès." />
      <FilterBar>
        <SearchInput value={filters.q} onChange={(q) => setFilters({ ...filters, q, page: 1 })} placeholder="Nom, e-mail, boutique…" label="Rechercher un utilisateur" />
        <select className="select" aria-label="Rôle" value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value, page: 1 })}><option value="">Tous les rôles</option>{roleOptions}</select>
      </FilterBar>
      <Async state={list}>{(data) => <section className="card card-flush">
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Utilisateur</th><th>Boutique</th><th>Rôle</th><th>Inscription</th><th>Dernière connexion</th><th>Statut</th></tr></thead>
          <tbody>{data.data.map((u) => (
            <tr key={u.id}><td><span className="cell-product"><span><strong>{u.name}</strong><small>{u.email}</small></span></span></td><td>{u.shop || u.owner?.shop_name || EMPTY}</td>
              <td><select className="select" aria-label={`Rôle de ${u.name}`} value={u.role} onChange={(e) => changeRole(u, e.target.value)}>{roleOptions}</select></td>
              <td>{fmtDate(u.created_at)}</td><td>{fmtDate(u.last_login_at, true)}</td>
              <td><span className="badge-row"><span className={`badge badge-dot badge-${u.is_active ? 'success' : 'danger'}`}>{u.is_active ? 'Actif' : 'Désactivé'}</span><button type="button" className="btn btn-sm btn-ghost" onClick={() => toggle(u)}>{u.is_active ? 'Désactiver' : 'Réactiver'}</button></span></td></tr>))}</tbody>
        </table></div>
        <Pagination meta={data} onPage={(page) => setFilters({ ...filters, page })} />
      </section>}</Async>
      {ask && <Confirm title={ask.title} label={ask.label} danger={ask.danger} message={ask.message} onClose={() => setAsk(null)} onConfirm={() => update(ask.u, ask.body)} />}
    </>
  )
}
