import { useState } from 'react'
import api, { errorMessage, fieldErrors } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import Icon from './Icon'
import { Confirm, Empty, Field, Modal, PageHead, Spinner, useFetch } from './index.jsx'

/**
 * Page CRUD générique (liste + recherche + modale de saisie).
 * fields : [{ name, label, type?: 'text'|'email'|'textarea', required?, full? }]
 * columns : [{ label, render(row), className? }]
 */
export default function CrudPage({ title, subtitle, endpoint, fields, columns, icon = 'box', editRoles = ['merchant'], onRowClick, extra }) {
  const { can } = useAuth()
  const notify = useToast()
  const [q, setQ] = useState('')
  const { data, loading, reload } = useFetch(endpoint, { q })
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const canEdit = can(...editRoles)

  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({})
    try {
      if (editing.id) await api.put(`${endpoint}/${editing.id}`, editing)
      else await api.post(endpoint, editing)
      notify('Enregistré avec succès.'); setEditing(null); reload()
    } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }
  const rows = data || []

  return (
    <>
      <PageHead title={title} subtitle={subtitle}>
        {canEdit && <button className="btn btn-primary" onClick={() => { setErrors({}); setEditing({}) }}><Icon name="plus" />Ajouter</button>}
      </PageHead>
      <div className="toolbar"><input className="input grow" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {loading ? <Spinner /> : rows.length === 0 ? (
        <div className="card"><Empty icon={icon} title="Aucun élément">{canEdit ? 'Cliquez sur « Ajouter » pour commencer.' : ''}</Empty></div>
      ) : (
        <div className="table-wrap"><table className="table">
          <thead><tr>{columns.map((c) => <th key={c.label} className={c.className}>{c.label}</th>)}{canEdit && <th />}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className={onRowClick ? 'clickable' : ''} onClick={() => onRowClick?.(r)}>
              {columns.map((c) => <td key={c.label} className={c.className}>{c.render(r)}</td>)}
              {canEdit && <td className="actions" onClick={(e) => e.stopPropagation()}>
                <button className="btn btn-sm btn-outline" onClick={() => { setErrors({}); setEditing({ ...r }) }} aria-label="Modifier"><Icon name="edit" /></button>{' '}
                <button className="btn btn-sm btn-outline" onClick={() => setDeleting(r)} aria-label="Supprimer"><Icon name="trash" /></button>
              </td>}
            </tr>))}</tbody>
        </table></div>
      )}
      {extra}
      {editing && (
        <Modal title={editing.id ? 'Modifier' : 'Ajouter'} onClose={() => setEditing(null)}
          footer={<><button className="btn btn-outline" onClick={() => setEditing(null)}>Annuler</button><button className="btn btn-primary" form="crud-form" disabled={busy}>Enregistrer</button></>}>
          <form id="crud-form" onSubmit={save} className="form-grid">
            {fields.map((f) => (
              <Field key={f.name} label={f.label + (f.required ? ' *' : '')} error={errors[f.name]} className={f.full || f.type === 'textarea' ? 'full' : ''}>
                {f.type === 'textarea'
                  ? <textarea className="textarea" value={editing[f.name] || ''} onChange={(e) => setEditing({ ...editing, [f.name]: e.target.value })} />
                  : <input className="input" type={f.type || 'text'} required={f.required} value={editing[f.name] || ''} onChange={(e) => setEditing({ ...editing, [f.name]: e.target.value })} />}
              </Field>))}
          </form>
        </Modal>
      )}
      {deleting && <Confirm message={`Supprimer « ${deleting.name} » ?`} onClose={() => setDeleting(null)}
        onConfirm={async () => { try { await api.delete(`${endpoint}/${deleting.id}`); notify('Supprimé.'); reload() } catch (e) { notify(errorMessage(e), 'error') } }} />}
    </>
  )
}
