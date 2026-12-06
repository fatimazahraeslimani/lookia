import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { errorMessage } from '../../api/client'
import { Field } from '../../components/ui'
import AuthShell from './AuthShell'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const [f, setF] = useState({ email: params.get('email') || '', password: '', password_confirmation: '' })
  const [msg, setMsg] = useState(null)
  const submit = async (e) => {
    e.preventDefault()
    try {
      const { data } = await api.post('/auth/reset-password', { ...f, token: params.get('token') })
      setMsg({ type: 'success', text: data.message })
    } catch (err) { setMsg({ type: 'danger', text: errorMessage(err) }) }
  }
  return (
    <AuthShell photo="reset" title="Nouveau mot de passe">
      <form onSubmit={submit}>
        {msg && <div className={`alert alert-${msg.type}`} style={{ marginBottom: 16 }}>{msg.text} {msg.type === 'success' && <Link to="/connexion">Se connecter</Link>}</div>}
        <Field label="Adresse e-mail"><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Nouveau mot de passe"><input className="input" type="password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <Field label="Confirmation"><input className="input" type="password" required value={f.password_confirmation} onChange={(e) => setF({ ...f, password_confirmation: e.target.value })} /></Field>
        <button className="btn btn-primary" style={{ width: '100%' }}>Réinitialiser</button>
      </form>
    </AuthShell>
  )
}
