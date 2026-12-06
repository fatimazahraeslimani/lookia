import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api, { errorMessage, fieldErrors } from '../../api/client'
import Icon from '../../components/ui/Icon'
import BrandLogo from '../../components/ui/BrandLogo'
import { Confirm, Field, Spinner, fmtDate } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { NAMES, PLATFORMS } from './social'
import { clock } from './upload'
import { useHub } from './hub'

const INFO = {
  instagram: { text: 'Photos, carrousels, stories et Reels sur votre compte Instagram professionnel (Business ou Créateur).',
    connect: [['instagram', 'Connecter Instagram'], ['facebook', 'Via ma Page Facebook']],
    help: 'Votre compte Instagram est lié à une Page Facebook ? « Via ma Page Facebook » connecte les deux en une fois.' },
  facebook: { text: 'Publications, stories, vidéos et Reels sur les Pages Facebook que vous gérez.',
    connect: [['facebook', 'Connecter Facebook']], help: 'Choisissez les Pages à autoriser : les comptes Instagram liés sont ajoutés automatiquement.' },
  tiktok: { text: 'Vidéos et photos publiées directement, ou envoyées dans votre boîte de réception TikTok pour les finaliser dans l\'app.',
    connect: [['tiktok', 'Connecter TikTok']], help: '' },
}
const STATUS = { connected: ['success', 'Connecté'], expired: ['warning', 'À reconnecter'], disconnected: ['danger', 'Déconnecté'] }

function CreatorInfo({ account }) {
  const [info, setInfo] = useState(null)
  useEffect(() => {
    let alive = true
    api.get(`/social/accounts/${account.id}/tiktok-creator`).then((r) => alive && setInfo(r.data)).catch(() => alive && setInfo(false))
    return () => { alive = false }
  }, [account.id])
  if (info === null) return null
  if (info === false) return <small className="muted">Informations TikTok indisponibles pour le moment.</small>
  return (
    <small className="muted" style={{ display: 'block', marginTop: 6 }}>
      {info.creator_username && <>@{info.creator_username} · </>}
      {info.direct_post ? 'Publication directe ou envoi dans l\'app' : 'Envoi dans l\'app TikTok uniquement'}
      {info.max_video_post_duration_sec ? ` · vidéos jusqu'à ${clock(info.max_video_post_duration_sec)}` : ''}
    </small>)
}

/** Comptes connectés : connexions officielles Meta et TikTok, confirmation au retour, vérification, reconnexion. */
export default function SocialAccounts() {
  const notify = useToast()
  const { accounts: data, reloadAccounts, refresh } = useHub()
  const [params, setParams] = useSearchParams()
  const [manual, setManual] = useState({ platform: 'facebook', external_id: '', access_token: '' })
  const [errors, setErrors] = useState({})
  const [del, setDel] = useState(null)
  const [busy, setBusy] = useState(null)
  const [oauthError, setOauthError] = useState(() => (params.get('error') ? `${NAMES[params.get('provider')] || 'Connexion'} : ${params.get('error')}` : null))
  const handled = useRef(null)

  // Retour de Facebook / Instagram / TikTok : confirmation par le commerçant connecté (rien n'est enregistré avant)
  useEffect(() => {
    const nonce = params.get('oauth')
    const err = params.get('error')
    if (!nonce && !err) return
    const key = nonce || err
    if (handled.current === key) return
    handled.current = key
    const clean = () => setParams({}, { replace: true })
    if (err) { clean(); return } // message déjà affiché (lu à l'ouverture de la page)
    api.post('/social/oauth/complete', { nonce })
      .then(({ data: r }) => { notify(`${r.name} connecté : ${r.accounts.map((a) => a.account_name).join(', ')}.`); setOauthError(null); refresh?.() })
      .catch((e) => setOauthError(errorMessage(e)))
      .finally(clean)
  }, [params, notify, setParams, refresh])

  const connect = async (provider) => {
    setBusy(provider)
    try { window.location.assign((await api.get(`/social/oauth/${provider}/redirect`)).data.url) } catch (e) { notify(errorMessage(e), 'error'); setBusy(null) }
  }
  const check = async (a) => {
    setBusy(`check-${a.id}`)
    try {
      const { data: r } = await api.post(`/social/accounts/${a.id}/check`)
      const ok = r.status === 'connected' && !r.last_error
      notify(ok ? `${a.account_name} : tout fonctionne.` : (r.last_error || 'Reconnexion nécessaire.'), ok ? 'success' : 'error')
      reloadAccounts()
    } catch (e) { notify(errorMessage(e), 'error') } finally { setBusy(null) }
  }
  const saveManual = async (e) => {
    e.preventDefault(); setErrors({}); setBusy('manual')
    try { await api.post('/social/accounts', manual); notify('Accès vérifié, compte connecté.'); setManual({ platform: 'facebook', external_id: '', access_token: '' }); refresh?.() } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(null) }
  }

  if (!data) return <Spinner />
  return (
    <section className="hub-page">
      {oauthError && <div className="alert alert-danger" role="alert" style={{ marginBottom: 16 }}><Icon name="alert" /><div>{oauthError}</div>
        <button type="button" className="icon-btn" onClick={() => setOauthError(null)} aria-label="Fermer"><Icon name="x" /></button></div>}
      {!data.public_media.reachable && <div className="alert alert-info" style={{ marginBottom: 16 }}><Icon name="info" /><div>
        <strong>Publication automatique limitée sur Instagram et pour les photos TikTok.</strong> Ces réseaux téléchargent vos médias depuis une adresse internet publique, que votre LOOKIA n'a pas encore.
        En attendant, LOOKIA prépare tout (média, texte) et vous indique quoi publier vous-même ; Facebook et les vidéos TikTok partent normalement.</div></div>}

      <div className="acc-grid">
        {PLATFORMS.map((k) => {
          const p = INFO[k]
          const accs = data.accounts.filter((a) => a.platform === k)
          const available = p.connect.filter(([provider]) => data.oauth[provider])
          return (
            <article key={k} className="card acc-card">
              <header className="acc-head">
                <BrandLogo name={k} size={40} title={NAMES[k]} />
                <div><h2>{NAMES[k]}</h2><p className="muted small">{p.text}</p></div>
              </header>

              {accs.length ? accs.map((a) => {
                const [c, l] = STATUS[a.status] || ['primary', a.status]
                return (
                  <div key={a.id} className="acc-row">
                    <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                      {a.avatar_url ? <img className="avatar" src={a.avatar_url} alt="" style={{ width: 36, height: 36 }} /> : <span className="avatar" style={{ width: 36, height: 36 }}>{(a.account_name || '?').slice(0, 1).toUpperCase()}</span>}
                      <span style={{ flex: 1, minWidth: 0 }}><strong className="truncate">{a.account_name}</strong>
                        <small className="muted" style={{ display: 'block' }}>{a.meta?.page_name ? `Lié à la Page ${a.meta.page_name}` : a.auth_label}</small></span>
                      <span className={`badge badge-dot badge-${c}`}>{l}</span>
                    </div>
                    {a.platform === 'tiktok' && a.status === 'connected' && <CreatorInfo account={a} />}
                    {a.last_checked_at && <small className="muted" style={{ display: 'block', marginTop: 6 }}>Vérifié le {fmtDate(a.last_checked_at, true)}</small>}
                    {a.last_error && <small className="field-error" style={{ display: 'block', marginTop: 4 }}>{a.last_error}</small>}
                    <div className="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-sm btn-outline" disabled={busy === `check-${a.id}`} onClick={() => check(a)}><Icon name="refresh" />{busy === `check-${a.id}` ? 'Vérification…' : 'Vérifier'}</button>
                      {(a.status !== 'connected' || a.last_error) && a.auth_type !== 'manual' && data.oauth[a.auth_type.replace('_login', '')] && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => connect(a.auth_type.replace('_login', ''))}><Icon name="link" />Reconnecter</button>)}
                      <button type="button" className="btn btn-sm btn-ghost-danger" onClick={() => setDel(a)}><Icon name="logout" />Déconnecter</button>
                    </div>
                  </div>)
              }) : <p className="acc-none muted small">Aucun compte {NAMES[k]} connecté.</p>}

              <div className="acc-connect">
                {available.length ? available.map(([provider, label]) => (
                  <button key={provider} type="button" className={`btn ${accs.length ? 'btn-outline' : 'btn-primary'}`} disabled={busy === provider} onClick={() => connect(provider)}>
                    <Icon name="link" />{accs.length ? `${label} (ajouter un compte)` : label}</button>))
                  : <p className="muted small">Cette connexion n'est pas encore activée sur votre LOOKIA. Contactez votre administrateur.</p>}
                {available.length > 0 && p.help && <small className="muted">{p.help}</small>}
              </div>
            </article>)
        })}
      </div>

      <div className="card acc-security">
        <h3><Icon name="shield" />Sécurité de vos comptes</h3>
        <p className="muted small">LOOKIA n'a jamais votre mot de passe : vous autorisez la publication depuis Facebook, Instagram ou TikTok. Les accès sont chiffrés,
          renouvelés automatiquement, et « Déconnecter » les supprime de LOOKIA. Vous pouvez aussi retirer l'accès depuis les réglages de chaque réseau (Intégrations professionnelles sur Meta, Applications sur TikTok).</p>
        <details className="acc-advanced">
          <summary>Options avancées : connexion avec un jeton Meta</summary>
          <form onSubmit={saveManual} className="acc-manual">
            <p className="muted small">Réservé aux cas où la connexion ci-dessus est impossible : collez un jeton d'accès de Page fourni par votre administrateur ou votre agence. Il est vérifié auprès de Meta avant d'être enregistré.</p>
            <Field label="Réseau"><div className="chips">{['facebook', 'instagram'].map((k) => <button type="button" key={k} aria-pressed={manual.platform === k} className={`chip ${manual.platform === k ? 'is-active' : ''}`} onClick={() => setManual({ ...manual, platform: k })}><BrandLogo name={k} size={14} />&nbsp;{NAMES[k]}</button>)}</div></Field>
            <Field label={manual.platform === 'facebook' ? 'Identifiant de la Page' : 'Identifiant du compte Instagram professionnel'} error={errors.external_id}><input className="input" required inputMode="numeric" value={manual.external_id} onChange={(e) => setManual({ ...manual, external_id: e.target.value.trim() })} /></Field>
            <Field label="Jeton d'accès" error={errors.access_token}><input className="input" type="password" required autoComplete="off" value={manual.access_token} onChange={(e) => setManual({ ...manual, access_token: e.target.value.trim() })} /></Field>
            <button className="btn btn-outline" disabled={busy === 'manual'}>{busy === 'manual' ? 'Vérification…' : 'Vérifier et connecter'}</button>
          </form>
        </details>
      </div>

      {del && <Confirm label="Déconnecter" message={`Déconnecter ${del.account_name} (${NAMES[del.platform]}) ? Les publications programmées sur ce compte devront être publiées vous-même.`}
        onClose={() => setDel(null)} onConfirm={async () => { await api.delete(`/social/accounts/${del.id}`); notify('Compte déconnecté.'); refresh?.() }} />}
    </section>
  )
}
