import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { errorMessage, fieldErrors } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import Icon from '../../components/ui/Icon'
import BrandLogo from '../../components/ui/BrandLogo'
import { Field, Modal, ModalCancel, Segmented, useFetch } from '../../components/ui'
import { NAMES, PLATFORMS, PRIVACY, TYPES, hashtagCount, notes, problems, textBudget, textFor } from './social'
import { DEFAULT_TZ, formatInTz, minScheduleInput, toZonedInput, tzLabel, zonedToUtc } from './time'
import { ACCEPT_IMAGES, ACCEPT_VIDEOS, captureFrame, clock, imageSize, isVideo, mb, uploadFile, videoInfo } from './upload'
import './social.css'

const FORMAT_SIZE = { post: [1080, 1350], carousel: [1080, 1350], square: [1080, 1080], story: [1080, 1920] }
const SOURCES = [['studio', 'Mes créations'], ['products', 'Produits'], ['tryon', 'Essayages IA'], ['upload', 'Importer']]
const keyOf = (m) => `${m.source}:${m.id ?? m.path}`

/** Médias déjà enregistrés d'une publication (modification). */
function existingMedia(p) {
  const paths = p.media_paths?.length ? p.media_paths : [p.image_path].filter(Boolean)
  if (p.content_type === 'video') return []
  return paths.map((path, i) => ({ source: 'existing', path, url: p.media_urls?.[i] || p.image_url }))
}

function init(p, preset, tz) {
  return {
    id: p?.id ?? null,
    content_type: p?.content_type || preset.content_type || 'post',
    media: p ? existingMedia(p) : (preset.media || []),
    video: p?.video_path ? { path: p.video_path, url: p.video_url, ...(p.video_meta || {}) } : null,
    cover: p?.cover_path ? { path: p.cover_path, url: p.cover_url } : null,
    caption: p?.caption ?? preset.caption ?? '',
    hashtags: p?.hashtags ?? preset.hashtags ?? '',
    captions: p?.platform_options?.captions || {},
    custom: Object.values(p?.platform_options?.captions || {}).some((v) => v?.trim()),
    platforms: p ? p.platforms : (preset.platforms || null), // null : réseaux connectés, choisis à l'ouverture
    account_ids: p?.platform_options?.account_ids || {},
    tiktok: p?.platform_options?.tiktok || {},
    when: p?.scheduled_at ? 'schedule' : (preset.when || (p ? 'draft' : 'now')),
    scheduled_local: p?.scheduled_at ? toZonedInput(p.scheduled_at, tz) : (preset.scheduled_local || ''),
    product_id: preset.product_id || p?.generated_image?.product_id || null,
    generated_image_id: p?.generated_image_id || preset.media?.find((m) => m.source === 'generated')?.id || null,
  }
}

/** Options TikTok conformes aux Content Sharing Guidelines : créateur affiché, aucun choix par défaut, divulgation commerciale. */
function TikTokOptions({ account, value, onChange, video, errors }) {
  const [state, setState] = useState({ id: null, info: null, err: null })
  useEffect(() => {
    let alive = true
    api.get(`/social/accounts/${account.id}/tiktok-creator`)
      .then((r) => alive && setState({ id: account.id, info: r.data, err: null }))
      .catch((e) => alive && setState({ id: account.id, info: null, err: errorMessage(e) }))
    return () => { alive = false }
  }, [account.id])
  const info = state.id === account.id ? state.info : null
  const err = state.id === account.id ? state.err : null
  const set = (k, v) => onChange({ ...value, [k]: v })
  const direct = value.post_mode === 'DIRECT_POST'

  if (err) return <div className="alert alert-danger"><Icon name="alert" /><div>{err} <Link to="/reseaux-sociaux/comptes">Gérer les comptes</Link></div></div>
  if (!info) return <p className="muted"><span className="spinner spinner-sm" /> Chargement des informations TikTok…</p>
  return (
    <div className="tt-box">
      <div className="row" style={{ gap: 10, marginBottom: 12 }}>
        {info.creator_avatar_url && <img src={info.creator_avatar_url} alt="" className="avatar" style={{ width: 32, height: 32 }} />}
        <span>Compte : <strong>{info.creator_nickname || account.account_name}</strong>{info.creator_username && <span className="muted"> @{info.creator_username}</span>}</span>
      </div>
      <Field label="Comment publier sur TikTok ? *" error={errors['platform_options.tiktok.post_mode']}>
        <div className="choice-list">
          {info.direct_post && (
            <button type="button" className={`choice ${direct ? 'is-active' : ''}`} aria-pressed={direct} onClick={() => set('post_mode', 'DIRECT_POST')}>
              <strong>Publier directement</strong><small>En ligne sur votre profil dès que TikTok a fini de la traiter.</small></button>)}
          <button type="button" className={`choice ${value.post_mode === 'MEDIA_UPLOAD' ? 'is-active' : ''}`} aria-pressed={value.post_mode === 'MEDIA_UPLOAD'}
            onClick={() => onChange({ post_mode: 'MEDIA_UPLOAD', title: value.title })}>
            <strong>Envoyer dans l'app TikTok</strong><small>Vous recevez une notification et finalisez la publication dans l'app (musique, texte).</small></button>
        </div>
      </Field>
      {!video && <Field label="Titre (facultatif, 90 caractères)"><input className="input" maxLength={90} value={value.title || ''} onChange={(e) => set('title', e.target.value)} /></Field>}
      {direct && <>
        <Field label="Qui peut voir cette publication ? *" error={errors['platform_options.tiktok.privacy_level']}>
          <select className="select" value={value.privacy_level || ''} onChange={(e) => set('privacy_level', e.target.value)}>
            <option value="" disabled>Choisir…</option>
            {(info.privacy_level_options || []).map((p) => <option key={p} value={p} disabled={p === 'SELF_ONLY' && value.brand_content_toggle}>{PRIVACY[p] || p}</option>)}
          </select>
        </Field>
        {video && info.max_video_post_duration_sec && <p className="muted small">Ce compte accepte des vidéos jusqu'à {clock(info.max_video_post_duration_sec)}.</p>}
        <label className={`checkbox ${info.comment_disabled ? 'is-disabled' : ''}`}><input type="checkbox" disabled={info.comment_disabled} checked={!!value.allow_comment} onChange={(e) => set('allow_comment', e.target.checked)} />
          <span>Autoriser les commentaires{info.comment_disabled && ' (désactivés dans vos réglages TikTok)'}</span></label>
        {video && <>
          <label className={`checkbox ${info.duet_disabled ? 'is-disabled' : ''}`}><input type="checkbox" disabled={info.duet_disabled} checked={!!value.allow_duet} onChange={(e) => set('allow_duet', e.target.checked)} /><span>Autoriser les duos</span></label>
          <label className={`checkbox ${info.stitch_disabled ? 'is-disabled' : ''}`}><input type="checkbox" disabled={info.stitch_disabled} checked={!!value.allow_stitch} onChange={(e) => set('allow_stitch', e.target.checked)} /><span>Autoriser les collages (Stitch)</span></label>
        </>}
        {!video && <label className="checkbox"><input type="checkbox" checked={!!value.auto_add_music} onChange={(e) => set('auto_add_music', e.target.checked)} /><span>Ajouter une musique recommandée par TikTok</span></label>}
        <label className="checkbox"><input type="checkbox" checked={!!value.commercial} onChange={(e) => onChange({ ...value, commercial: e.target.checked, brand_organic_toggle: false, brand_content_toggle: false })} /><span>Cette publication fait la promotion d'une marque ou d'un produit</span></label>
        {value.commercial && <div className="tt-sub">
          <label className="checkbox"><input type="checkbox" checked={!!value.brand_organic_toggle} onChange={(e) => set('brand_organic_toggle', e.target.checked)} /><span><strong>Votre marque</strong> : vous présentez votre propre boutique. Mention « Contenu promotionnel ».</span></label>
          <label className="checkbox"><input type="checkbox" disabled={value.privacy_level === 'SELF_ONLY'} checked={!!value.brand_content_toggle} onChange={(e) => set('brand_content_toggle', e.target.checked)} /><span><strong>Contenu de marque</strong> : partenariat avec une autre marque. Mention « Partenariat rémunéré ».{value.privacy_level === 'SELF_ONLY' && ' (impossible en « Moi uniquement »)'}</span></label>
          {errors['platform_options.tiktok.commercial'] && <span className="field-error">{errors['platform_options.tiktok.commercial']}</span>}
        </div>}
      </>}
      <p className="muted small" style={{ marginTop: 8 }}>
        En publiant, vous acceptez la <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noreferrer">confirmation d'utilisation de la musique</a>
        {value.brand_content_toggle && <> et la <a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noreferrer">politique sur le contenu de marque</a></>} de TikTok.
        Les visuels créés par l'IA de LOOKIA sont signalés comme « contenu généré par IA ». TikTok peut mettre quelques minutes à afficher la publication.
      </p>
    </div>
  )
}

/** Bibliothèque de médias : créations du Studio, photos produits, essayages IA, fichiers de l'appareil. */
function MediaPicker({ type, onPick, onFiles, selected, uploading }) {
  const [kind, setKind] = useState(type === 'video' ? 'upload' : 'studio')
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('')
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t) }, [q])
  const list = useFetch(kind === 'upload' ? null : '/publications/sources', kind === 'upload' ? null : { kind, q: dq || undefined }, [kind])
  const inputRef = useRef(null)
  const [over, setOver] = useState(false)
  const accept = type === 'video' ? ACCEPT_VIDEOS : type === 'story' ? `${ACCEPT_IMAGES},${ACCEPT_VIDEOS}` : ACCEPT_IMAGES
  const drop = (e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files?.length) onFiles([...e.dataTransfer.files]) }
  const tabs = type === 'video' ? SOURCES.filter(([k]) => k === 'upload') : SOURCES

  return (
    <div className="picker">
      {tabs.length > 1 && <Segmented label="Origine des médias" value={kind} onChange={(k) => { setKind(k); setQ(''); setDq('') }} options={tabs} />}
      {kind === 'upload' ? (
        <div className={`dropzone ${over ? 'is-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
          <Icon name={type === 'video' ? 'video' : 'upload'} size={26} />
          <strong>{type === 'video' ? 'Glissez votre vidéo ici' : type === 'story' ? 'Glissez une image ou une vidéo ici' : 'Glissez vos photos ici'}</strong>
          <span className="muted small">{type === 'post' ? 'JPEG, PNG ou WebP · jusqu\'à 10 images' : 'Vidéo MP4 ou MOV (verticale 9:16 conseillée) · image JPEG, PNG ou WebP'}</span>
          <button type="button" className="btn btn-outline btn-sm" disabled={uploading} onClick={() => inputRef.current?.click()}>Choisir {type === 'post' ? 'des fichiers' : 'un fichier'}</button>
          <input ref={inputRef} type="file" hidden accept={accept} multiple={type === 'post'} onChange={(e) => { if (e.target.files?.length) onFiles([...e.target.files]); e.target.value = '' }} />
        </div>
      ) : <>
        <div className="search picker-search"><Icon name="search" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={kind === 'products' ? 'Rechercher un produit ou une référence…' : 'Rechercher…'} aria-label="Rechercher un média" /></div>
        {list.error ? <p className="muted">Chargement impossible. <button type="button" className="link-btn" onClick={list.reload}>Réessayer</button></p>
          : !list.data ? <div className="picker-grid">{Array.from({ length: 6 }, (_, i) => <span key={i} className="picker-item is-loading" />)}</div>
          : !list.data.data.length ? <p className="muted small picker-empty">{kind === 'studio' ? <>Aucune création enregistrée. <Link to="/reseaux-sociaux/studio">Créer un visuel</Link></> : kind === 'products' ? 'Aucun produit avec photo.' : 'Aucun essayage IA terminé.'}</p>
          : <div className="picker-grid">
            {list.data.data.map((m) => {
              const on = selected.includes(keyOf(m))
              return (
                <button type="button" key={keyOf(m)} className={`picker-item ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => onPick(m)} title={m.label}>
                  <img src={m.url} alt="" loading="lazy" />
                  {m.count > 1 && <span className="picker-badge"><Icon name="layers" size={12} />{m.count}</span>}
                  <span className="picker-label">{m.label}</span>
                  {on && <span className="picker-check"><Icon name="check" size={14} /></span>}
                </button>)
            })}
          </div>}
      </>}
    </div>
  )
}

/** Aperçu fidèle par réseau : recadrage, nom du compte, texte coupé comme dans l'application. */
function Preview({ platform, d, account, text }) {
  const story = d.content_type === 'story'
  const video = d.video && d.content_type !== 'post' ? d.video : null
  const vertical = story || d.content_type === 'video' || platform === 'tiktok'
  const first = d.media[0]
  const name = account?.account_name || 'votre_boutique'
  const cut = (s, n) => (s.length > n ? <>{s.slice(0, n).trimEnd()}… <span className="muted">plus</span></> : s)
  const ratio = vertical ? '9 / 16' : first?.width && first?.height ? `${Math.max(0.8, Math.min(1.91, first.width / first.height))}` : '4 / 5'
  const media = video
    ? <video key={video.url} src={video.url} poster={d.cover?.url} muted playsInline controls preload="metadata" />
    : first ? <img src={first.url} alt="" /> : <span className="pv-empty"><Icon name="image" size={28} /></span>

  return (
    <div className={`pv pv-${platform} ${vertical ? 'is-vertical' : ''}`}>
      {!vertical && <div className="pv-head"><span className="pv-avatar">{name[0]?.toUpperCase()}</span><strong>{name}</strong>{platform === 'facebook' && <small className="muted">À l'instant · Public</small>}</div>}
      {platform === 'facebook' && !vertical && text && <p className="pv-text">{cut(text, 240)}</p>}
      <div className="pv-media" style={{ aspectRatio: ratio }}>
        {media}
        {d.media.length > 1 && !video && <span className="pv-count"><Icon name="layers" size={12} />1/{d.media.length}</span>}
        {vertical && <div className="pv-overlay">
          <span className="pv-handle">@{name}</span>
          {!story && text && <p>{cut(text, platform === 'tiktok' ? 90 : 70)}</p>}
          {story && <small>Story · visible 24 h</small>}
        </div>}
      </div>
      {platform === 'instagram' && !vertical && <p className="pv-text"><strong>{name}</strong> {cut(text, 125)}</p>}
    </div>
  )
}

/**
 * Éditeur de publication unique (nouvelle publication, modification, depuis le Studio, l'essayage IA ou le calendrier).
 * Sur un seul écran : type, médias, réseaux (compatibilité en direct), texte, options TikTok, date dans le fuseau de la boutique,
 * aperçu par réseau. Après une première création, l'éditeur passe en modification : réessayer ne crée jamais de doublon.
 */
export default function Composer({ publication, preset = {}, onClose, onSaved }) {
  const notify = useToast()
  const { user } = useAuth()
  const tz = user?.timezone || DEFAULT_TZ
  const social = useFetch('/social/accounts').data
  const rules = useFetch('/social/rules').data
  const [d, setD] = useState(() => init(publication, preset, tz))
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [picker, setPicker] = useState(() => !publication && !(preset.media || []).length)
  const [upload, setUpload] = useState(null) // { name, progress }
  const [tab, setTab] = useState(null)
  const [suggest, setSuggest] = useState({ busy: false, data: null })
  const [coverAt, setCoverAt] = useState(1)
  const [localVideo, setLocalVideo] = useState(null) // fichier envoyé depuis cet appareil : couverture modifiable
  const abort = useRef(null)
  useEffect(() => () => abort.current?.abort(), [])

  const set = (patch) => { setD((x) => ({ ...x, ...(typeof patch === 'function' ? patch(x) : patch) })); setDirty(true) }

  // Dimensions des images (contrôle du format Instagram)
  const missing = d.media.filter((m) => !m.width && m.url).map((m) => m.url).join('|')
  useEffect(() => {
    if (!missing) return undefined
    const run = { alive: true }
    Promise.all(missing.split('|').map(async (url) => [url, await imageSize(url)])).then((sizes) => {
      if (!run.alive) return
      const map = Object.fromEntries(sizes)
      setD((x) => ({ ...x, media: x.media.map((m) => (map[m.url]?.width ? { ...m, ...map[m.url] } : m)) }))
    })
    return () => { run.alive = false }
  }, [missing])

  const accounts = (social?.accounts || []).filter((a) => a.status !== 'disconnected')
  const accountsFor = (p) => accounts.filter((a) => a.platform === p)
  const connectedFor = (p) => accountsFor(p).filter((a) => a.status === 'connected')
  const chosen = (p) => accountsFor(p).find((a) => a.id === Number(d.account_ids?.[p])) || connectedFor(p)[0] || accountsFor(p)[0]
  const supports = (p) => !rules || rules.platforms[p].types.includes(d.content_type)
  const platforms = (d.platforms ?? (social ? PLATFORMS.filter((p) => connectedFor(p).length) : [])).filter(supports)

  const draft = useMemo(() => ({
    content_type: d.content_type, images: d.content_type === 'video' ? [] : d.media, video: d.content_type === 'post' ? null : d.video,
    caption: d.caption, hashtags: d.hashtags, captions: d.custom ? d.captions : {}, tiktok: d.tiktok,
  }), [d])
  const issues = Object.fromEntries(platforms.map((p) => [p, problems(rules, draft, p, { connected: accountsFor(p).length > 0 })]))
  const blocking = d.when !== 'draft' && Object.values(issues).some((x) => x.length)
  const previewOn = platforms.includes(tab) ? tab : platforms[0]
  const productId = d.product_id || d.media.find((m) => m.product_id)?.product_id || null
  const minLocal = minScheduleInput(tz)

  // ------------------------------------------------------------------ Médias
  const pick = (m) => {
    const item = { source: m.source, id: m.id, url: m.url, label: m.label, product_id: m.product_id }
    if (m.source === 'studio' && FORMAT_SIZE[m.format]) [item.width, item.height] = FORMAT_SIZE[m.format]
    set((x) => {
      if (x.content_type === 'story') return { media: [item], video: null, cover: null }
      const exists = x.media.some((y) => keyOf(y) === keyOf(item))
      return { media: exists ? x.media.filter((y) => keyOf(y) !== keyOf(item)) : [...x.media, item].slice(0, 35) }
    })
  }
  const move = (i, dir) => set((x) => {
    const media = [...x.media]; const j = i + dir
    if (j < 0 || j >= media.length) return {}
    ;[media[i], media[j]] = [media[j], media[i]]
    return { media }
  })

  const sendFiles = async (files) => {
    const vids = files.filter(isVideo)
    if (vids.length && d.content_type === 'post') { notify('Pour une vidéo, choisissez le type « Vidéo / Reel » ou « Story ».', 'error'); return }
    abort.current = new AbortController()
    try {
      if (vids.length) {
        const file = vids[0]
        const local = await videoInfo(file).catch(() => null)
        setUpload({ name: file.name, progress: 0 })
        const v = await uploadFile(file, { signal: abort.current.signal, onProgress: (p) => setUpload({ name: file.name, progress: p }) })
        setLocalVideo(file)
        const at = Math.min(1, (v.duration || local?.duration || 2) / 4)
        setCoverAt(at)
        const blob = await captureFrame(file, at).catch(() => null)
        const cover = blob ? await uploadFile(new File([blob], 'couverture.jpg', { type: 'image/jpeg' })) : null
        set({ video: { ...v, url: v.url }, cover: cover && { path: cover.path, url: cover.url }, media: [] })
      } else {
        const imgs = d.content_type === 'story' ? files.slice(0, 1) : files.slice(0, 10)
        const done = []
        for (const [i, file] of imgs.entries()) {
          setUpload({ name: imgs.length > 1 ? `${file.name} (${i + 1}/${imgs.length})` : file.name, progress: 0 })
          const r = await uploadFile(file, { signal: abort.current.signal, onProgress: (p) => setUpload((u) => ({ ...u, progress: p })) })
          done.push({ source: 'upload', path: r.path, url: r.url, width: r.width, height: r.height, label: file.name })
        }
        set((x) => (x.content_type === 'story' ? { media: done.slice(0, 1), video: null, cover: null } : { media: [...x.media, ...done].slice(0, 35) }))
      }
      setPicker(false)
    } catch (e) {
      if (e?.code !== 'ERR_CANCELED') notify(errorMessage(e), 'error')
    } finally { setUpload(null) }
  }

  const changeCover = async () => {
    if (!localVideo) return
    setUpload({ name: 'Couverture', progress: 0 })
    try {
      const blob = await captureFrame(localVideo, coverAt)
      const c = await uploadFile(new File([blob], 'couverture.jpg', { type: 'image/jpeg' }))
      set({ cover: { path: c.path, url: c.url } })
      notify('Couverture mise à jour.')
    } catch (e) { notify(errorMessage(e), 'error') } finally { setUpload(null) }
  }

  // ------------------------------------------------------------------ Texte IA (déclenché par le commerçant)
  const askAi = async () => {
    setSuggest({ busy: true, data: null })
    try {
      const { data } = await api.post('/publications/suggest', { product_id: productId, generated_image_id: d.generated_image_id }, { timeout: 180000 })
      setSuggest({ busy: false, data })
    } catch (e) { notify(errorMessage(e), 'error'); setSuggest({ busy: false, data: null }) }
  }

  // ------------------------------------------------------------------ Enregistrement
  const payload = () => {
    const ids = Object.fromEntries(platforms.filter((p) => chosen(p)).map((p) => [p, chosen(p).id]))
    return {
      content_type: d.content_type,
      media: d.content_type === 'video' ? [] : d.media.map((m) => (['existing', 'upload'].includes(m.source) ? { source: m.source, path: m.path } : { source: m.source, id: m.id })),
      video_path: d.content_type === 'post' ? null : (d.video?.path ?? null),
      cover_path: d.content_type === 'post' ? null : (d.cover?.path ?? null),
      caption: d.caption || null,
      hashtags: d.hashtags || null,
      platforms,
      scheduled_at: d.when === 'schedule' ? zonedToUtc(d.scheduled_local, tz) : null,
      platform_options: {
        account_ids: ids,
        captions: d.custom ? Object.fromEntries(platforms.map((p) => [p, d.captions[p] || ''])) : {},
        tiktok: platforms.includes('tiktok') ? d.tiktok : null,
      },
    }
  }

  const submit = async () => {
    if (!platforms.length) { notify('Choisissez au moins un réseau.', 'error'); return }
    if (d.when === 'schedule' && !d.scheduled_local) { setErrors({ scheduled_at: 'Choisissez la date et l\'heure de publication.' }); return }
    setErrors({}); setBusy(true)
    try {
      const body = payload()
      const saved = (d.id ? await api.put(`/publications/${d.id}`, body) : await api.post('/publications', body)).data
      setD((x) => ({ ...x, id: saved.id })) // une nouvelle tentative modifie la même publication
      setDirty(false)
      const pub = d.when === 'now' ? (await api.post(`/publications/${saved.id}/publish`)).data : saved
      notify(d.when === 'schedule' ? `Programmée le ${formatInTz(pub.scheduled_at, tz)} (${tzLabel(tz)}).`
        : d.when === 'draft' ? 'Brouillon enregistré.'
          : pub.status === 'published' ? 'Publication en ligne.'
            : pub.status === 'publishing' ? 'Publication lancée : suivez son avancement dans « Programmées ».'
              : 'Publication traitée : certains réseaux demandent votre attention (« À traiter »).', pub.status === 'failed' ? 'error' : 'success')
      onSaved?.(pub)
    } catch (e) {
      setErrors(fieldErrors(e)); notify(errorMessage(e), 'error')
    } finally { setBusy(false) }
  }

  const primaryLabel = { now: platforms.length ? `Publier sur ${platforms.map((p) => NAMES[p]).join(', ')}` : 'Publier maintenant', schedule: 'Programmer', draft: 'Enregistrer le brouillon' }[d.when]
  const budget = textBudget(d, platforms)
  const common = textFor({ caption: d.caption, hashtags: d.hashtags }, 'instagram')
  const tags = hashtagCount(d.hashtags || '') + hashtagCount(d.caption || '')

  return (
    <Modal title={d.id ? 'Modifier la publication' : 'Nouvelle publication'} size="xl" onClose={onClose} dirty={dirty || !!upload}
      footer={<>
        {blocking && <span className="composer-hint"><Icon name="error" size={15} />Corrigez les points signalés en rouge</span>}
        <ModalCancel />
        <button type="button" className="btn btn-primary" onClick={submit} disabled={busy || !!upload || (d.when !== 'draft' && blocking) || !platforms.length}>
          <Icon name={d.when === 'schedule' ? 'calendar' : d.when === 'draft' ? 'save' : 'send'} />{busy ? 'Enregistrement…' : primaryLabel}
        </button>
      </>}>
      <div className="composer">
        <div className="composer-main">
          {/* 1. Type */}
          <section className="composer-step">
            <h3><span className="step-n">1</span>Que publiez-vous ?</h3>
            <div className="type-cards" role="radiogroup" aria-label="Type de contenu">
              {Object.entries(TYPES).map(([k, t]) => (
                <button key={k} type="button" role="radio" aria-checked={d.content_type === k} className={`type-card ${d.content_type === k ? 'is-active' : ''}`}
                  onClick={() => set((x) => ({ content_type: k, media: k === 'video' ? [] : k === 'story' ? x.media.slice(0, 1) : x.media, video: k === 'post' ? null : x.video, cover: k === 'post' ? null : x.cover }))}>
                  <Icon name={t.icon} /><strong>{t.label}</strong><small>{t.hint}</small>
                  <span className="type-nets">{PLATFORMS.filter((p) => !rules || rules.platforms[p].types.includes(k)).map((p) => <BrandLogo key={p} name={p} size={14} title={NAMES[p]} />)}</span>
                </button>))}
            </div>
          </section>

          {/* 2. Médias */}
          <section className="composer-step">
            <h3><span className="step-n">2</span>{d.content_type === 'video' ? 'Votre vidéo' : d.content_type === 'story' ? 'Image ou vidéo de la story' : 'Photos'}</h3>
            {d.video && d.content_type !== 'post' ? (
              <div className="video-slot">
                <video src={d.video.url} poster={d.cover?.url} controls muted playsInline preload="metadata" />
                <div className="video-info">
                  <strong>Vidéo prête</strong>
                  <span className="muted small">{[d.video.duration && clock(d.video.duration), d.video.width && `${d.video.width} × ${d.video.height}`, d.video.size && mb(d.video.size)].filter(Boolean).join(' · ')}</span>
                  {d.cover && <span className="cover-row"><img src={d.cover.url} alt="Couverture" />Couverture</span>}
                  {localVideo && d.video.duration > 0 && <div className="cover-pick">
                    <label className="small">Image de couverture à {clock(coverAt)}<input type="range" min={0} max={Math.max(0.1, d.video.duration - 0.2)} step={0.1} value={coverAt} onChange={(e) => setCoverAt(Number(e.target.value))} /></label>
                    <button type="button" className="btn btn-outline btn-sm" onClick={changeCover} disabled={!!upload}>Utiliser cette image</button>
                  </div>}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => { set({ video: null, cover: null }); setPicker(true) }}><Icon name="refresh" />Remplacer la vidéo</button>
                </div>
              </div>
            ) : d.media.length > 0 && (
              <ul className="media-strip">
                {d.media.map((m, i) => (
                  <li key={keyOf(m)} className="media-thumb">
                    <img src={m.url} alt={m.label || ''} />
                    {d.media.length > 1 && <span className="media-n">{i + 1}</span>}
                    <div className="media-tools">
                      {d.media.length > 1 && <><button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Déplacer vers la gauche"><Icon name="left" size={14} /></button>
                        <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === d.media.length - 1} aria-label="Déplacer vers la droite"><Icon name="right" size={14} /></button></>}
                      <button type="button" className="icon-btn" onClick={() => set((x) => ({ media: x.media.filter((_, j) => j !== i) }))} aria-label="Retirer cette image"><Icon name="x" size={14} /></button>
                    </div>
                  </li>))}
                {d.content_type === 'post' && !picker && <li><button type="button" className="media-add" onClick={() => setPicker(true)}><Icon name="plus" />Ajouter</button></li>}
              </ul>
            )}
            {upload && <div className="upload-bar" role="status"><span>Envoi de {upload.name}…</span><progress max={1} value={upload.progress} /><strong>{Math.round(upload.progress * 100)} %</strong>
              <button type="button" className="link-btn" onClick={() => abort.current?.abort()}>Annuler</button></div>}
            {(picker || (!d.media.length && !d.video)) && !upload && (
              <MediaPicker key={d.content_type} type={d.content_type} selected={d.media.map(keyOf)} uploading={!!upload} onPick={pick} onFiles={sendFiles} />)}
            {picker && (d.media.length > 0 || d.video) && <button type="button" className="btn btn-sm btn-outline" style={{ marginTop: 8 }} onClick={() => setPicker(false)}>Terminé</button>}
            {d.content_type === 'story' && !d.media.length && !d.video && <p className="muted small">Format vertical 9:16 conseillé (1080 × 1920).</p>}
            {errors.media && <span className="field-error">{errors.media}</span>}
            {errors.video_path && <span className="field-error">{errors.video_path}</span>}
          </section>

          {/* 3. Réseaux */}
          <section className="composer-step">
            <h3><span className="step-n">3</span>Où publier ?</h3>
            <div className="net-list">
              {PLATFORMS.map((p) => {
                const on = platforms.includes(p)
                const ok = supports(p)
                const acc = chosen(p)
                const list = issues[p] || []
                const info = on ? notes(rules, draft, p, { connected: !!acc && acc.status === 'connected' }) : []
                return (
                  <div key={p} className={`net ${on ? 'is-on' : ''} ${ok ? '' : 'is-off'}`}>
                    <label className="net-head">
                      <input type="checkbox" checked={on} disabled={!ok} onChange={() => set({ platforms: on ? platforms.filter((x) => x !== p) : [...platforms, p] })} />
                      <BrandLogo name={p} size={26} />
                      <span className="net-name"><strong>{NAMES[p]}</strong>
                        <small>{!ok ? `Pas de ${d.content_type === 'story' ? 'stories' : 'ce type de contenu'} sur ${NAMES[p]}`
                          : acc ? `${acc.account_name}${acc.status === 'expired' ? ' · à reconnecter' : ''}` : social ? 'Aucun compte connecté' : '…'}</small></span>
                      {on && ok && (list.length ? <span className="badge badge-danger">À corriger</span> : <span className="badge badge-success">Prêt</span>)}
                    </label>
                    {on && ok && <div className="net-body">
                      {accountsFor(p).length > 1 && (
                        <select className="select select-sm" aria-label={`Compte ${NAMES[p]}`} value={acc?.id || ''} onChange={(e) => set((x) => ({ account_ids: { ...x.account_ids, [p]: Number(e.target.value) } }))}>
                          {accountsFor(p).map((a) => <option key={a.id} value={a.id}>{a.account_name}{a.status !== 'connected' ? ' (à reconnecter)' : ''}</option>)}
                        </select>)}
                      {list.map((t) => <p key={t} className="net-problem"><Icon name="error" size={14} />{t}</p>)}
                      {errors[`platforms.${p}`] && <p className="net-problem"><Icon name="error" size={14} />{errors[`platforms.${p}`]}</p>}
                      {info.map((t) => <p key={t} className="net-note"><Icon name="info" size={14} />{t}</p>)}
                      {!acc && social && <Link className="small" to="/reseaux-sociaux/comptes">Connecter un compte {NAMES[p]}</Link>}
                    </div>}
                  </div>)
              })}
            </div>
            {errors.platforms && <span className="field-error">{errors.platforms}</span>}
          </section>

          {/* 4. Texte */}
          <section className="composer-step">
            <h3><span className="step-n">4</span>Texte</h3>
            {d.content_type === 'story' ? <p className="muted small">Les stories n'affichent pas de texte : il n'est pas envoyé (vous pouvez en garder un pour vos notes).</p> : null}
            <Field label="Texte de la publication" error={errors.caption}>
              <textarea className="textarea" rows={5} maxLength={2200} value={d.caption} onChange={(e) => set({ caption: e.target.value })} placeholder="Présentez votre article, son prix, comment commander…" />
            </Field>
            <div className="text-meta">
              <span className={common.length > budget ? 'is-over' : ''}>{common.length.toLocaleString('fr-FR')} / {budget.toLocaleString('fr-FR')} caractères (hashtags compris)</span>
              <button type="button" className="btn btn-sm btn-secondary" onClick={askAi} disabled={suggest.busy}><Icon name="sparkles" />{suggest.busy ? 'Rédaction en cours…' : 'Proposer un texte (IA)'}</button>
              <button type="button" className="btn btn-sm btn-outline" disabled={!common} onClick={() => navigator.clipboard?.writeText(common).then(() => notify('Texte copié.'), () => notify('Copie impossible.', 'error'))}><Icon name="copy" />Copier</button>
            </div>
            {suggest.data && <div className="suggest">
              {suggest.data.notice && <p className="muted small">{suggest.data.notice}</p>}
              {suggest.data.captions.map((c, i) => (
                <button type="button" key={i} className="suggest-item" onClick={() => set({ caption: c })}><span className="muted small">Proposition {i + 1}</span>{c}</button>))}
              {suggest.data.hashtags && <button type="button" className="btn btn-sm btn-outline" onClick={() => set({ hashtags: suggest.data.hashtags })}>Utiliser les hashtags proposés</button>}
            </div>}
            <Field label="Hashtags" error={errors.hashtags} hint={`${tags} hashtag${tags > 1 ? 's' : ''}${platforms.includes('instagram') ? ' · 30 au maximum sur Instagram' : ''}`}>
              <input className="input" value={d.hashtags} onChange={(e) => set({ hashtags: e.target.value })} placeholder="#caftan #modemarocaine #casablanca" />
            </Field>
            {platforms.length > 1 && d.content_type !== 'story' && (
              <label className="checkbox"><input type="checkbox" checked={d.custom} onChange={(e) => set({ custom: e.target.checked })} /><span>Écrire un texte différent pour chaque réseau</span></label>)}
            {d.custom && d.content_type !== 'story' && platforms.map((p) => (
              <Field key={p} label={<span className="row" style={{ gap: 6 }}><BrandLogo name={p} size={14} />Texte pour {NAMES[p]}</span>}>
                <textarea className="textarea" rows={3} maxLength={4000} value={d.captions[p] || ''} placeholder={d.caption || 'Texte commun utilisé si vide'}
                  onChange={(e) => set((x) => ({ captions: { ...x.captions, [p]: e.target.value } }))} />
              </Field>))}
          </section>

          {platforms.includes('tiktok') && chosen('tiktok') && (
            <section className="composer-step">
              <h3><span className="step-n"><BrandLogo name="tiktok" size={14} /></span>Réglages TikTok</h3>
              <TikTokOptions account={chosen('tiktok')} value={d.tiktok} video={d.content_type === 'video'} errors={errors} onChange={(v) => set({ tiktok: v })} />
            </section>)}

          {/* 5. Quand */}
          <section className="composer-step">
            <h3><span className="step-n">5</span>Quand ?</h3>
            <Segmented label="Moment de publication" value={d.when} onChange={(w) => set((x) => ({ when: w, scheduled_local: w === 'schedule' && !x.scheduled_local ? minLocal : x.scheduled_local }))}
              options={[['now', 'Maintenant'], ['schedule', 'Programmer'], ['draft', 'Brouillon']]} />
            {d.when === 'schedule' && (
              <Field label={`Date et heure (${tzLabel(tz)})`} error={errors.scheduled_at} className="when-field">
                <input className="input" type="datetime-local" min={minLocal} value={d.scheduled_local} onChange={(e) => set({ scheduled_local: e.target.value })} />
              </Field>)}
            <p className="muted small">{d.when === 'now' ? 'La publication part tout de suite ; vous pouvez fermer cette fenêtre, son avancement s\'affiche dans Publications.'
              : d.when === 'schedule' ? 'LOOKIA publiera automatiquement à l\'heure choisie, même si votre ordinateur est éteint.'
                : 'Enregistrée sans être publiée : vous la retrouverez dans « Brouillons ».'}</p>
          </section>
        </div>

        <aside className="composer-side" aria-label="Aperçu">
          <div className="composer-preview">
            <div className="pv-tabs" role="tablist" aria-label="Aperçu par réseau">
              {platforms.map((p) => (
                <button key={p} type="button" role="tab" aria-selected={previewOn === p} className={previewOn === p ? 'is-active' : ''} onClick={() => setTab(p)}>
                  <BrandLogo name={p} size={16} />{NAMES[p]}</button>))}
            </div>
            {previewOn ? <Preview platform={previewOn} d={d} account={chosen(previewOn)} text={textFor(draft, previewOn)} />
              : <p className="muted small">Choisissez un réseau pour voir l'aperçu.</p>}
          </div>
        </aside>
      </div>
    </Modal>
  )
}
