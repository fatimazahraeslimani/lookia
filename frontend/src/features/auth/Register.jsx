import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { errorMessage, fieldErrors } from '../../api/client'
import { Field, PasswordInput } from '../../components/ui'
import AuthShell from './AuthShell'

export default function Register() {
  const { register } = useAuth()
  const [f, setF] = useState({ name: '', shop_name: '', email: '', phone: '', password: '', password_confirmation: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({}); setError('')
    try { await register(f) } catch (err) { setErrors(fieldErrors(err)); setError(errorMessage(err)) } finally { setBusy(false) }
  }
  return (
    <AuthShell photo="register" title="Créer ma boutique" subtitle="Six informations, et votre espace est prêt.">
      <form onSubmit={submit}>
        {error && !Object.keys(errors).length && <div className="alert alert-danger page-alert" role="alert">{error}</div>}
        <Field label="Nom complet" error={errors.name}><input className="input" required autoComplete="name" value={f.name} onChange={set('name')} /></Field>
        <Field label="Nom de la boutique" error={errors.shop_name}><input className="input" required autoComplete="organization" value={f.shop_name} onChange={set('shop_name')} /></Field>
        <Field label="Adresse e-mail" error={errors.email}><input className="input" type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Téléphone (optionnel)" error={errors.phone}><input className="input" type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Mot de passe" error={errors.password} hint="8 caractères minimum, lettres et chiffres."><PasswordInput required autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
        <Field label="Confirmer le mot de passe"><PasswordInput required autoComplete="new-password" value={f.password_confirmation} onChange={set('password_confirmation')} /></Field>
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Création…' : 'Créer ma boutique'}</button>
        <p className="muted auth-alt">Déjà inscrit ? <Link to="/connexion">Se connecter</Link></p>
      </form>
    </AuthShell>
  )
}
