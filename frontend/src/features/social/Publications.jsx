import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { errorMessage } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import Icon from '../../components/ui/Icon'
import Menu from '../../components/ui/Menu'
import BrandLogo from '../../components/ui/BrandLogo'
import { Confirm, Empty, ErrorState, Pagination, SearchInput, Segmented, Skeleton, useFetch } from '../../components/ui'
import { NAMES, PLATFORMS, STATE_LABEL, STATUS_LABEL, TABS, TYPES, textFor } from './social'
import { DEFAULT_TZ, formatInTz } from './time'
import { patchQuery } from '../../hooks/useUrlFilters'
import { useHub } from './hub'

const EMPTY_TAB = {
  todo: ['done', 'Rien à traiter', 'Les publications qui demandent votre attention (échec, compte à reconnecter, publication à faire vous-même) apparaîtront ici.'],
  scheduled: ['calendar', 'Aucune publication programmée', 'Programmez vos prochaines publications : LOOKIA les publiera à l\'heure choisie.'],
  published: ['send', 'Aucune publication en ligne pour l\'instant', 'Vos publications en ligne et leurs statistiques apparaîtront ici.'],
  drafts: ['edit', 'Aucun brouillon', 'Les publications enregistrées sans être publiées apparaîtront ici.'],
}
const ACTIONABLE = ['manual', 'inbox', 'failed', 'reconnect']

function StatusPill({ status }) {
  const [c, l] = STATUS_LABEL[status] || ['primary', status]
  return <span className={`badge badge-dot badge-${c}`}>{status === 'publishing' && <span className="spinner spinner-xs" aria-hidden="true" />}{l}</span>
}

function when(p, tz) {
  if (p.status === 'publishing') return 'Envoi en cours…'
  if (p.published_at) return `Publiée le ${formatInTz(p.published_at, tz)}`
  if (p.scheduled_at) return `${p.needs_action && p.status === 'scheduled' ? 'Prévue (en retard) le' : 'Prévue le'} ${formatInTz(p.scheduled_at, tz)}`
  return `Modifiée le ${formatInTz(p.updated_at, tz)}`
}

/** Carte d'une publication : média, texte, une ligne par réseau (logo officiel, état, message, lien), actions en toutes lettres. */
function PublicationCard({ p, tz, onEdit, onAct, onDelete, busy }) {
  const notify = useToast()
  const type = p.content_type === 'post' && (p.media_urls?.length || 0) > 1 ? 'Carrousel' : TYPES[p.content_type || 'post'].label
  const failed = p.platforms.filter((x) => ACTIONABLE.includes(p.platform_status?.[x]?.state) || (p.status === 'failed' && !p.platform_status?.[x]))
  const editable = ['draft', 'scheduled', 'failed', 'partial', 'manual_required'].includes(p.status)
  const thumb = p.cover_url || p.image_url

  const download = async (i) => {
    try {
      const r = await api.get(`/publications/${p.id}/media/${i}`, { responseType: 'blob', timeout: 180000 })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(r.data)
      a.download = `lookia-${p.id}-${i + 1}.${p.video_url && i === (p.media_urls?.length || 0) ? 'mp4' : 'jpg'}`
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } catch (e) { notify(errorMessage(e), 'error') }
  }
  const files = (p.media_urls?.length || 0) + (p.video_url ? 1 : 0)
  const byHand = ['manual_required', 'partial', 'failed'].includes(p.status) // the shop may have to publish it itself: media and text at hand
  const retryable = byHand && failed.length > 0
  const copy = () => navigator.clipboard?.writeText(textFor(p, 'instagram')).then(() => notify('Texte copié : collez-le dans l\'application du réseau.'), () => notify('Copie impossible.', 'error'))

  return (
    <article className={`pub-card ${p.needs_action ? 'needs-action' : ''}`}>
      <div className="pub-media">
        {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span className="pub-media-empty"><Icon name={p.video_url ? 'video' : 'image'} /></span>}
        <span className="pub-type">{p.video_url && <Icon name="play" size={11} />}{type}{p.content_type === 'post' && p.media_urls?.length > 1 ? ` · ${p.media_urls.length}` : ''}</span>
      </div>
      <div className="pub-body">
        <div className="pub-top">
          <StatusPill status={p.status} />
          <span className="muted small">{when(p, tz)}</span>
          {p.studio_project && <Link className="small" to={`/reseaux-sociaux/studio/${p.studio_project.id}`}>Visuel : {p.studio_project.title}</Link>}
        </div>
        <p className="pub-text">{p.caption || <span className="muted">{p.content_type === 'story' ? 'Story (sans texte)' : 'Sans texte'}</span>}</p>
        <ul className="pub-nets">
          {p.platforms.map((x) => {
            const s = p.platform_status?.[x]
            const [c, l] = s ? STATE_LABEL[s.state] || ['primary', s.state] : p.status === 'scheduled' ? ['info', 'Programmée'] : ['primary', 'En attente']
            return (
              <li key={x}>
                <BrandLogo name={x} size={18} title={NAMES[x]} />
                <strong>{NAMES[x]}</strong>
                <span className={`badge badge-${c}`}>{s?.state === 'processing' && <span className="spinner spinner-xs" aria-hidden="true" />}{l}</span>
                {p.post_urls?.[x] && <a href={p.post_urls[x]} target="_blank" rel="noreferrer" className="small">Voir sur {NAMES[x]} <Icon name="external" size={12} /></a>}
                {s?.stats && <span className="muted small">{s.stats.likes ?? 0} j'aime · {s.stats.comments ?? 0} commentaires{s.stats.shares != null ? ` · ${s.stats.shares} partages` : ''}</span>}
                {s?.message && !['published'].includes(s.state) && <small className={`pub-msg ${['failed', 'reconnect'].includes(s.state) ? 'is-error' : ''}`}>{s.message}</small>}
                {s?.state === 'reconnect' && <Link className="small" to="/reseaux-sociaux/comptes">Reconnecter le compte</Link>}
                {ACTIONABLE.includes(s?.state) && ['manual_required', 'partial', 'failed'].includes(p.status) && (
                  <button type="button" className="link-btn small" disabled={busy} onClick={() => onAct(p, 'mark-published', { platforms: [x] })}>Je l'ai publiée moi-même</button>)}
              </li>)
          })}
        </ul>
        <div className="pub-actions">
          {['draft', 'scheduled'].includes(p.status) && <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => onAct(p, 'publish')}><Icon name="send" />Publier maintenant</button>}
          {retryable && <button type="button" className="btn btn-sm btn-primary" disabled={busy} title={`Réessayer sur ${failed.map((x) => NAMES[x]).join(', ')}`} onClick={() => onAct(p, 'publish')}><Icon name="refresh" />Réessayer</button>}
          {editable && <button type="button" className="btn btn-sm btn-outline" onClick={() => onEdit(p)}><Icon name="edit" />Modifier</button>}
          <Menu label="Plus d'actions pour cette publication" items={[
            p.status === 'scheduled' && { label: 'Déprogrammer', icon: 'clock', disabled: busy, onClick: () => onAct(p, 'unschedule') },
            ...(byHand ? Array.from({ length: files }, (_, i) => ({ label: files > 1 ? `Télécharger le média ${i + 1}` : 'Télécharger le média', icon: 'download', onClick: () => download(i) })) : []),
            byHand && p.caption && { label: 'Copier le texte', icon: 'copy', onClick: copy },
            ['published', 'partial'].includes(p.status) && Object.values(p.platform_status || {}).some((s) => s.state === 'published' && s.id) && { label: 'Actualiser les statistiques', icon: 'chart', disabled: busy, onClick: () => onAct(p, 'refresh-stats') },
            { label: 'Dupliquer', icon: 'duplicate', disabled: busy, onClick: () => onAct(p, 'duplicate') },
            p.status !== 'publishing' && { label: 'Supprimer', icon: 'trash', danger: true, onClick: () => onDelete(p) },
          ]} />
        </div>
      </div>
    </article>
  )
}

/** Publications : onglets À traiter / Programmées / Publiées / Brouillons, recherche, filtre par réseau, suivi en direct. */
export default function Publications() {
  const notify = useToast()
  const { user } = useAuth()
  const tz = user?.timezone || DEFAULT_TZ
  const { openComposer, version, refresh, summary } = useHub()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || (summary ? (summary.todo ? 'todo' : 'scheduled') : null)
  const q = params.get('q') || ''
  const platform = params.get('platform') || ''
  const page = Number(params.get('page') || 1)
  const list = useFetch(tab ? '/publications' : null, { tab, q: q || undefined, platform: platform || undefined, page }, [version])
  const [del, setDel] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(null)

  const update = (patch) => setParams(patchQuery(window.location.search, patch), { replace: true })
  // Suivi en direct : envois en cours et vidéos en préparation chez les réseaux
  const items = list.data?.data || []
  const live = items.filter((p) => p.status === 'publishing' || Object.values(p.platform_status || {}).some((s) => s.state === 'processing'))
  const liveKey = live.map((p) => p.id).join(',')
  useEffect(() => {
    if (!liveKey) return undefined
    const ids = liveKey.split(',')
    const t = setInterval(async () => {
      await Promise.allSettled(ids.slice(0, 3).map((id) => api.post(`/publications/${id}/sync`)))
      refresh()
    }, 6000)
    return () => clearInterval(t)
  }, [liveKey, refresh])

  const act = async (p, action, body) => {
    setBusy(p.id)
    try {
      if (action === 'unschedule') {
        await api.put(`/publications/${p.id}`, { platforms: p.platforms, scheduled_at: null })
        notify('Publication déprogrammée : elle est dans vos brouillons.')
      } else if (action === 'duplicate') {
        const { data } = await api.post(`/publications/${p.id}/duplicate`)
        notify('Copie créée dans les brouillons.')
        openComposer({ publication: data })
      } else {
        const { data } = await api.post(`/publications/${p.id}/${action}`, body)
        if (action === 'refresh-stats') notify(data.refreshed_platforms ? 'Statistiques actualisées.' : 'Statistiques indisponibles pour le moment sur ces réseaux.', data.refreshed_platforms ? 'success' : 'info')
        else if (action === 'mark-published') notify(`${NAMES[body.platforms[0]]} : marquée comme publiée.`)
        else notify(data.status === 'publishing' ? 'Publication lancée : son avancement s\'affiche ici.' : data.status === 'published' ? 'Publication en ligne.' : 'Certains réseaux demandent votre attention.', data.status === 'failed' ? 'error' : 'success')
      }
      refresh()
    } catch (e) { notify(errorMessage(e), 'error') } finally { setBusy(null) }
  }
  const askPublish = (p, action, body) => (action === 'publish' ? setConfirm(p) : act(p, action, body))

  const counts = summary || {}
  const filtered = q || platform
  const [icon, title, text] = EMPTY_TAB[tab] || EMPTY_TAB.todo

  return (
    <section className="hub-page">
      <div className="pub-toolbar">
        <Segmented label="Publications" value={tab} onChange={(t) => update({ tab: t })} options={TABS.map(([k, l]) => [k, l, counts[k] ?? null])} />
        <div className="row pub-filters">
          <SearchInput value={q} onChange={(v) => update({ q: v })} placeholder="Rechercher dans les textes…" label="Rechercher une publication" />
          <div className="net-filter" role="group" aria-label="Filtrer par réseau">
            <button type="button" className={!platform ? 'is-active' : ''} aria-pressed={!platform} onClick={() => update({ platform: '' })}>Tous</button>
            {PLATFORMS.map((x) => (
              <button key={x} type="button" className={platform === x ? 'is-active' : ''} aria-pressed={platform === x} onClick={() => update({ platform: platform === x ? '' : x })} title={NAMES[x]}>
                <BrandLogo name={x} size={16} /><span className="sr-only">{NAMES[x]}</span></button>))}
          </div>
        </div>
      </div>

      {list.error && !list.data ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !tab || !list.data ? <Skeleton rows={4} /> : !items.length ? (
        <div className="card">{filtered
          ? <Empty icon="search" title="Aucun résultat" action={<button className="btn btn-outline" onClick={() => update({ q: '', platform: '' })}>Effacer les filtres</button>}>Aucune publication ne correspond à cette recherche.</Empty>
          : <Empty icon={icon} title={title} action={tab !== 'todo' && <button className="btn btn-primary" onClick={() => openComposer(tab === 'scheduled' ? { preset: { when: 'schedule' } } : {})}><Icon name="plus" />Nouvelle publication</button>}>{text}</Empty>}
        </div>
      ) : (
        <div className={`pub-list ${list.loading ? 'is-loading' : ''}`}>
          {items.map((p) => <PublicationCard key={p.id} p={p} tz={tz} busy={busy === p.id} onEdit={(x) => openComposer({ publication: x })} onAct={askPublish} onDelete={setDel} />)}
          <Pagination meta={list.data} onPage={(n) => update({ page: String(n) })} />
        </div>
      )}

      {confirm && <Confirm title="Publier maintenant" danger={false} label="Publier"
        message={`Publier maintenant sur ${confirm.platforms.filter((x) => !['published', 'published_manually', 'processing'].includes(confirm.platform_status?.[x]?.state)).map((x) => NAMES[x]).join(', ')} ? La publication sera visible par vos abonnés.`}
        onClose={() => setConfirm(null)} onConfirm={() => act(confirm, 'publish')} />}
      {del && <Confirm label="Supprimer" message={`Supprimer cette publication de LOOKIA ?${['published', 'partial'].includes(del.status) ? ' Elle reste en ligne sur les réseaux : supprimez-la depuis leur application si besoin.' : ''}`}
        onClose={() => setDel(null)} onConfirm={async () => { await api.delete(`/publications/${del.id}`); notify('Publication supprimée de LOOKIA.'); refresh() }} />}
    </section>
  )
}
