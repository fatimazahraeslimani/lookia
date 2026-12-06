import { useState } from 'react'
import api, { errorMessage } from '../../api/client'
import Icon from '../../components/ui/Icon'
import { Confirm, Field, Modal, PageHead, Spinner, fmtDate, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function Settings() {
  const { user, setUser } = useAuth()
  const notify = useToast()
  const team = useFetch('/team')
  const [shop, setShop] = useState({ shop_name: user.shop_name || '', currency: user.currency || 'DH', timezone: user.timezone || 'Africa/Casablanca', showcase_opt_in: !!user.showcase_opt_in })
  const [member, setMember] = useState(null)
  const [del, setDel] = useState(null)

  const saveShop = async (e) => {
    e.preventDefault()
    try { const { data } = await api.post('/profile', { name: user.name, email: user.email, phone: user.phone, ...shop }); setUser(data); notify('Paramètres enregistrés.') } catch (err) { notify(errorMessage(err), 'error') }
  }
  const saveMember = async (e) => {
    e.preventDefault()
    try { member.id ? await api.put(`/team/${member.id}`, member) : await api.post('/team', member); notify('Membre enregistré.'); setMember(null); team.reload() } catch (err) { notify(errorMessage(err), 'error') }
  }

  return (
    <>
      <PageHead title="Paramètres" subtitle="Boutique et équipe." />
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={saveShop}>
          <h2 style={{ marginBottom: 16 }}>Boutique</h2>
          <Field label="Nom de la boutique"><input className="input" value={shop.shop_name} onChange={(e) => setShop({ ...shop, shop_name: e.target.value })} /></Field>
          <div className="form-grid">
            <Field label="Devise"><select className="select" value={shop.currency} onChange={(e) => setShop({ ...shop, currency: e.target.value })}>{['DH', 'MAD', 'EUR', 'USD'].map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Fuseau horaire"><select className="select" value={shop.timezone} onChange={(e) => setShop({ ...shop, timezone: e.target.value })}>{['Africa/Casablanca', 'Europe/Paris', 'UTC', 'America/New_York'].map((c) => <option key={c}>{c}</option>)}</select></Field>
          </div>
          <label className="checkbox" style={{ marginBottom: 16 }}><input type="checkbox" checked={shop.showcase_opt_in} onChange={(e) => setShop({ ...shop, showcase_opt_in: e.target.checked })} />
            <span><strong>Vitrine LOOKIA</strong> : afficher mes produits actifs (nom, photo, prix, nom de la boutique) sur la page d'accueil publique.</span></label>
          <button className="btn btn-primary">Enregistrer</button>
        </form>
        <div className="card">
          <div className="card-title"><h2>Gestionnaires de stock</h2><button className="btn btn-sm btn-primary" onClick={() => setMember({ name: '', email: '', phone: '', password: '' })}><Icon name="plus" />Ajouter</button></div>
          <p className="muted" style={{ fontSize: '.85rem', marginBottom: 10 }}>Accès : produits, catégories, fournisseurs (lecture), mouvements de stock, alertes.</p>
          {!team.data ? <Spinner /> : <div className="list">{team.data.map((m) => (
            <div key={m.id} className="list-item"><span><strong>{m.name}</strong> {!m.is_active && <span className="badge badge-danger">Désactivé</span>}<br /><small className="muted">{m.email} · dernière connexion {fmtDate(m.last_login_at)}</small></span>
              <span className="row" style={{ gap: 6 }}><button className="btn btn-sm btn-outline" onClick={() => setMember({ ...m, password: '' })}><Icon name="edit" /></button><button className="btn btn-sm btn-outline" onClick={() => setDel(m)}><Icon name="trash" /></button></span></div>))}
            {!team.data.length && <p className="muted">Aucun membre.</p>}</div>}
        </div>
      </div>
      {member && <Modal title={member.id ? 'Modifier le membre' : 'Nouveau gestionnaire de stock'} onClose={() => setMember(null)} footer={<><button className="btn btn-outline" onClick={() => setMember(null)}>Annuler</button><button className="btn btn-primary" form="mem">Enregistrer</button></>}>
        <form id="mem" onSubmit={saveMember}>
          <Field label="Nom *"><input className="input" required value={member.name} onChange={(e) => setMember({ ...member, name: e.target.value })} /></Field>
          <Field label="E-mail *"><input className="input" type="email" required value={member.email} onChange={(e) => setMember({ ...member, email: e.target.value })} /></Field>
          <Field label="Téléphone"><input className="input" value={member.phone || ''} onChange={(e) => setMember({ ...member, phone: e.target.value })} /></Field>
          <Field label={member.id ? 'Nouveau mot de passe (optionnel)' : 'Mot de passe *'} hint="8 caractères min., lettres et chiffres."><input className="input" type="password" required={!member.id} value={member.password} onChange={(e) => setMember({ ...member, password: e.target.value })} /></Field>
          {member.id && <label className="checkbox"><input type="checkbox" checked={member.is_active} onChange={(e) => setMember({ ...member, is_active: e.target.checked })} />Compte actif</label>}
        </form>
      </Modal>}
      {del && <Confirm message={`Supprimer le compte de ${del.name} ?`} onClose={() => setDel(null)} onConfirm={async () => { await api.delete(`/team/${del.id}`); team.reload() }} />}
    </>
  )
}
