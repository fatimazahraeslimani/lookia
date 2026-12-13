import { useState } from 'react'
import api, { errorMessage, fieldErrors } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import Icon from './Icon'
import { Async, Confirm, Empty, Field, FilterBar, Modal, ModalCancel, PageHead, SearchInput, useFetch } from './index.jsx'

/**
 * Page CRUD générique (liste + recherche + modale de saisie).
 * fields : [{ name, label, type?: 'text'|'email'|'textarea', required?, full? }]
 * columns : [{ label, render(row), className? }]
 * card(row) : [titre, détail, badge?], version téléphone de la ligne
 * empty : { title, text }, message quand la liste est encore vide
 */
export default function CrudPage({ title, subtitle, endpoint, fields, columns, card, empty = {}, addLabel = 'Ajouter', searchHint = 'Rechercher…', icon = 'box', editRoles = ['merchant'], onRowClick, extra }) {
  const { can } = useAuth()
  const notify = useToast()
  const [q, setQ] = useState('')
  const list = useFetch(endpoint, { q })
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
      notify('Enregistré avec succès.'); setEditing(null); list.reload()
    } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }

  const add = () => { setErrors({}); setEditing({}) }
  const actions = (r) => <>
    <button type="button" className="icon-btn" onClick={() => { setErrors({}); setEditing({ ...r }) }} aria-label={`Modifier ${r.name}`} title="Modifier"><Icon name="edit" size={16} /></button>
    <button type="button" className="icon-btn" onClick={() => setDeleting(r)} aria-label={`Supprimer ${r.name}`} title="Supprimer"><Icon name="trash" size={16} /></button>
  </>

  return (
    <>
      <PageHead title={title} subtitle={subtitle}>
        {canEdit && <button type="button" className="btn btn-primary" onClick={add}><Icon name="plus" />{addLabel}</button>}
      </PageHead>
      <FilterBar><SearchInput value={q} onChange={setQ} placeholder={searchHint} /></FilterBar>
      <Async state={list}>{(rows) => rows.length === 0 ? (
        <div className="card">{q
          ? <Empty icon="search" title={`Aucun résultat pour « ${q} »`} action={<button type="button" className="btn btn-outline" onClick={() => setQ('')}>Effacer la recherche</button>} />
          : <Empty icon={icon} title={empty.title} action={canEdit && <button type="button" className="btn btn-primary" onClick={add}><Icon name="plus" />{addLabel}</button>}>{empty.text}</Empty>}</div>
      ) : (
        <section className="card card-flush">
          <div className="table-wrap only-desktop"><table className="table no-stack">
            <thead><tr>{columns.map((c) => <th key={c.label} className={c.className}>{c.label}</th>)}{canEdit && <th><span className="sr-only">Actions</span></th>}</tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} className={onRowClick ? 'clickable' : ''} onClick={() => onRowClick?.(r)}>
                {columns.map((c, i) => <td key={c.label} className={c.className}>{i === 0 && onRowClick ? <button type="button" className="cell-btn" onClick={(e) => { e.stopPropagation(); onRowClick(r) }}>{c.render(r)}</button> : c.render(r)}</td>)}
                {canEdit && <td className="actions" onClick={(e) => e.stopPropagation()}>{actions(r)}</td>}
              </tr>))}</tbody>
          </table></div>
          <ul className="row-cards only-mobile">{rows.map((r) => {
            const [main, note, badge] = card(r)
            const body = <><span className="row-card-line"><strong>{main}</strong>{badge}</span>{note && <small>{note}</small>}</>
            return <li key={r.id} className="row-card-with-actions">{onRowClick ? <button type="button" className="row-card" onClick={() => onRowClick(r)}>{body}</button> : <div className="row-card">{body}</div>}
              {canEdit && <span className="row-card-actions">{actions(r)}</span>}</li>
          })}</ul>
        </section>
      )}</Async>
      {extra}
      {editing && (
        <Modal title={editing.id ? `Modifier « ${list.data?.find((r) => r.id === editing.id)?.name || ''} »` : addLabel} onClose={() => setEditing(null)}
          footer={<><ModalCancel /><button className="btn btn-primary" form="crud-form" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></>}>
          <form id="crud-form" onSubmit={save} className="form-grid">
            {fields.map((f, i) => (
              <Field key={f.name} label={f.label + (f.required ? ' *' : '')} error={errors[f.name]} className={f.full || f.type === 'textarea' ? 'full' : ''}>
                {f.type === 'textarea'
                  ? <textarea className="textarea" value={editing[f.name] || ''} onChange={(e) => setEditing({ ...editing, [f.name]: e.target.value })} />
                  : <input className="input" type={f.type || 'text'} autoFocus={i === 0 && !editing.id} required={f.required} value={editing[f.name] || ''} onChange={(e) => setEditing({ ...editing, [f.name]: e.target.value })} />}
              </Field>))}
          </form>
        </Modal>
      )}
      {deleting && <Confirm title={`Supprimer « ${deleting.name} » ?`} label="Supprimer" message="Cette action est définitive." onClose={() => setDeleting(null)}
        onConfirm={async () => { await api.delete(`${endpoint}/${deleting.id}`); notify('Supprimé.'); list.reload() }} />}
    </>
  )
}
