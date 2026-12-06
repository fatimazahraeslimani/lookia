import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { errorMessage } from '../../api/client'
import { Field } from '../../components/ui'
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
    <AuthShell title="Connexion" subtitle="Accédez à votre espace LOOKIA.">
      <form onSubmit={submit}>
        {error && <div className="alert alert-danger" style={{ marginBottom: 16 }}>{error}</div>}
        <Field label="Adresse e-mail"><input className="input" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Mot de passe"><input className="input" type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <div style={{ textAlign: 'right', marginTop: -8, marginBottom: 16 }}><Link to="/mot-de-passe-oublie" style={{ fontSize: '.85rem' }}>Mot de passe oublié ?</Link></div>
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <p className="muted" style={{ textAlign: 'center', marginTop: 16, fontSize: '.9rem' }}>Pas encore de compte ? <Link to="/inscription">Créer un compte</Link></p>
      </form>
    </AuthShell>
  )
}
