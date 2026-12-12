import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { errorMessage, toFormData } from '../../api/client'
import Icon from '../../components/ui/Icon'
import CompareSlider from '../../components/ui/CompareSlider'
import ShareDialog from './ShareDialog'
import FormatFrame from './FormatFrame'
import { FILLS, FORMATS, STAGES, ratioOf, sourceRatioOf, stageIndex } from './format'
import { AuthImage, Confirm, EMPTY, Empty, ErrorState, Field, Modal, ModalCancel, PageHead, Pagination, SearchInput, Spinner, StatusBadge, fmtDate, useAuthBlob, useFetch } from '../../components/ui'
import { useToast } from '../../context/ToastContext'

const CATEGORIES = { auto: 'Automatique', tops: 'Haut', bottoms: 'Bas', 'one-pieces': 'Robe / ensemble' }
const QUALITIES = { performance: ['Rapide', 'Aperçu, le plus rapide'], balanced: ['Équilibrée', 'Bon compromis pour le quotidien'], quality: ['Haute qualité', 'Idéal pour la publication'] }
const ACTIVE = ['pending', 'processing']
const qualityLabel = (q) => QUALITIES[q]?.[0] || EMPTY
const formatLabel = (f) => FORMATS[f]?.label || f

function useNow(active) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return undefined
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [active])
  return now
}
const elapsedOf = (g, now) => Math.max(0, Math.round((now - new Date(g.created_at).getTime()) / 1000))

const Tips = ({ limits }) => (
  <ul className="tryon-tips">
    <li><Icon name="check" />Personne seule, de face</li>
    <li><Icon name="check" />Corps visible au moins jusqu'aux hanches</li>
    <li><Icon name="check" />Bonne lumière, fond simple</li>
    <li className="is-dont"><Icon name="x" />Pas de bras croisés devant le vêtement</li>
    {limits && <li className="muted">JPG, PNG ou WebP, 256 px minimum, 8 Mo maximum</li>}
  </ul>)

/** Empty preview: a garment on its way to a silhouette (decorative). */
const TryOnArt = () => (
  <svg className="tryon-art" viewBox="0 0 240 300" aria-hidden="true">
    <path d="M60 300V128a60 60 0 0 1 120 0v172Z" className="a-arch" />
    <circle cx="120" cy="112" r="17" className="a-line" />
    <path d="M120 129c-19 4-29 13-31 27l-7 46M120 129c19 4 29 13 31 27l7 46M98 152l6 42-18 78h68l-18-78 6-42" className="a-line" />
    <path d="M104 148c10 7 22 7 32 0l4 45 17 72H83l17-72Z" className="a-dress" />
    <path d="M199 58l4 11 11 4-11 4-4 11-4-11-11-4 11-4ZM45 84l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" className="a-star" />
  </svg>)

function PersonUpload({ onDone, onClose }) {
  const notify = useToast()
  const [f, setF] = useState({ photo: null, label: '', consent: false })
  const [busy, setBusy] = useState(false)
  const preview = useMemo(() => (f.photo ? URL.createObjectURL(f.photo) : null), [f.photo])
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])
  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    try { const { data } = await api.post('/tryon/personal', toFormData(f)); notify('Photo importée.'); onDone(data) } catch (err) { notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }
  return (
    <Modal title="Importer une photo" onClose={onClose} footer={<><ModalCancel /><button className="btn btn-primary" form="pu" disabled={busy || !f.consent || !f.photo}>{busy ? 'Import…' : 'Importer'}</button></>}>
      <form id="pu" onSubmit={submit}>
        <div className="tryon-upload">
          <label className="upload-zone tryon-upload-drop">{preview ? <img src={preview} alt="" /> : <><Icon name="upload" /><span>Choisir une photo</span></>}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setF({ ...f, photo: e.target.files[0] || null })} /></label>
          <Tips limits />
        </div>
        <Field label="Libellé (optionnel)"><input className="input" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="Ex : Mannequin Salma" /></Field>
        <label className="checkbox consent"><input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} />
          <span>Je certifie avoir obtenu le <strong>consentement explicite</strong> de la personne photographiée pour l'utilisation de son image et son traitement par un service d'IA. La photo est stockée en privé et peut être supprimée à tout moment avec les images générées associées.</span></label>
      </form>
    </Modal>
  )
}

/** Format chips (+ fill toggle) shared by the options card and the result panel. */
function FormatPicker({ format, fill, onChange, label = 'Format de sortie' }) {
  return (
    <>
      <div className="ratio-grid" role="radiogroup" aria-label={label}>
        {Object.entries(FORMATS).map(([k, f]) => (
          <button key={k} type="button" role="radio" aria-checked={format === k} title={f.size} className={`ratio-btn ${format === k ? 'is-active' : ''}`} onClick={() => onChange({ format: k })}>
            <i style={{ width: f.shape[0], height: f.shape[1], borderStyle: k === 'original' ? 'dashed' : 'solid' }} />{f.label}</button>))}
      </div>
      <div className="seg fill-toggle" role="radiogroup" aria-label="Remplissage autour de la personne">
        {Object.entries(FILLS).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={fill === k} onClick={() => onChange({ fill: k })}>{l}</button>)}
      </div>
    </>
  )
}

/** Generation in progress: skeleton silhouette and the real processing stage reported by the server. */
function Progress({ g, now }) {
  const idx = stageIndex(g)
  const elapsed = elapsedOf(g, now)
  return <>
    <div className="tryon-skeleton" aria-hidden="true"><div><span className="skeleton sk-head" /><span className="skeleton sk-body" /></div></div>
    <div className="gen-status"><strong>{g.status === 'pending' ? 'En file d\'attente…' : 'Génération IA en cours…'}</strong><span>{elapsed} s</span></div>
    <ol className="gen-steps" aria-label="Étapes de la génération">
      {STAGES.map(([k, l], i) => (
        <li key={k} className={`gen-step ${i < idx ? 'is-done' : ''} ${i === idx ? 'is-active' : ''}`} aria-current={i === idx ? 'step' : undefined}>
          <span className="gen-step-dot"><Icon name="check" /></span>{l}</li>))}
    </ol>
    {g.status === 'pending' && elapsed > 45 && <span className="field-hint">C'est plus long que d'habitude. Vous pouvez quitter cette page : l'image apparaîtra dans votre historique. Si rien n'arrive, prévenez l'administrateur.</span>}
  </>
}

/** Result of the generation the user is following. Shows only what the AI service returned. */
function ResultPanel({ g, now, person, garmentSrc, garmentName, onOpen, onRetry, onShare, onDownload, onReformat, onReset, idle, panelRef }) {
  const running = g && ACTIVE.includes(g.status)
  const done = g?.status === 'completed' && g.result_url
  const failed = g?.status === 'failed'
  const personUrl = useAuthBlob(person?.url)

  // Format shown: instant local choice, then confirmed by the server (post-processing only)
  const [view, setView] = useState(null)
  const server = { id: g?.id, format: g?.format || 'original', fill: g?.fill || 'blur' }
  const cur = view && view.id === g?.id ? view : server
  const canReformat = !!(done && g.reformattable && !g.is_demo)
  const src = canReformat && g.original_url ? g.original_url : g?.result_url
  const sr = sourceRatioOf(g)
  const originalRatio = g?.original_width && g?.original_height ? g.original_width / g.original_height : null
  const shown = canReformat ? cur : { format: 'original', fill: 'blur' }
  const ar = canReformat ? ratioOf(cur.format, sr, originalRatio) : null
  const compare = !!(done && personUrl && canReformat && (FORMATS[cur.format].ratio || sr || originalRatio))

  const choose = async (patch) => {
    const next = { ...cur, ...patch, id: g.id, saving: true, saved: false }
    if (next.format === cur.format && next.fill === cur.fill) return
    setView(next)
    const ok = await onReformat(g, { format: next.format, fill: next.fill })
    setView((v) => (v && v.id === next.id && v.format === next.format && v.fill === next.fill ? (ok ? { ...v, saving: false, saved: true } : null) : v))
  }

  const overlay = <>
    <button type="button" className="icon-btn result-zoom" onClick={() => onOpen(g)} aria-label="Agrandir le résultat"><Icon name="zoom" size={16} /></button>
    <span className="result-done"><Icon name="check" />Prêt</span>
  </>

  return (
    <section className="card tryon-result-card" ref={panelRef} aria-live="polite">
      <div className="card-title"><h2>{g ? 'Résultat' : 'Aperçu'}</h2>{onReset ? <button type="button" className="btn btn-sm btn-ghost" onClick={onReset}><Icon name="plus" />Nouvel essayage</button> : g && <StatusBadge status={g.status} />}</div>
      <div className="tryon-result">
        {done ? (
          <div className="result-media">
            {compare ? (
              <div className="fmt-frame" style={{ '--ar': ar }}>
                <CompareSlider initial={50}
                  before={<FormatFrame src={personUrl} format={cur.format} fill={cur.fill} sourceRatio={sr} alt="Photo d'origine" />}
                  after={<FormatFrame src={src} format={cur.format} fill={cur.fill} sourceRatio={sr} alt={`Essayage IA, ${g.product?.name || 'image importée'}`} />} />
                {overlay}
              </div>
            ) : (
              <FormatFrame src={src} format={shown.format} fill={shown.fill} sourceRatio={canReformat ? sr : null} alt={`Essayage IA, ${g.product?.name || 'image importée'}`}>{overlay}</FormatFrame>
            )}
            {canReformat ? <>
              <FormatPicker format={cur.format} fill={cur.fill} onChange={choose} label="Format du résultat" />
              <span className="fmt-saving" role="status">
                {view?.id === g.id && view.saving ? <><span className="spinner" style={{ width: 12, height: 12 }} />Mise au format…</>
                  : view?.id === g.id && view.saved ? <><Icon name="check" />Format appliqué, sans nouvelle génération IA</>
                  : <>{FORMATS[cur.format].size} · changement instantané, sans nouvelle génération</>}
              </span>
            </> : !g.is_demo && <span className="field-hint">Ancienne génération : relancez-la pour changer de format.</span>}
          </div>
        ) : !g ? <div className="tryon-idle">{idle}</div> : (
          <div className={`tryon-result-frame ${failed ? 'is-failed' : ''} ${running ? 'is-running' : ''}`}>
            {running && <Progress g={g} now={now} />}
            {failed && <>
              <Icon name="alert" size={30} />
              <strong>Échec de la génération</strong>
              <span className="muted">{g.error_message || 'Le service IA n\'a pas pu produire d\'image.'}</span>
              {g.personal_image_id && <button className="btn btn-outline btn-sm" onClick={() => onRetry(g)}><Icon name="refresh" />Relancer</button>}
            </>}
          </div>
        )}
        <div className="tryon-result-info">
          <div className="tryon-inputs">
            <span>{person ? <AuthImage src={person.url} alt="Photo de la personne" /> : <Icon name="person" />}</span>
            <span>{garmentSrc ? <img src={garmentSrc} alt={garmentName || 'Vêtement'} /> : <Icon name="hanger" />}</span>
          </div>
          <dl className="dl">
            <dt>Vêtement</dt><dd>{g ? (g.product?.name || 'Image importée') : (garmentName || 'À choisir')}</dd>{!g && <><dt>Personne</dt><dd>{person ? person.label || 'Photo choisie' : 'À choisir'}</dd></>}
            {g && <><dt>Qualité</dt><dd>{qualityLabel(g.quality)}</dd><dt>Format</dt><dd>{formatLabel(canReformat ? cur.format : g.format)}</dd><dt>Lancée</dt><dd>{fmtDate(g.created_at, true)}</dd></>}
          </dl>
          {done && !g.is_demo && (
            <div className="row tryon-actions">
              <button type="button" className="btn btn-primary" onClick={() => onShare(g)}><Icon name="send" />Partager</button>
              <Link className="btn btn-outline" to={`/reseaux-sociaux/studio?generation=${g.id}`}><Icon name="studio" />Créer un visuel</Link>
              <button type="button" className="btn btn-outline" onClick={() => onDownload(g, canReformat ? cur : null)}><Icon name="download" />Télécharger</button>
            </div>)}
          {done && g.is_demo && <span className="badge badge-warning">Ancien aperçu (sans IA), non publiable</span>}
        </div>
      </div>
    </section>
  )
}

function GenCard({ g, now, index, current, onRetry, onRemove, onShare, onFollow }) {
  const elapsed = elapsedOf(g, now)
  return (
    <div className={`gen-card ${current ? 'is-current' : ''}`} data-reveal style={{ '--d': index % 6 }}>
      <button type="button" className="gen-img" onClick={() => onFollow(g)} aria-label={g.result_url ? 'Afficher dans le résultat (formats, comparaison)' : 'Suivre cette génération'}>
        {g.result_url ? <img src={g.result_url} alt={g.product?.name || 'Image générée'} loading="lazy" />
          : g.status === 'failed' ? <span className="gen-state gen-state-error"><Icon name="alert" size={28} />Échec</span>
          : <span className="gen-state"><span className="spinner" /><b>{g.status === 'pending' ? 'En file d\'attente' : 'Génération IA…'}</b><small>{elapsed} s</small></span>}
        {g.is_demo && <span className="badge badge-warning gen-flag">Ancien aperçu (sans IA)</span>}
      </button>
      <div className="gen-body">
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}><strong className="truncate">{g.product?.name || 'Image importée'}</strong><StatusBadge status={g.status} /></div>
        <span className="muted">{CATEGORIES[g.category] || EMPTY} · {qualityLabel(g.quality)} · {formatLabel(g.format)}</span>
        {g.error_message && <span className="field-error">{g.error_message}</span>}
        <span className="muted">{fmtDate(g.created_at, true)}</span>
        <div className="row" style={{ gap: 6 }}>
          {g.result_url && !g.is_demo && <button type="button" className="btn btn-sm btn-secondary" onClick={() => onShare(g)} title="Partager"><Icon name="send" />Partager</button>}
          {g.result_url && !g.is_demo && <Link className="btn btn-sm btn-outline" to={`/reseaux-sociaux/studio?generation=${g.id}`} title="Créer un post, une story ou un carrousel avec ce résultat"><Icon name="studio" />Créer un visuel</Link>}
          {['completed', 'failed'].includes(g.status) && g.personal_image_id && <button className="icon-btn" onClick={() => onRetry(g)} title="Relancer une génération IA" aria-label="Relancer"><Icon name="refresh" size={16} /></button>}
          {!ACTIVE.includes(g.status) && <button className="icon-btn" onClick={() => onRemove(g)} title="Supprimer" aria-label="Supprimer"><Icon name="trash" size={16} /></button>}
        </div>
      </div>
    </div>
  )
}

export default function TryOn() {
  const notify = useToast()
  const [params] = useSearchParams()
  const { data: config, reload: reloadConfig } = useFetch('/tryon/config')
  const persons = useFetch('/tryon/personal')
  const productsRes = useFetch('/products', { per_page: 100 })
  const [page, setPage] = useState(1)
  const gens = useFetch('/tryon/generations', { page })
  const [sel, setSel] = useState({ personal_image_id: null, product_id: params.get('product') || null, garment: null, category: 'auto', quality: 'balanced', format: 'original', fill: 'blur' })
  const [q, setQ] = useState('')
  const [upload, setUpload] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(null)
  const [share, setShare] = useState(null)
  const [delPerson, setDelPerson] = useState(null)
  const [delGen, setDelGen] = useState(null)
  const [followed, setFollowed] = useState(null) // generation returned by the API when launched

  const list = gens.data?.data || []
  const pending = list.some((g) => ACTIVE.includes(g.status))
  const now = useNow(pending || (followed && ACTIVE.includes(followed.status)))
  useEffect(() => {
    if (!pending) return undefined
    const t = setInterval(() => gens.reload(), 3000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending])
  // Notification when a running generation finishes
  const [watch, setWatch] = useState({})
  useEffect(() => {
    const next = {}
    list.forEach((g) => {
      if (watch[g.id] && ACTIVE.includes(watch[g.id]) && g.status === 'completed') notify('Essayage IA prêt !')
      if (watch[g.id] && ACTIVE.includes(watch[g.id]) && g.status === 'failed') notify(g.error_message || 'Échec de la génération.', 'error')
      next[g.id] = g.status
    })
    setWatch(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gens.data])

  const withPhotos = (productsRes.data?.data || []).filter((p) => p.image_url && !p.is_archived)
  const shown = withPhotos.filter((p) => !q || `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()))
  const garmentPreview = useMemo(() => (sel.garment ? URL.createObjectURL(sel.garment) : null), [sel.garment])
  useEffect(() => () => garmentPreview && URL.revokeObjectURL(garmentPreview), [garmentPreview])
  const selectedProduct = withPhotos.find((p) => String(p.id) === String(sel.product_id))
  const selectedPerson = (persons.data || []).find((p) => p.id === sel.personal_image_id)
  const selectedPersonUrl = useAuthBlob(selectedPerson?.url)
  const ready = config?.configured
  const canGenerate = ready && sel.personal_image_id && (sel.product_id || sel.garment) && !busy

  // The followed generation, refreshed from the polled list when it is on the current page
  // Without an explicit choice, follow the newest generation that is still running (if any)
  const running = page === 1 ? list.find((g) => ACTIVE.includes(g.status)) : null
  const current = followed ? (list.find((g) => g.id === followed.id) || followed) : running || null
  const currentPerson = current ? (persons.data || []).find((p) => p.id === current.personal_image_id) : selectedPerson
  const currentGarment = current
    ? withPhotos.find((p) => p.id === current.product_id)?.image_url || null
    : garmentPreview || selectedProduct?.image_url || null

  const generate = async () => {
    setBusy(true)
    try {
      const body = { ...sel, product_id: sel.garment ? null : sel.product_id }
      if (!body.garment) delete body.garment
      const { data } = await api.post('/tryon/generations', toFormData(body))
      follow(data)
      notify('Essayage lancé : le résultat s\'affichera ici.'); setPage(1); gens.reload(); reloadConfig()
    } catch (e) { notify(errorMessage(e), 'error') } finally { setBusy(false) }
  }
  const retry = async (g) => {
    try {
      const { data } = await api.post(`/tryon/generations/${g.id}/retry`, { category: sel.category === 'auto' ? g.category : sel.category, quality: sel.quality, format: sel.format, fill: sel.fill })
      setFollowed(data); setPage(1); gens.reload(); reloadConfig(); notify('Nouvelle génération lancée.')
    } catch (e) { notify(errorMessage(e), 'error') }
  }
  /** Re-renders the existing AI image in another format: post-processing only, no new generation. */
  const reformat = async (g, view) => {
    try {
      const { data } = await api.patch(`/tryon/generations/${g.id}/format`, view)
      setFollowed((f) => (f?.id === data.id ? data : f))
      gens.setData((d) => (d ? { ...d, data: d.data.map((x) => (x.id === data.id ? data : x)) } : d))
      return true
    } catch (e) { notify(errorMessage(e), 'error'); return false }
  }
  /** Shows a generation (running or finished) in the result panel: formats, comparison, download. */
  const panelRef = useRef(null)
  const follow = (g) => {
    setFollowed(g)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }))
  }
  const remove = async (g) => { await api.delete(`/tryon/generations/${g.id}`); setPreview(null); if (followed?.id === g.id) setFollowed(null); gens.reload() }
  const download = async (g, view = null) => {
    try {
      const r = await api.get(`/tryon/generations/${g.id}/download`, { responseType: 'blob', params: view ? { format: view.format, fill: view.fill } : undefined })
      const fmt = view?.format || g.format
      const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = `lookia-${g.id}${fmt && fmt !== 'original' ? `-${fmt}` : ''}.jpg`; a.click(); URL.revokeObjectURL(a.href)
    } catch (e) { notify(errorMessage(e), 'error') }
  }

  return (
    <>
      <PageHead title="Essayage virtuel" subtitle="Faites porter une pièce de votre stock à une personne en photo, puis publiez le résultat." />

      {config && !config.configured && (
        <div className="alert alert-warning page-alert"><Icon name="lock" />
          <div><strong>L'essayage IA n'est pas encore activé sur votre LOOKIA.</strong> Contactez l'administrateur de la plateforme pour l'activer. Vous pouvez déjà importer vos photos et préparer votre sélection.</div></div>
      )}

      <div className="tryon">
        <div className="tryon-steps">
          {/* 1. Person */}
          <section className="card">
            <div className="card-title"><h2><span className="step-n">1</span>La personne</h2></div>
            <div className="pick-grid">
              <button type="button" className="pick pick-add" onClick={() => setUpload(true)}><Icon name="upload" /><span>Importer une photo</span></button>
              {(persons.data || []).map((p) => (
                <div key={p.id} role="button" tabIndex={0} aria-pressed={sel.personal_image_id === p.id} aria-label={p.label || 'Photo de personne'} className={`pick ${sel.personal_image_id === p.id ? 'is-selected' : ''}`}
                  onClick={() => setSel({ ...sel, personal_image_id: p.id })} onKeyDown={(e) => e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSel({ ...sel, personal_image_id: p.id }))}>
                  <AuthImage src={p.url} alt={p.label || ''} />{p.label && <span className="pick-label">{p.label}</span>}
                  <button type="button" className="pick-del" onClick={(e) => { e.stopPropagation(); setDelPerson(p) }} aria-label={`Supprimer la photo ${p.label || ''}`}><Icon name="x" size={14} /></button>
                </div>))}
            </div>
            <details className="more"><summary>Quelle photo donne le meilleur résultat ?</summary><Tips /></details>
          </section>

          {/* 2. Garment */}
          <section className="card">
            <div className="card-title"><h2><span className="step-n">2</span>Le vêtement</h2>
              {withPhotos.length > 6 && <SearchInput value={q} onChange={setQ} delay={0} placeholder="Rechercher un produit…" />}</div>
            {!productsRes.data ? (productsRes.error ? <ErrorState error={productsRes.error} onRetry={productsRes.reload} /> : <Spinner />) : <div className="pick-grid pick-scroll">
              <label className={`pick pick-add ${sel.garment ? 'is-selected' : ''}`}>{garmentPreview ? <img src={garmentPreview} alt="Vêtement importé" /> : <Icon name="upload" />}<span className={sel.garment ? 'pick-label' : ''}>{sel.garment ? sel.garment.name : 'Autre photo'}</span>
                <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const garment = e.target.files[0]; if (garment) setSel({ ...sel, garment }) }} /></label>
              {shown.map((p) => { const on = String(sel.product_id) === String(p.id) && !sel.garment; return (
                <button type="button" key={p.id} className={`pick ${on ? 'is-selected' : ''}`} onClick={() => setSel({ ...sel, product_id: p.id, garment: null })} aria-pressed={on}>
                  <img src={p.image_url} alt="" loading="lazy" /><span className="pick-label">{p.name}</span></button>) })}
            </div>}
            {productsRes.data && !withPhotos.length && <p className="field-hint">Aucun produit n'a encore de photo. <Link to="/produits">Ajoutez-en une dans votre catalogue</Link> ou importez une image.</p>}
            {q && withPhotos.length > 0 && !shown.length && <p className="field-hint">Aucun produit ne correspond à « {q} ».</p>}
            <Field label="Type de pièce" hint="« Automatique » se base sur la fiche produit. Précisez-le si le résultat n'est pas bon." className="tryon-cat">
              <select className="select" value={sel.category} onChange={(e) => setSel({ ...sel, category: e.target.value })}>
                {Object.entries(CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </Field>
          </section>

          {/* 3. Options */}
          <section className="card">
            <div className="card-title"><h2><span className="step-n">3</span>Le rendu</h2></div>
            <Field label="Qualité">
              <div className="options options-3" role="radiogroup" aria-label="Qualité">
                {Object.entries(QUALITIES).map(([k, [l, hint]]) => (
                  <button key={k} type="button" role="radio" aria-checked={sel.quality === k} className={`option ${sel.quality === k ? 'is-active' : ''}`} onClick={() => setSel({ ...sel, quality: k })}>
                    <span className="option-radio" /><span><strong>{l}</strong><small>{hint}</small></span></button>))}
              </div>
            </Field>
            <Field label="Format de l'image" hint="La personne n'est jamais recadrée. Vous pourrez changer de format après coup, sans relancer l'IA.">
              <FormatPicker format={sel.format} fill={sel.fill} onChange={(patch) => setSel({ ...sel, ...patch })} />
            </Field>
          </section>
        </div>

        <div className="tryon-side">
          <ResultPanel g={current} now={now} person={currentPerson} garmentSrc={currentGarment}
            garmentName={current ? null : (sel.garment?.name || selectedProduct?.name)}
            onOpen={setPreview} onRetry={retry} onShare={setShare} onDownload={download} onReformat={reformat} panelRef={panelRef}
            onReset={followed && !ACTIVE.includes(current?.status) ? () => setFollowed(null) : null}
            idle={<FormatFrame src={selectedPersonUrl} format={sel.format} fill={sel.fill} alt="Photo de la personne choisie" placeholder={<TryOnArt />}>
              {selectedPersonUrl && <span className="fmt-stage-label">{FORMATS[sel.format].label} · {FORMATS[sel.format].size}</span>}</FormatFrame>} />
          <div className="tryon-launch">
            <button type="button" className="btn btn-primary btn-lg btn-block" disabled={!canGenerate} onClick={generate}><Icon name="sparkles" />{busy ? 'Envoi…' : !config ? 'Chargement…' : ready ? 'Générer l\'essayage' : 'Essayage IA indisponible'}</button>
            <p className="field-hint">{!ready ? '' : !sel.personal_image_id ? 'Choisissez d\'abord une personne.' : !(sel.product_id || sel.garment) ? 'Choisissez maintenant un vêtement.' : 'La photo et le vêtement seront envoyés au service IA.'}
              {config && <> {Math.max(0, config.daily_limit - config.used_today)} essayages restants aujourd'hui.</>}</p>
          </div>
          <p className="field-hint tryon-note"><Icon name="info" size={14} />Image créée par IA : le visage, les motifs et les logos peuvent légèrement varier.</p>
        </div>
      </div>

      <section className="card">
        <div className="card-title"><div><h2>Mes essayages</h2><p>Touchez une image pour changer son format ou la comparer à la photo d'origine.</p></div></div>
        {!gens.data ? (gens.error ? <ErrorState error={gens.error} onRetry={gens.reload} /> : <Spinner />) : !list.length ? <Empty icon="sparkles" title="Aucun essayage pour l'instant">Choisissez une personne et un vêtement ci-dessus pour créer votre premier look.</Empty> : <>
          <div className="gallery">{list.map((g, i) => <GenCard key={g.id} g={g} index={i} now={now} current={current?.id === g.id} onRetry={retry} onRemove={setDelGen} onShare={setShare} onFollow={follow} />)}</div>
          <Pagination meta={gens.data} onPage={setPage} />
        </>}
      </section>

      {upload && <PersonUpload onClose={() => setUpload(false)} onDone={(p) => { setUpload(false); persons.reload(); setSel({ ...sel, personal_image_id: p.id }) }} />}
      {preview && <Modal title={preview.product?.name || 'Image générée'} size="lg" onClose={() => setPreview(null)} footer={<>
        <button type="button" className="btn btn-ghost-danger" onClick={() => setDelGen(preview)}><Icon name="trash" />Supprimer</button>
        <button className="btn btn-outline" onClick={() => download(preview)}><Icon name="download" />Télécharger</button>
        {!preview.is_demo && <Link className="btn btn-outline" to={`/reseaux-sociaux/studio?generation=${preview.id}`}><Icon name="studio" />Créer un visuel</Link>}
        {!preview.is_demo && <button className="btn btn-primary" onClick={() => { setShare(preview); setPreview(null) }}><Icon name="send" />Partager</button>}</>}>
        <img src={preview.result_url} alt="" style={{ width: '100%', borderRadius: 12 }} />
        <p className="muted" style={{ fontSize: '.8rem', marginTop: 8 }}>{preview.is_demo ? 'Ancien aperçu créé sans IA (montage), non publiable.' : `Généré par IA (${preview.provider}) le ${fmtDate(preview.completed_at, true)} · format ${formatLabel(preview.format)}.`}</p>
      </Modal>}
      {share && <ShareDialog generation={share} onClose={() => setShare(null)} />}
      {delGen && <Confirm message="Supprimer définitivement cette image générée ?" onClose={() => setDelGen(null)} onConfirm={() => remove(delGen)} />}
      {delPerson && <Confirm message="Supprimer cette photo ainsi que toutes les images générées à partir d'elle ?" onClose={() => setDelPerson(null)}
        onConfirm={async () => { await api.delete(`/tryon/personal/${delPerson.id}`); notify('Photo et contenus associés supprimés.'); persons.reload(); gens.reload(); if (sel.personal_image_id === delPerson.id) setSel({ ...sel, personal_image_id: null }); if (followed?.personal_image_id === delPerson.id) setFollowed(null) }} />}
    </>
  )
}
