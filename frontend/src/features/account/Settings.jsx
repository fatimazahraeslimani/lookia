import { useState } from 'react'
import api, { errorMessage, fieldErrors } from '../../api/client'
import Icon from '../../components/ui/Icon'
import { Confirm, Field, Modal, ModalCancel, PageHead, PasswordInput, Spinner, fmtDate, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function Settings() {
  const { user, setUser } = useAuth()
  const notify = useToast()
  const team = useFetch('/team')
  const [shop, setShop] = useState({ shop_name: user.shop_name || '', currency: user.currency || 'DH', timezone: user.timezone || 'Africa/Casablanca', showcase_opt_in: !!user.showcase_opt_in })
  const [member, setMember] = useState(null)
  const [del, setDel] = useState(null)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const openMember = (m) => { setErrors({}); setMember(m) }

  const saveShop = async (e) => {
    e.preventDefault(); setBusy(true)
    try { const { data } = await api.post('/profile', { name: user.name, email: user.email, phone: user.phone, ...shop }); setUser(data); notify('Paramètres enregistrés.') } catch (err) { notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }
  const saveMember = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({})
    try {
      if (member.id) await api.put(`/team/${member.id}`, member)
      else await api.post('/team', member)
      notify('Membre enregistré.'); setMember(null); team.reload()
    } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }

  return (
    <>
      <PageHead title="Paramètres" subtitle="Votre boutique et les personnes qui y travaillent." />
      <div className="grid grid-2 grid-top">
        <form className="card" onSubmit={saveShop}>
          <div className="card-title"><h2>Ma boutique</h2></div>
          <Field label="Nom de la boutique"><input className="input" value={shop.shop_name} onChange={(e) => setShop({ ...shop, shop_name: e.target.value })} /></Field>
          <div className="form-grid">
            <Field label="Devise"><select className="select" value={shop.currency} onChange={(e) => setShop({ ...shop, currency: e.target.value })}>{[['DH', 'Dirham (DH)'], ['MAD', 'Dirham (MAD)'], ['EUR', 'Euro (EUR)'], ['USD', 'Dollar américain (USD)']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Fuseau horaire"><select className="select" value={shop.timezone} onChange={(e) => setShop({ ...shop, timezone: e.target.value })}>{[['Africa/Casablanca', 'Maroc (Casablanca)'], ['Europe/Paris', 'France (Paris)'], ['America/New_York', 'États-Unis (New York)'], ['UTC', 'Temps universel (UTC)']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          </div>
          <label className="checkbox consent page-alert"><input type="checkbox" checked={shop.showcase_opt_in} onChange={(e) => setShop({ ...shop, showcase_opt_in: e.target.checked })} />
            <span><strong>Apparaître dans la vitrine LOOKIA</strong><br />Vos produits actifs (nom, photo, prix et nom de la boutique) s'affichent sur la page d'accueil publique.</span></label>
          <button className="btn btn-primary" disabled={busy}>Enregistrer</button>
        </form>
        <div className="card">
          <div className="card-title"><div><h2>Mon équipe</h2><p>Les gestionnaires de stock voient les produits, les mouvements, les fournisseurs et les alertes.</p></div><button type="button" className="btn btn-sm btn-outline" onClick={() => openMember({ name: '', email: '', phone: '', password: '' })}><Icon name="plus" />Ajouter</button></div>
          {!team.data ? <Spinner /> : <div className="list">{team.data.map((m) => (
            <div key={m.id} className="list-item"><span><strong>{m.name}</strong> {!m.is_active && <span className="badge badge-danger">Désactivé</span>}<br /><small className="muted">{m.email} · dernière connexion {fmtDate(m.last_login_at)}</small></span>
              <span className="badge-row"><button type="button" className="icon-btn" aria-label={`Modifier ${m.name}`} onClick={() => openMember({ ...m, password: '' })}><Icon name="edit" size={16} /></button><button type="button" className="icon-btn" aria-label={`Supprimer ${m.name}`} onClick={() => setDel(m)}><Icon name="trash" size={16} /></button></span></div>))}
            {!team.data.length && <p className="muted">Aucun membre pour l'instant. Ajoutez une personne pour lui confier le stock.</p>}</div>}
        </div>
      </div>
      {member && <Modal title={member.id ? 'Modifier le membre' : 'Nouveau gestionnaire de stock'} onClose={() => setMember(null)} footer={<><ModalCancel /><button className="btn btn-primary" form="mem" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></>}>
        <form id="mem" onSubmit={saveMember}>
          <Field label="Nom *" error={errors.name}><input className="input" required value={member.name} onChange={(e) => setMember({ ...member, name: e.target.value })} /></Field>
          <Field label="E-mail *" error={errors.email}><input className="input" type="email" required value={member.email} onChange={(e) => setMember({ ...member, email: e.target.value })} /></Field>
          <Field label="Téléphone" error={errors.phone}><input className="input" type="tel" inputMode="tel" value={member.phone || ''} onChange={(e) => setMember({ ...member, phone: e.target.value })} /></Field>
          <Field label={member.id ? 'Nouveau mot de passe (optionnel)' : 'Mot de passe *'} error={errors.password} hint="8 caractères minimum, lettres et chiffres."><PasswordInput autoComplete="new-password" required={!member.id} value={member.password} onChange={(e) => setMember({ ...member, password: e.target.value })} /></Field>
          {member.id && <label className="checkbox"><input type="checkbox" checked={member.is_active} onChange={(e) => setMember({ ...member, is_active: e.target.checked })} />Compte actif</label>}
        </form>
      </Modal>}
      {del && <Confirm title={`Supprimer le compte de ${del.name} ?`} label="Supprimer" message="Cette personne ne pourra plus se connecter. Ses mouvements de stock restent dans l'historique." onClose={() => setDel(null)} onConfirm={async () => { await api.delete(`/team/${del.id}`); team.reload() }} />}
    </>
  )
}
