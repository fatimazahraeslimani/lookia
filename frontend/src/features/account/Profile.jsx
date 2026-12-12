import { useEffect, useMemo, useState } from 'react'
import api, { errorMessage, fieldErrors, toFormData } from '../../api/client'
import { Field, PageHead, PasswordInput } from '../../components/ui'
import Icon from '../../components/ui/Icon'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function Profile() {
  const { user, setUser, logout } = useAuth()
  const notify = useToast()
  const [f, setF] = useState({ name: user.name, email: user.email, phone: user.phone || '', avatar: null })
  const [pw, setPw] = useState({ current_password: '', password: '', password_confirmation: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(null)
  const preview = useMemo(() => (f.avatar ? URL.createObjectURL(f.avatar) : null), [f.avatar])
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])
  const face = preview || user.avatar_url

  const save = async (e) => {
    e.preventDefault(); setErrors({}); setBusy('info')
    try { const { data } = await api.post('/profile', toFormData(f)); setUser(data); notify('Profil mis à jour.') } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(null) }
  }
  const savePw = async (e) => {
    e.preventDefault(); setErrors({}); setBusy('pw')
    try { await api.put('/profile/password', pw); notify('Mot de passe modifié.'); setPw({ current_password: '', password: '', password_confirmation: '' }) } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(null) }
  }
  return (
    <>
      <PageHead title="Mon profil" subtitle={`${user.role_label}${user.shop ? ` · ${user.shop}` : ''}`}><button className="btn btn-outline" onClick={logout}>Se déconnecter</button></PageHead>
      <div className="grid grid-2 grid-top">
        <form className="card" onSubmit={save}>
          <div className="card-title"><h2>Mes informations</h2></div>
          <div className="row avatar-edit">
            {face ? <img className="avatar" src={face} alt="" /> : <span className="avatar">{user.name[0]}</span>}
            <label className="btn btn-sm btn-outline"><Icon name="camera" />Changer la photo
              <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files[0] && setF({ ...f, avatar: e.target.files[0] })} /></label>
            {preview && <span className="field-hint">Enregistrez pour valider la nouvelle photo.</span>}
          </div>
          <Field label="Nom" error={errors.name}><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="E-mail" error={errors.email}><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Téléphone" error={errors.phone}><input className="input" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <button className="btn btn-primary" disabled={busy === 'info'}>{busy === 'info' ? 'Enregistrement…' : 'Enregistrer'}</button>
        </form>
        <form className="card" onSubmit={savePw}>
          <div className="card-title"><h2>Mot de passe</h2></div>
          <Field label="Mot de passe actuel" error={errors.current_password}><PasswordInput required autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
          <Field label="Nouveau mot de passe" error={errors.password} hint="8 caractères min., lettres et chiffres."><PasswordInput required autoComplete="new-password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} /></Field>
          <Field label="Confirmation"><PasswordInput required autoComplete="new-password" value={pw.password_confirmation} onChange={(e) => setPw({ ...pw, password_confirmation: e.target.value })} /></Field>
          <button className="btn btn-outline" disabled={busy === 'pw'}>{busy === 'pw' ? 'Enregistrement…' : 'Changer le mot de passe'}</button>
        </form>
      </div>
    </>
  )
}
