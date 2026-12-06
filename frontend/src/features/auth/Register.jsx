import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { errorMessage, fieldErrors } from '../../api/client'
import { Field } from '../../components/ui'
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
    <AuthShell photo="register" title="Créer un compte commerçant" subtitle="Quelques secondes pour démarrer.">
      <form onSubmit={submit}>
        {error && !Object.keys(errors).length && <div className="alert alert-danger" style={{ marginBottom: 16 }}>{error}</div>}
        <Field label="Nom complet" error={errors.name}><input className="input" required value={f.name} onChange={set('name')} /></Field>
        <Field label="Nom de la boutique" error={errors.shop_name}><input className="input" required value={f.shop_name} onChange={set('shop_name')} /></Field>
        <Field label="Adresse e-mail" error={errors.email}><input className="input" type="email" required value={f.email} onChange={set('email')} /></Field>
        <Field label="Téléphone (optionnel)" error={errors.phone}><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Mot de passe" error={errors.password} hint="8 caractères minimum, lettres et chiffres."><input className="input" type="password" required autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
        <Field label="Confirmer le mot de passe"><input className="input" type="password" required autoComplete="new-password" value={f.password_confirmation} onChange={set('password_confirmation')} /></Field>
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Création…' : 'Créer mon compte'}</button>
        <p className="muted" style={{ textAlign: 'center', marginTop: 16, fontSize: '.9rem' }}>Déjà inscrit ? <Link to="/connexion">Se connecter</Link></p>
      </form>
    </AuthShell>
  )
}
