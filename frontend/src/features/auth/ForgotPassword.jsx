import { useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errorMessage } from '../../api/client'
import { Field } from '../../components/ui'
import AuthShell from './AuthShell'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      const { data } = await api.post('/auth/forgot-password', { email })
      setMsg({ type: 'success', text: data.message + (data.mailer === 'log' ? ' (Environnement de développement : l\'e-mail est écrit dans storage/logs/laravel.log, aucun SMTP configuré.)' : '') })
    } catch (err) { setMsg({ type: 'danger', text: errorMessage(err) }) } finally { setBusy(false) }
  }
  return (
    <AuthShell photo="password" title="Mot de passe oublié" subtitle="Recevez un lien de réinitialisation par e-mail.">
      <form onSubmit={submit}>
        {msg && <div className={`alert alert-${msg.type}`} style={{ marginBottom: 16 }}>{msg.text}</div>}
        <Field label="Adresse e-mail"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>Envoyer le lien</button>
        <p style={{ textAlign: 'center', marginTop: 16 }}><Link to="/connexion">Retour à la connexion</Link></p>
      </form>
    </AuthShell>
  )
}
