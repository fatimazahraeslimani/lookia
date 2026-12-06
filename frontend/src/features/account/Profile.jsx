import { useState } from 'react'
import api, { errorMessage, fieldErrors, toFormData } from '../../api/client'
import { Field, PageHead } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function Profile() {
  const { user, setUser, logout } = useAuth()
  const notify = useToast()
  const [f, setF] = useState({ name: user.name, email: user.email, phone: user.phone || '', avatar: null })
  const [pw, setPw] = useState({ current_password: '', password: '', password_confirmation: '' })
  const [errors, setErrors] = useState({})

  const save = async (e) => {
    e.preventDefault(); setErrors({})
    try { const { data } = await api.post('/profile', toFormData(f)); setUser(data); notify('Profil mis à jour.') } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') }
  }
  const savePw = async (e) => {
    e.preventDefault(); setErrors({})
    try { await api.put('/profile/password', pw); notify('Mot de passe modifié.'); setPw({ current_password: '', password: '', password_confirmation: '' }) } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') }
  }
  return (
    <>
      <PageHead title="Profil utilisateur" subtitle={`${user.role_label}${user.shop ? ` · ${user.shop}` : ''}`}><button className="btn btn-outline" onClick={logout}>Se déconnecter</button></PageHead>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={save}>
          <h2 style={{ marginBottom: 16 }}>Informations</h2>
          <div className="row" style={{ marginBottom: 16 }}>
            {user.avatar_url ? <img className="avatar" src={user.avatar_url} alt="" style={{ width: 64, height: 64, objectFit: 'cover' }} /> : <span className="avatar" style={{ width: 64, height: 64, fontSize: '1.5rem' }}>{user.name[0]}</span>}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setF({ ...f, avatar: e.target.files[0] })} />
          </div>
          <Field label="Nom" error={errors.name}><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="E-mail" error={errors.email}><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Téléphone" error={errors.phone}><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <button className="btn btn-primary">Enregistrer</button>
        </form>
        <form className="card" onSubmit={savePw}>
          <h2 style={{ marginBottom: 16 }}>Mot de passe</h2>
          <Field label="Mot de passe actuel" error={errors.current_password}><input className="input" type="password" required value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
          <Field label="Nouveau mot de passe" error={errors.password} hint="8 caractères min., lettres et chiffres."><input className="input" type="password" required value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} /></Field>
          <Field label="Confirmation"><input className="input" type="password" required value={pw.password_confirmation} onChange={(e) => setPw({ ...pw, password_confirmation: e.target.value })} /></Field>
          <button className="btn btn-primary">Modifier le mot de passe</button>
        </form>
      </div>
    </>
  )
}
