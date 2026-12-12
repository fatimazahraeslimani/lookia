import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { errorMessage } from '../../api/client'
import { Field, PasswordInput } from '../../components/ui'
import AuthShell from './AuthShell'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const [f, setF] = useState({ email: params.get('email') || '', password: '', password_confirmation: '' })
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      const { data } = await api.post('/auth/reset-password', { ...f, token: params.get('token') })
      setMsg({ type: 'success', text: data.message })
    } catch (err) { setMsg({ type: 'danger', text: errorMessage(err) }) } finally { setBusy(false) }
  }
  return (
    <AuthShell photo="reset" title="Nouveau mot de passe" subtitle="Choisissez un mot de passe d'au moins 8 caractères, avec lettres et chiffres.">
      <form onSubmit={submit}>
        {msg && <div className={`alert alert-${msg.type} page-alert`} role="status">{msg.text} {msg.type === 'success' && <Link to="/connexion">Se connecter</Link>}</div>}
        <Field label="Adresse e-mail"><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Nouveau mot de passe"><PasswordInput required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <Field label="Confirmation"><PasswordInput required value={f.password_confirmation} onChange={(e) => setF({ ...f, password_confirmation: e.target.value })} /></Field>
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer le mot de passe'}</button>
      </form>
    </AuthShell>
  )
}
