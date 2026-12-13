import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { errorMessage } from '../../api/client'
import { Field, PasswordInput } from '../../components/ui'
import AuthShell from './AuthShell'

export default function Login() {
  const { login } = useAuth()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('')
    try { await login(form.email, form.password) } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }
  return (
    <AuthShell title="Bon retour" subtitle="Connectez-vous pour ouvrir votre boutique.">
      <form onSubmit={submit}>
        {error && <div className="alert alert-danger page-alert" role="alert">{error}</div>}
        <Field label="Adresse e-mail"><input className="input" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Mot de passe"><PasswordInput required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <div className="auth-forgot"><Link to="/mot-de-passe-oublie">Mot de passe oublié ?</Link></div>
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <p className="muted auth-alt">Pas encore de compte ? <Link to="/inscription">Créer ma boutique</Link></p>
      </form>
    </AuthShell>
  )
}
