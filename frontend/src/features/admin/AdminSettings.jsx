import { useEffect, useState } from 'react'
import api, { errorMessage } from '../../api/client'
import Icon from '../../components/ui/Icon'
import { EMPTY, ErrorState, Field, PageHead, Skeleton, Spinner, useFetch } from '../../components/ui'
import { useToast } from '../../context/ToastContext'

const NAMES = { facebook: 'Facebook Login (Pages + Instagram lié)', instagram: 'Instagram Login', tiktok: 'TikTok Login Kit + Content Posting' }
const Ok = ({ ok, children }) => <span className={`badge ${ok ? 'badge-success' : 'badge-warning'}`}>{children ?? (ok ? 'Configuré' : 'À configurer')}</span>

/** État des intégrations (aucun secret affiché : uniquement les variables à renseigner dans backend/.env). */
function Integrations() {
  const { data, error, reload } = useFetch('/admin/integrations')
  if (!data) return error ? <ErrorState error={error} onRetry={reload} /> : <div className="card"><Spinner /></div>
  return (
    <div className="card">
      <div className="card-title"><h2>Intégrations</h2><button type="button" className="btn btn-sm btn-outline" onClick={reload}><Icon name="refresh" />Actualiser</button></div>
      <p className="muted" style={{ fontSize: '.85rem', marginBottom: 14 }}>Les clés se renseignent uniquement côté serveur (<code>backend/.env</code>), jamais dans le navigateur. Redémarrez <code>php artisan serve</code> et <code>queue:work</code> après modification.</p>
      <div className="list">
        <div className="list-item" style={{ alignItems: 'flex-start' }}>
          <span><strong>Essayage virtuel IA</strong> · {data.tryon.label}<br />
            {!data.tryon.configured && <small className="muted">Manquant : {data.tryon.missing.map((m) => <code key={m} style={{ marginRight: 6 }}>{m}</code>)}</small>}</span>
          <Ok ok={data.tryon.configured} />
        </div>
        {data.studio && [['IA texte (Studio)', data.studio.text, `${data.studio.text.model}${data.studio.text.vision ? ' · lit les images' : ' · texte seul'}`], ['IA fonds (Studio)', data.studio.image, data.studio.image.notice]].map(([label, s, extra]) => (
          <div key={label} className="list-item" style={{ alignItems: 'flex-start' }}>
            <span><strong>{label}</strong> · {s.label}<br />{extra && <small className="muted">{extra}</small>}
              {!s.configured && <><br /><small className="muted">Manquant : {s.missing.map((m) => <code key={m} style={{ marginRight: 6 }}>{m}</code>)}</small></>}</span>
            <Ok ok={s.configured} />
          </div>))}
        {Object.entries(data.social).map(([k, s]) => (
          <div key={k} className="list-item" style={{ alignItems: 'flex-start' }}>
            <span style={{ minWidth: 0 }}><strong>{NAMES[k]}</strong><br />
              <small className="muted">Variables : {s.env.map((v) => <code key={v} style={{ marginRight: 6 }}>{v}</code>)}</small><br />
              <small className="muted">URL de redirection OAuth à déclarer : <code style={{ wordBreak: 'break-all' }}>{s.redirect_uri}</code></small></span>
            <Ok ok={s.configured} />
          </div>))}
        <div className="list-item" style={{ alignItems: 'flex-start' }}>
          <span><strong>Médias publics</strong> (Instagram / TikTok)<br /><small className="muted"><code>{data.public_media.base}</code> · {data.public_media.reachable ? 'URL HTTPS publique.' : 'non accessible depuis Internet : définir PUBLIC_MEDIA_URL (production) ou lancer « php artisan lookia:tunnel » (local).'}</small></span>
          <Ok ok={data.public_media.reachable}>{data.public_media.reachable ? 'Public' : 'Local'}</Ok>
        </div>
        <div className="list-item">
          <span><strong>File d'attente</strong> ({data.queue.connection}) · tâches en attente : {data.queue.pending_jobs ?? EMPTY}</span>
          <Ok ok={(data.queue.pending_jobs ?? 0) < 5}>{(data.queue.pending_jobs ?? 0) < 5 ? 'OK' : 'Vérifier queue:work'}</Ok>
        </div>
      </div>
    </div>
  )
}

export default function AdminSettings() {
  const notify = useToast()
  const { data, error, reload } = useFetch('/admin/settings')
  const [f, setF] = useState(null)
  useEffect(() => { if (data) setF({ platform_name: '', support_email: '', registrations_open: '1', max_daily_generations: '50', max_daily_studio_ai: '80', ...data }) }, [data])
  if (!f) return error ? <ErrorState error={error} onRetry={reload} /> : <Skeleton />
  const save = async (e) => { e.preventDefault(); try { await api.put('/admin/settings', f); notify('Paramètres enregistrés.') } catch (err) { notify(errorMessage(err), 'error') } }
  return (
    <>
      <PageHead title="Paramètres de la plateforme" subtitle="Inscriptions, limites quotidiennes et services connectés." />
      <div className="grid grid-2 grid-top">
        <form className="card" onSubmit={save}>
          <div className="card-title"><h2>Général</h2></div>
          <Field label="Nom de la plateforme"><input className="input" value={f.platform_name || ''} onChange={(e) => setF({ ...f, platform_name: e.target.value })} /></Field>
          <Field label="E-mail du support"><input className="input" type="email" value={f.support_email || ''} onChange={(e) => setF({ ...f, support_email: e.target.value })} /></Field>
          <Field label="Inscriptions"><select className="select" value={f.registrations_open} onChange={(e) => setF({ ...f, registrations_open: e.target.value })}><option value="1">Ouvertes</option><option value="0">Fermées</option></select></Field>
          <div className="form-grid">
            <Field label="Essayages IA max. / jour" hint="Par commerçant (essayage virtuel)."><input className="input" type="number" min="1" value={f.max_daily_generations} onChange={(e) => setF({ ...f, max_daily_generations: e.target.value })} /></Field>
            <Field label="Générations Studio max. / jour" hint="Par commerçant (textes + fonds IA)."><input className="input" type="number" min="1" value={f.max_daily_studio_ai} onChange={(e) => setF({ ...f, max_daily_studio_ai: e.target.value })} /></Field>
          </div>
          <button className="btn btn-primary">Enregistrer</button>
        </form>
        <Integrations />
      </div>
    </>
  )
}
