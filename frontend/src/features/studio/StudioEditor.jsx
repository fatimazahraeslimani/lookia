import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import JSZip from 'jszip'
import api, { errorMessage } from '../../api/client'
import BrandKitModal from './BrandKitModal'
import Icon from '../../components/ui/Icon'
import Composer from '../social/Composer'
import { Confirm, Empty, Field, Spinner, useFetch } from '../../components/ui'
import { STATUS_LABEL, tabFor } from '../social/social'
import { useToast } from '../../context/ToastContext'
import { downloadBlob, fetchBlob, fetchImage, slug } from './engine/assets'
import { removeBackground } from './engine/cutout'
import { BRAND_FONT, ensureFont, FONTS, loadBrandFont } from './engine/fonts'
import { extractPalette, initialDesign, LOGO_POSITIONS, PALETTE_LABELS, PRESET_PALETTES, renderSlide, SLIDE_KINDS, slideToBlob, TEMPLATES, variations } from './engine/render'
import { FORMATS } from './formats'
import './studio.css'

const LANGS = { fr: 'Français', en: 'Anglais', ar: 'Arabe', darija: 'Darija (latin)' }
const BG_STATE = { pending: ['info', 'En attente'], processing: ['info', 'Création…'], queued: ['warning', 'En file d\'attente'], completed: ['success', 'Prêt'], failed: ['danger', 'Échec'] }
const CAPTION_STYLES = ['Récit', 'Avantages', 'Court']
/** Champs dessinés par chaque type de diapositive (les autres sont masqués). */
const SLIDE_FIELDS = {
  cover: ['subline', 'cta', 'badge', 'price'], benefit: ['body'], detail: ['body'], offer: ['body', 'badge', 'price'], cta: ['body', 'cta'],
}

/** Aperçu canvas d'une diapositive (miniature ou grand format). */
function SlideCanvas({ design, index, assets, size, width, className, onClick, label }) {
  const ref = useRef(null)
  const [W, H] = size
  const scale = width ? width / W : 1
  useEffect(() => {
    const c = ref.current
    if (!c || !assets.source) return
    const id = requestAnimationFrame(() => {
      const ctx = c.getContext('2d')
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      renderSlide(ctx, W, H, design, index, assets)
    })
    return () => cancelAnimationFrame(id)
  }, [design, index, assets, W, H, scale])
  const el = <canvas ref={ref} width={Math.round(W * scale)} height={Math.round(H * scale)} className={className} aria-label={label || `Diapositive ${index + 1}`} role="img" />
  return onClick ? <button type="button" className="studio-thumb-btn" onClick={onClick} aria-label={label}>{el}</button> : el
}

function Tabs({ value, onChange, items }) {
  return <div className="studio-tabs" role="tablist">{items.map(([k, l, ic]) => (
    <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'is-active' : ''} onClick={() => onChange(k)}><Icon name={ic} size={15} />{l}</button>))}</div>
}

function Chips({ items, onPick, active }) {
  if (!items?.length) return null
  return <div className="studio-suggest">{items.map((t, i) => <button type="button" key={i} className={`chip ${active === t ? 'is-active' : ''}`} onClick={() => onPick(t)}>{t}</button>)}</div>
}

/** Une instance d'éditeur par projet : l'état est réinitialisé quand on change de projet (ex. après duplication). */
export default function StudioEditorPage() {
  const { id } = useParams()
  return <StudioEditor key={id} />
}

function StudioEditor() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const notify = useToast()
  const config = useFetch('/studio/config')
  const [project, setProject] = useState(null)
  const [design, setDesign] = useState(null)
  const [assets, setAssets] = useState({ source: null, cutout: null, backgrounds: {}, logo: null })
  const [imgPalette, setImgPalette] = useState(null)
  const [slide, setSlide] = useState(0)
  const [tab, setTab] = useState('content')
  const [copyState, setCopyState] = useState({ busy: false, error: null })
  const [cut, setCut] = useState(null) // progression du détourage
  const [saveState, setSaveState] = useState('saved')
  const [fontTick, setFontTick] = useState(0)
  const [busy, setBusy] = useState(null)
  const [publication, setPublication] = useState(null)
  const [brandOpen, setBrandOpen] = useState(false)
  const [bgPrompt, setBgPrompt] = useState('')
  const [brief, setBrief] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [askRegen, setAskRegen] = useState(false)
  const autoRan = useRef(false)
  const editingTitle = useRef(false)
  const latest = useRef(null)
  const pending = useRef(false)
  const brand = config.data?.brand
  const size = project?.size || [1080, 1350]

  // ---- Chargement du projet et des images (Blob via l'API : canvas exportable)
  const load = useCallback(async () => {
    const { data } = await api.get(`/studio/projects/${id}`)
    // Le titre en cours de saisie n'est jamais écrasé par l'actualisation automatique
    setProject((p) => (p && editingTitle.current ? { ...data, title: p.title } : data))
    return data
  }, [id])
  useEffect(() => { load().catch((e) => setLoadError(errorMessage(e))) }, [load])

  // Photo source, palette de l'image, puis design initial (une fois la configuration connue)
  const configReady = !!config.data
  useEffect(() => {
    if (!project?.id || !configReady) return undefined
    let alive = true
    fetchImage(project.media.source).then((img) => {
      if (!alive) return
      const pal = extractPalette(img)
      setAssets((a) => ({ ...a, source: img }))
      setImgPalette(pal)
      setDesign((d) => d || (project.design?.slides ? project.design : initialDesign(project, project.content, config.data.brand, pal)))
      setBrief((b) => b || { language: config.data.brand?.language || 'fr', ...(project.brief || {}) })
    }).catch(() => alive && setLoadError('La photo de ce visuel n\'a pas pu être chargée.'))
    return () => { alive = false }
  }, [project?.id, configReady]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!project?.media.cutout) return undefined
    let alive = true
    fetchImage(project.media.cutout).then((img) => alive && setAssets((a) => ({ ...a, cutout: img }))).catch(() => {})
    return () => { alive = false }
  }, [project?.media.cutout])

  // Fonds IA terminés
  const doneBgs = (project?.assets || []).filter((a) => a.status === 'completed').map((a) => a.id).join(',')
  useEffect(() => {
    if (!project) return
    project.assets.filter((a) => a.status === 'completed' && !assets.backgrounds[a.id]).forEach((a) => {
      fetchImage(a.media).then((img) => setAssets((x) => ({ ...x, backgrounds: { ...x.backgrounds, [a.id]: img } }))).catch(() => {})
    })
  }, [doneBgs]) // eslint-disable-line react-hooks/exhaustive-deps

  // Logo et police de marque (adresse versionnée : un nouveau logo n'est jamais masqué par le cache)
  useEffect(() => {
    if (!brand) return
    const v = encodeURIComponent(brand.updated_at || '')
    if (brand.has_logo) fetchImage(`/studio/brand/logo?v=${v}`).then((img) => setAssets((a) => ({ ...a, logo: img }))).catch(() => {})
    if (brand.has_font) fetchBlob('/studio/brand/font').then((b) => b.arrayBuffer()).then(loadBrandFont).then(() => setFontTick((t) => t + 1)).catch(() => notify('Police de marque illisible : police par défaut utilisée.', 'error'))
  }, [brand?.updated_at, brand?.has_logo, brand?.has_font]) // eslint-disable-line react-hooks/exhaustive-deps

  // Polices Google nécessaires au rendu
  useEffect(() => {
    if (!design) return
    Promise.all([design.fonts.heading, design.fonts.body].filter((f) => f !== BRAND_FONT).map(ensureFont)).then(() => setFontTick((t) => t + 1))
  }, [design?.fonts.heading, design?.fonts.body]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Sauvegarde automatique du design
  const firstSave = useRef(true)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!design) return
    latest.current = design
    if (firstSave.current) { firstSave.current = false; if (project?.design?.slides) return }
    pending.current = true
    const t = setTimeout(() => {
      setSaveState('saving')
      api.put(`/studio/projects/${id}`, { design })
        .then(() => { if (latest.current === design) pending.current = false; setSaveState('saved') })
        .catch(() => { setSaveState('error'); setTimeout(() => setRetry((r) => r + 1), 5000) })
    }, 1200)
    const mark = setTimeout(() => setSaveState('dirty'), 0)
    return () => { clearTimeout(t); clearTimeout(mark) }
  }, [design, retry]) // eslint-disable-line react-hooks/exhaustive-deps
  // En quittant l'éditeur : dernières modifications enregistrées ; fermeture de l'onglet : avertissement
  useEffect(() => {
    const warn = (e) => { if (pending.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      if (pending.current && latest.current) api.put(`/studio/projects/${id}`, { design: latest.current }).catch(() => {})
    }
  }, [id])

  // ---- Suivi des fonds en cours de génération
  const pendingBg = project?.assets.some((a) => ['pending', 'processing', 'queued'].includes(a.status))
  useEffect(() => {
    if (!pendingBg) return
    const t = setInterval(() => load().catch(() => {}), 4000)
    return () => clearInterval(t)
  }, [pendingBg, load])

  // ---- IA : contenu marketing
  const generateCopy = async (withBrief = brief) => {
    setCopyState({ busy: true, error: null })
    try {
      const b = { ...withBrief }; if (project.format !== 'carousel') delete b.slides_count
      const { data } = await api.post(`/studio/projects/${id}/copy`, { brief: b }, { timeout: 180000 })
      setProject(data)
      // Le design est régénéré à partir du nouveau contenu (modèle, couleurs, polices et réglages conservés)
      setDesign((d) => {
        const fresh = initialDesign(data, data.content, brand, imgPalette)
        // nouveaux textes : la légende et les hashtags proposés remplacent les anciens
        return d ? { ...d, slides: fresh.slides, captionIndex: 0, captionText: undefined, hashtagsText: undefined, palette: brand?.colors ? d.palette : (d.paletteLocked ? d.palette : fresh.palette) } : fresh
      })
      setCopyState({ busy: false, error: null })
      notify(data.content.meta?.source === 'templates' ? 'La rédaction IA est indisponible : textes de base proposés, adaptez-les à votre goût.' : 'Textes rédigés.')
      return data
    } catch (e) { setCopyState({ busy: false, error: errorMessage(e) }) }
  }
  useEffect(() => {
    if (project && design && location.state?.auto && !project.content && !autoRan.current) {
      autoRan.current = true
      navigate(location.pathname, { replace: true, state: null })
      generateCopy()
    }
  }, [project, design]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- IA : fonds
  const generateBg = async (prompt, count = 1) => {
    setBusy('bg')
    try {
      const { data } = await api.post(`/studio/projects/${id}/backgrounds`, { prompt: prompt || null, count })
      setProject(data)
      notify(count > 1 ? 'Création des fonds lancée (environ une minute par fond).' : 'Création du fond lancée (environ une minute).')
    } catch (e) { notify(errorMessage(e), 'error') } finally { setBusy(null) }
  }
  const bgAction = async (a, action) => {
    try {
      const { data } = action === 'retry' ? await api.post(`/studio/projects/${id}/backgrounds/${a.id}/retry`) : await api.delete(`/studio/projects/${id}/backgrounds/${a.id}`)
      setProject(data)
      if (action === 'delete' && design.background.assetId === a.id) set('background', { ...design.background, mode: 'photo', assetId: null })
    } catch (e) { notify(errorMessage(e), 'error') }
  }

  // ---- IA locale : détourage
  const runCutout = async () => {
    setCut({ stage: 'load' })
    try {
      const blob = await fetchBlob(project.media.source)
      const { blob: png, device } = await removeBackground(blob, (p) => setCut(p))
      setCut({ stage: 'upload' })
      const fd = new FormData(); fd.append('cutout', png, 'cutout.png')
      const { data } = await api.post(`/studio/projects/${id}/cutout`, fd)
      setProject(data)
      setAssets((a) => ({ ...a, cutout: null }))
      set('product', { ...design.product, cutout: true })
      notify(device ? 'Produit détouré.' : 'Produit détouré.')
      setCut(null)
    } catch { setCut({ stage: 'error', message: 'cet appareil n\'a pas pu détourer la photo. Réessayez, ou utilisez un ordinateur récent.' }) }
  }

  // ---- Modification du design
  const set = (k, v) => setDesign((d) => ({ ...d, [k]: v }))
  const setSlideField = (k, v) => setDesign((d) => ({ ...d, slides: d.slides.map((s, i) => (i === slide ? { ...s, [k]: v } : s)) }))
  const addSlide = () => setDesign((d) => { const slides = [...d.slides]; slides.splice(slide + 1, 0, { kind: 'benefit', headline: 'Nouveau titre', body: '', subline: '', cta: '' }); return { ...d, slides } })
  const removeSlide = () => { if (design.slides.length <= 2 || slide === 0) return; setDesign((d) => ({ ...d, slides: d.slides.filter((_, i) => i !== slide) })); setSlide((s) => s - 1) }
  const moveSlide = (dir) => {
    const j = slide + dir
    if (slide === 0 || j < 1 || j >= design.slides.length) return
    setDesign((d) => { const s = [...d.slides]; [s[slide], s[j]] = [s[j], s[slide]]; return { ...d, slides: s } }); setSlide(j)
  }

  const palettes = useMemo(() => ({
    ...(brand?.colors && Object.keys(brand.colors).length ? { marque: { ...PRESET_PALETTES.noir, ...brand.colors } } : {}),
    ...(imgPalette ? { image: imgPalette } : {}),
    ...PRESET_PALETTES,
  }), [brand, imgPalette])
  const variants = useMemo(() => (design ? variations(design, palettes) : []), [design?.palette, palettes]) // eslint-disable-line react-hooks/exhaustive-deps
  const hasCutout = !!project?.media.cutout
  const renderAssets = useMemo(() => ({
    ...assets, _f: fontTick,
    cutout: hasCutout ? assets.cutout : null,
    logo: brand?.has_logo ? assets.logo : null,
    brandName: brand?.brand_name || config.data?.shop_name || null,
    handle: brand?.handle || null,
  }), [assets, fontTick, hasCutout, brand?.has_logo, brand?.brand_name, brand?.handle, config.data?.shop_name])

  // ---- Export / publication
  const renderAll = async (type) => Promise.all(design.slides.map((_, i) => slideToBlob(design, i, renderAssets, size, type, type === 'image/jpeg' ? 0.95 : undefined)))
  const saveExports = async () => {
    const jpgs = await renderAll('image/jpeg')
    const fd = new FormData(); jpgs.forEach((b, i) => fd.append('files[]', b, `slide-${i + 1}.jpg`))
    const { data } = await api.post(`/studio/projects/${id}/exports`, fd, { timeout: 180000 }) // up to 8 full-size slides
    setProject(data)
    return data
  }
  const exportDownload = async () => {
    setBusy('export')
    try {
      await api.put(`/studio/projects/${id}`, { design })
      const pngs = await renderAll('image/png')
      const name = slug(project.title)
      if (pngs.length === 1) downloadBlob(pngs[0], `${name}.png`)
      else {
        const zip = new JSZip()
        pngs.forEach((b, i) => zip.file(`${name}-${String(i + 1).padStart(2, '0')}.png`, b))
        const caption = currentCaption()
        if (caption) zip.file(`${name}-legende.txt`, caption)
        downloadBlob(await zip.generateAsync({ type: 'blob' }), `${name}.zip`)
      }
      notify(pngs.length > 1 ? `${pngs.length} visuels téléchargés (fichier ZIP, avec le texte).` : 'Visuel téléchargé.')
    } catch (e) { notify(errorMessage(e), 'error') } finally { setBusy(null) }
  }
  const currentCaption = () => {
    const c = project?.content
    if (!c) return ''
    const cap = design.captionText ?? c.captions?.[design.captionIndex || 0] ?? ''
    return `${cap}\n\n${design.hashtagsText ?? (c.hashtags || []).join(' ')}`.trim()
  }
  const publish = async () => {
    setBusy('publish')
    try {
      await api.put(`/studio/projects/${id}`, { design })
      await saveExports()
      const c = project.content || {}
      const { data } = await api.post(`/studio/projects/${id}/publication`, {
        caption: design.captionText ?? c.captions?.[design.captionIndex || 0] ?? '',
        hashtags: design.hashtagsText ?? (c.hashtags || []).join(' '),
      })
      setPublication(data) // brouillon de cette création, réutilisé à chaque clic
    } catch (e) { notify(errorMessage(e), 'error') } finally { setBusy(null) }
  }
  const duplicate = async () => {
    try { await api.put(`/studio/projects/${id}`, { design }); const { data } = await api.post(`/studio/projects/${id}/duplicate`); notify('Copie créée.'); navigate(`/reseaux-sociaux/studio/${data.id}`) } catch (e) { notify(errorMessage(e), 'error') }
  }
  const saveTitle = async (value) => {
    editingTitle.current = false
    const t = value.trim()
    if (!t) { notify('Le titre ne peut pas être vide.', 'error'); load().catch(() => {}); return }
    try { await api.put(`/studio/projects/${id}`, { title: t }) } catch (e) { notify(errorMessage(e), 'error') }
  }
  const removeCutout = async () => {
    try { const { data } = await api.delete(`/studio/projects/${id}/cutout`); setProject(data); set('product', { ...design.product, cutout: false }) } catch (e) { notify(errorMessage(e), 'error') }
  }

  if (loadError || config.error) {
    return (
      <div className="card" style={{ marginTop: 16 }}>
        <Empty icon="alert" title="Ce visuel n'a pas pu s'ouvrir" action={<div className="row" style={{ gap: 8, justifyContent: 'center' }}>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>Réessayer</button>
          <Link className="btn btn-outline" to="/reseaux-sociaux/studio">Retour à mes créations</Link></div>}>{loadError || errorMessage(config.error)}</Empty>
      </div>)
  }
  if (!project || !design || !assets.source) return <Spinner />
  const c = project.content
  const sl = design.slides[slide] || design.slides[0]
  const bgAssets = project.assets.filter((a) => a.kind === 'background')
  const image = config.data?.image
  const thumbW = project.format === 'story' ? 92 : 116
  const fields = SLIDE_FIELDS[slide === 0 ? 'cover' : sl.kind] || SLIDE_FIELDS.benefit
  const left = config.data ? Math.max(0, config.data.daily_limit - config.data.used_today) : null
  const pub = project.publication
  const needsCutout = ['ai', 'color', 'gradient'].includes(design.background.mode) && !(design.product.cutout && renderAssets.cutout)

  return (
    <>
      <div className="studio-top">
        <div className="row" style={{ gap: 10, minWidth: 0 }}>
          <Link to="/reseaux-sociaux/studio" className="icon-btn" aria-label="Retour à mes créations"><Icon name="left" /></Link>
          <input className="input studio-title" value={project.title} maxLength={160} aria-label="Titre du visuel"
            onFocus={() => { editingTitle.current = true }} onChange={(e) => setProject({ ...project, title: e.target.value })} onBlur={(e) => saveTitle(e.target.value)} />
          <span className="badge badge-primary">{FORMATS[project.format].label} · {FORMATS[project.format].ratio}</span>
          <small className={`muted studio-save ${saveState}`} role="status">{{ saved: 'Enregistré', dirty: 'Modifications…', saving: 'Enregistrement…', error: 'Enregistrement impossible, nouvel essai…' }[saveState]}</small>
          {pub && <Link className={`badge badge-${(STATUS_LABEL[pub.status] || ['primary'])[0]}`} to={`/reseaux-sociaux/publications?tab=${tabFor(pub.status)}`}>{(STATUS_LABEL[pub.status] || [0, pub.status])[1]}</Link>}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-outline btn-sm" onClick={duplicate}><Icon name="duplicate" size={15} />Dupliquer</button>
          <button className="btn btn-secondary btn-sm" disabled={!!busy} onClick={exportDownload}><Icon name="download" size={15} />{busy === 'export' ? 'Préparation…' : 'Télécharger'}</button>
          <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={publish}><Icon name="send" size={15} />{busy === 'publish' ? 'Préparation…' : 'Publier'}</button>
        </div>
      </div>

      <div className="studio-editor">
        <section className="studio-stage">
          {copyState.busy && <div className="studio-ai-banner" role="status"><span className="spinner" /> L'IA rédige vos accroches, textes et hashtags{project.format === 'carousel' ? ' et diapositives' : ''} (jusqu'à une minute)…</div>}
          {copyState.error && <div className="alert alert-danger" style={{ marginBottom: 12 }}><Icon name="alert" /><div>{copyState.error} <button className="btn btn-sm btn-outline" onClick={() => generateCopy()}>Réessayer</button></div></div>}
          <div className={`studio-canvas-wrap ratio-${project.format}`}>
            <SlideCanvas design={design} index={slide} assets={renderAssets} size={size} className="studio-canvas" label={`Aperçu de la diapositive ${slide + 1}`} />
          </div>
          {design.slides.length > 1 && (
            <div className="studio-strip">
              {design.slides.map((_, i) => (
                <div key={i} className={`studio-strip-item ${i === slide ? 'is-active' : ''}`}>
                  <SlideCanvas design={design} index={i} assets={renderAssets} size={size} width={thumbW} onClick={() => setSlide(i)} label={`Diapositive ${i + 1}`} />
                  <small>{i + 1}</small>
                </div>))}
              {design.slides.length < 8 && <button className="studio-strip-add" onClick={addSlide} aria-label="Ajouter une diapositive"><Icon name="plus" /></button>}
            </div>)}
        </section>

        <aside className="card studio-panel">
          <Tabs value={tab} onChange={setTab} items={[['content', 'Texte IA', 'sparkles'], ['slide', project.format === 'carousel' ? 'Diapositive' : 'Textes', 'type'], ['design', 'Design', 'palette'], ['background', 'Fond', 'image']]} />

          {tab === 'content' && (
            <div className="studio-pane">
              {!c && !copyState.busy && <div className="alert alert-info"><Icon name="info" /><div>Aucun texte pour l'instant : l'IA peut les rédiger pour vous.</div></div>}
              {brief && <details className="studio-brief" open={!c}>
                <summary>Informations pour l'IA (facultatives)</summary>
                <div className="form-grid" style={{ marginTop: 10 }}>
                  <Field label="Nom du produit"><input className="input" value={brief.product_name || ''} onChange={(e) => setBrief({ ...brief, product_name: e.target.value })} placeholder={project.product?.name || 'Automatique'} /></Field>
                  <Field label="Prix"><input className="input" value={brief.price || ''} onChange={(e) => setBrief({ ...brief, price: e.target.value })} /></Field>
                  <Field label="Offre"><input className="input" value={brief.offer || ''} onChange={(e) => setBrief({ ...brief, offer: e.target.value })} placeholder="Aucune" /></Field>
                  <Field label="Langue"><select className="select" value={brief.language || 'fr'} onChange={(e) => setBrief({ ...brief, language: e.target.value })}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                  <Field label="Public"><input className="input" value={brief.audience || ''} onChange={(e) => setBrief({ ...brief, audience: e.target.value })} /></Field>
                  {project.format === 'carousel' && <Field label="Diapositives (3 à 8)"><input className="input" type="number" min={3} max={8} value={brief.slides_count || 5} onChange={(e) => setBrief({ ...brief, slides_count: Math.max(3, Math.min(8, Number(e.target.value) || 3)) })} /></Field>}
                  <Field label="Notes" className="full"><textarea className="textarea" rows={2} value={brief.notes || ''} onChange={(e) => setBrief({ ...brief, notes: e.target.value })} /></Field>
                </div>
              </details>}
              <button className="btn btn-primary" style={{ width: '100%' }} disabled={copyState.busy} onClick={() => (c ? setAskRegen(true) : generateCopy())}><Icon name="sparkles" />{copyState.busy ? 'Rédaction…' : c ? 'Proposer de nouveaux textes' : 'Rédiger les textes avec l\'IA'}</button>
              {left !== null && <p className="muted small" style={{ textAlign: 'center' }}>{left} création(s) IA restante(s) aujourd'hui</p>}
              {c && <>
                <p className="muted studio-meta">{c.meta.source === 'templates' ? 'Textes de base (IA indisponible) : adaptez-les.' : c.meta.vision ? 'Rédigé par l\'IA à partir de la photo.' : 'Rédigé par l\'IA à partir des informations du produit.'}{c.meta.vision && c.product_summary && <> « {c.product_summary} »</>}</p>
                {c.meta.generic && <div className="alert alert-info"><Icon name="info" /><div>L'IA n'a pas pu voir la photo : les textes restent généraux. Indiquez le <strong>nom du produit</strong> ci-dessus puis proposez de nouveaux textes.</div></div>}
                <div className="section-title">Accroches</div>
                <Chips items={c.hooks} onPick={(t) => { setDesign((d) => ({ ...d, captionText: `${t}\n\n${d.captionText ?? c.captions[d.captionIndex || 0] ?? ''}` })); notify('Accroche ajoutée en tête de légende.') }} />
                <div className="section-title">Légende</div>
                <div className="chips" style={{ marginBottom: 8 }}>{c.captions.map((_, i) => (
                  <button key={i} aria-pressed={(design.captionIndex || 0) === i && design.captionText === undefined} className={`chip ${(design.captionIndex || 0) === i && design.captionText === undefined ? 'is-active' : ''}`} onClick={() => setDesign((d) => ({ ...d, captionIndex: i, captionText: undefined }))}>{CAPTION_STYLES[i] || `Version ${i + 1}`}</button>))}</div>
                <textarea className="textarea" rows={7} maxLength={2200} value={design.captionText ?? c.captions[design.captionIndex || 0] ?? ''} onChange={(e) => set('captionText', e.target.value)} aria-label="Légende" />
                <div className="section-title">Hashtags</div>
                <textarea className="textarea" rows={3} maxLength={2200} value={design.hashtagsText ?? c.hashtags.join(' ')} onChange={(e) => set('hashtagsText', e.target.value)} aria-label="Hashtags" />
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="btn btn-sm btn-outline" onClick={async () => { try { await navigator.clipboard.writeText(currentCaption()); notify('Légende et hashtags copiés.') } catch { notify('Copie impossible.', 'error') } }}><Icon name="copy" size={14} />Copier le texte et les hashtags</button>
                </div>
                {c.alt_text && <p className="muted studio-meta">Description de l'image (accessibilité) : {c.alt_text}</p>}
              </>}
            </div>)}

          {tab === 'slide' && (
            <div className="studio-pane">
              {design.slides.length > 1 && <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong>Diapositive {slide + 1} / {design.slides.length}</strong>
                <div className="row" style={{ gap: 4 }}>
                  <button className="icon-btn" disabled={slide <= 1} onClick={() => moveSlide(-1)} aria-label="Déplacer à gauche"><Icon name="left" size={16} /></button>
                  <button className="icon-btn" disabled={slide === 0 || slide >= design.slides.length - 1} onClick={() => moveSlide(1)} aria-label="Déplacer à droite"><Icon name="right" size={16} /></button>
                  <button className="icon-btn" disabled={slide === 0 || design.slides.length <= 2} onClick={removeSlide} aria-label="Supprimer la diapositive"><Icon name="trash" size={16} /></button>
                </div></div>}
              {slide > 0 && <Field label="Type"><select className="select" value={sl.kind} onChange={(e) => setSlideField('kind', e.target.value)}>{Object.entries(SLIDE_KINDS).filter(([k]) => k !== 'cover').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>}
              <Field label="Titre"><input className="input" maxLength={90} value={sl.headline || ''} onChange={(e) => setSlideField('headline', e.target.value)} /></Field>
              {slide === 0 && <Chips items={c?.headlines} active={sl.headline} onPick={(t) => setSlideField('headline', t)} />}
              {fields.includes('subline') && <>
                <Field label="Sous-titre"><input className="input" maxLength={140} value={sl.subline || ''} onChange={(e) => setSlideField('subline', e.target.value)} /></Field>
                <Chips items={c?.sublines} active={sl.subline} onPick={(t) => setSlideField('subline', t)} />
              </>}
              {fields.includes('body') && <Field label="Texte"><textarea className="textarea" rows={3} maxLength={260} value={sl.body || ''} onChange={(e) => setSlideField('body', e.target.value)} /></Field>}
              {fields.includes('cta') && <>
                <Field label="Bouton (appel à l'action)"><input className="input" maxLength={40} value={sl.cta || ''} onChange={(e) => setSlideField('cta', e.target.value)} placeholder="Vide = pas de bouton" /></Field>
                <Chips items={c?.ctas} active={sl.cta} onPick={(t) => setSlideField('cta', t)} />
              </>}
              {(fields.includes('badge') || fields.includes('price')) && <div className="grid grid-2" style={{ gap: 12 }}>
                {fields.includes('badge') && <Field label="Étiquette"><input className="input" maxLength={20} value={sl.badge || ''} onChange={(e) => setSlideField('badge', e.target.value)} placeholder="ex. NOUVEAU" /></Field>}
                {fields.includes('price') && <Field label="Prix"><input className="input" maxLength={30} value={sl.price || ''} onChange={(e) => setSlideField('price', e.target.value)} placeholder="ex. 499 DH" /></Field>}
              </div>}
              {project.format === 'carousel' && design.slides.length < 8 && <button className="btn btn-sm btn-outline" onClick={addSlide}><Icon name="plus" size={14} />Ajouter une diapositive</button>}
            </div>)}

          {tab === 'design' && (
            <div className="studio-pane">
              <div className="section-title" style={{ marginTop: 0 }}>Propositions</div>
              <div className="studio-variants">{variants.map((v, i) => (
                <SlideCanvas key={i} design={{ ...design, template: v.template, palette: v.palette }} index={0} assets={renderAssets} size={size} width={project.format === 'story' ? 84 : 104}
                  className={design.template === v.template && JSON.stringify(design.palette) === JSON.stringify(v.palette) ? 'is-active' : ''}
                  label={`Modèle ${TEMPLATES[v.template]}, couleurs ${v.paletteKey === 'current' ? 'actuelles' : (PALETTE_LABELS[v.paletteKey] || v.paletteKey)}`} onClick={() => setDesign((d) => ({ ...d, template: v.template, palette: v.palette, paletteLocked: true }))} />))}</div>
              <Field label="Modèle"><div className="chips">{Object.entries(TEMPLATES).map(([k, v]) => <button key={k} aria-pressed={design.template === k} className={`chip ${design.template === k ? 'is-active' : ''}`} onClick={() => set('template', k)}>{v}</button>)}</div></Field>
              <div className="section-title">Couleurs</div>
              <div className="chips" style={{ marginBottom: 10 }}>{Object.keys(palettes).map((k) => (
                <button key={k} aria-pressed={JSON.stringify(design.palette) === JSON.stringify(palettes[k])} className={`chip ${JSON.stringify(design.palette) === JSON.stringify(palettes[k]) ? 'is-active' : ''}`} onClick={() => setDesign((d) => ({ ...d, palette: palettes[k], paletteLocked: true }))}><span className="studio-pal">{['primary', 'secondary', 'accent'].map((x) => <i key={x} style={{ background: palettes[k][x] }} />)}</span>{PALETTE_LABELS[k] || k}</button>))}</div>
              <div className="brand-colors">{[['primary', 'Principale'], ['secondary', 'Fond clair'], ['accent', 'Accent'], ['text', 'Texte']].map(([k, l]) => (
                <label key={k} className="brand-color"><input type="color" value={design.palette[k]} onChange={(e) => setDesign((d) => ({ ...d, palette: { ...d.palette, [k]: e.target.value }, paletteLocked: true }))} /><span>{l}<small>{design.palette[k]}</small></span></label>))}</div>
              <div className="section-title">Polices</div>
              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Titres"><select className="select" value={design.fonts.heading} onChange={(e) => set('fonts', { ...design.fonts, heading: e.target.value })}>{brand?.has_font && <option value={BRAND_FONT}>Police de marque</option>}{FONTS.map((f) => <option key={f}>{f}</option>)}</select></Field>
                <Field label="Texte"><select className="select" value={design.fonts.body} onChange={(e) => set('fonts', { ...design.fonts, body: e.target.value })}>{FONTS.map((f) => <option key={f}>{f}</option>)}</select></Field>
              </div>
              <div className="section-title">Logo</div>
              {!brand?.has_logo && <p className="muted" style={{ fontSize: '.85rem', marginBottom: 8 }}>Sans logo, le nom « {renderAssets.brandName || 'de la boutique'} » est affiché. <button className="btn btn-sm btn-outline" onClick={() => setBrandOpen(true)}>Ajouter mon logo</button></p>}
              <label className="checkbox"><input type="checkbox" checked={design.logo.show !== false} onChange={(e) => set('logo', { ...design.logo, show: e.target.checked })} /><span>Afficher le logo</span></label>
              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Position"><select className="select" value={design.logo.position} onChange={(e) => set('logo', { ...design.logo, position: e.target.value })}>{Object.entries(LOGO_POSITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field label={`Taille (${Math.round((design.logo.size || 1) * 100)} %)`}><input type="range" min={0.5} max={1.8} step={0.05} value={design.logo.size || 1} onChange={(e) => set('logo', { ...design.logo, size: Number(e.target.value) })} /></Field>
              </div>
              <label className="checkbox"><input type="checkbox" checked={!!design.logo.plate} onChange={(e) => set('logo', { ...design.logo, plate: e.target.checked })} /><span>Fond blanc derrière le logo (lisibilité)</span></label>
              <div className="section-title">Produit</div>
              <label className={`checkbox ${!renderAssets.cutout ? 'is-disabled' : ''}`}><input type="checkbox" disabled={!renderAssets.cutout} checked={!!design.product.cutout && !!renderAssets.cutout} onChange={(e) => set('product', { ...design.product, cutout: e.target.checked })} /><span>Utiliser le produit détouré {!renderAssets.cutout && <button type="button" className="link-btn" onClick={() => setTab('background')}>(le détourer)</button>}</span></label>
              <Field label={`Taille (${Math.round(design.product.scale * 100)} %)`}><input type="range" min={0.5} max={1.4} step={0.02} value={design.product.scale} onChange={(e) => set('product', { ...design.product, scale: Number(e.target.value) })} /></Field>
              <div className="grid grid-2" style={{ gap: 12 }}>
                <Field label="Position horizontale"><input type="range" min={-0.4} max={0.4} step={0.01} value={design.product.x} onChange={(e) => set('product', { ...design.product, x: Number(e.target.value) })} /></Field>
                <Field label="Position verticale"><input type="range" min={-0.4} max={0.4} step={0.01} value={design.product.y} onChange={(e) => set('product', { ...design.product, y: Number(e.target.value) })} /></Field>
              </div>
              <label className="checkbox"><input type="checkbox" checked={design.product.shadow !== false} onChange={(e) => set('product', { ...design.product, shadow: e.target.checked })} /><span>Ombre portée</span></label>
            </div>)}

          {tab === 'background' && (
            <div className="studio-pane">
              <div className="section-title" style={{ marginTop: 0 }}>1. Détourer le produit</div>
              {renderAssets.cutout || project.has_cutout ? (
                <div className="row" style={{ justifyContent: 'space-between' }}><span className="badge badge-success"><Icon name="check" size={12} /> Produit détouré</span>
                  <button className="btn btn-sm btn-outline" onClick={removeCutout}>Retirer le détourage</button></div>
              ) : <>
                <p className="muted" style={{ fontSize: '.85rem', marginBottom: 8 }}>Le produit est découpé de sa photo pour être posé sur un nouveau fond. Gratuit et illimité, la photo ne quitte pas votre appareil. La première fois, l'outil se télécharge (100 à 225 Mo) puis reste en mémoire.</p>
                <button className="btn btn-secondary" disabled={!!cut && cut.stage !== 'error'} onClick={runCutout}><Icon name="scissors" />Détourer le produit</button>
              </>}
              {cut && cut.stage !== 'error' && <div className="studio-progress">
                <span className="spinner" /> {cut.stage === 'download' ? `Téléchargement de l'outil de détourage… ${cut.total ? Math.round((cut.loaded / cut.total) * 100) : 0} %` : cut.stage === 'run' ? 'Détourage en cours…' : cut.stage === 'upload' ? 'Enregistrement…' : cut.retry ? 'Nouvel essai, un peu plus lent…' : 'Préparation de l\'outil de détourage…'}
                {cut.stage === 'download' && <progress max={cut.total || 1} value={cut.loaded || 0} />}</div>}
              {cut?.stage === 'error' && <div className="alert alert-danger" style={{ marginTop: 8 }}><Icon name="alert" /><div>Détourage impossible : {cut.message}</div></div>}

              <div className="section-title">2. Type de fond</div>
              {needsCutout && <div className="alert alert-info" style={{ marginBottom: 10 }}><Icon name="info" /><div>Ce fond s'affiche autour du produit détouré : sans détourage, la photo d'origine le recouvre.
                {!cut && <> <button type="button" className="btn btn-sm btn-secondary" onClick={runCutout}><Icon name="scissors" />Détourer maintenant</button></>}</div></div>}
              <div className="chips">{[['photo', 'Photo floutée'], ['color', 'Couleur'], ['gradient', 'Dégradé'], ['ai', 'Fond IA']].map(([k, l]) => (
                <button key={k} className={`chip ${design.background.mode === k ? 'is-active' : ''}`} disabled={k === 'ai' && !bgAssets.some((a) => a.status === 'completed')}
                  onClick={() => set('background', { ...design.background, mode: k, assetId: k === 'ai' ? (design.background.assetId || bgAssets.find((a) => a.status === 'completed')?.id) : design.background.assetId })}>{l}</button>))}</div>
              {design.background.mode === 'color' && <label className="brand-color" style={{ marginTop: 10 }}><input type="color" value={design.background.color || design.palette.secondary} onChange={(e) => set('background', { ...design.background, color: e.target.value })} /><span>Couleur du fond</span></label>}
              {design.background.mode === 'ai' && <Field label={`Flou d'arrière-plan (${design.background.blur || 0})`}><input type="range" min={0} max={24} step={1} value={design.background.blur || 0} onChange={(e) => set('background', { ...design.background, blur: Number(e.target.value) })} /></Field>}

              <div className="section-title">3. Fonds créés par IA</div>
              {image && !image.configured && <p className="muted small">La création de fonds par IA n'est pas activée sur votre LOOKIA.</p>}
              <Chips items={c?.background_prompts} active={bgPrompt} onPick={setBgPrompt} />
              <textarea className="textarea" rows={2} maxLength={600} value={bgPrompt} onChange={(e) => setBgPrompt(e.target.value)} placeholder="Décrivez le décor, ex. boutique lumineuse avec podium en marbre (les descriptions en anglais donnent souvent de meilleurs résultats)" aria-label="Description du fond" />
              <div className="row" style={{ marginTop: 8, gap: 8 }}>
                <button className="btn btn-sm btn-primary" disabled={busy === 'bg' || !image?.configured || (!bgPrompt && !c?.background_prompts?.length)} onClick={() => generateBg(bgPrompt, 1)}><Icon name="sparkles" size={14} />Créer un fond</button>
                <button className="btn btn-sm btn-outline" disabled={busy === 'bg' || !image?.configured || (!bgPrompt && !c?.background_prompts?.length)} onClick={() => generateBg(bgPrompt, 3)}>3 variantes</button>
              </div>
              <div className="studio-bg-grid">{bgAssets.map((a) => {
                const [col, lab] = BG_STATE[a.status] || ['primary', a.status]
                const img = assets.backgrounds[a.id]
                const active = design.background.mode === 'ai' && design.background.assetId === a.id
                return (
                  <div key={a.id} className={`studio-bg ${active ? 'is-active' : ''}`}>
                    <button type="button" className="studio-bg-img" disabled={!img} aria-pressed={active} onClick={() => set('background', { ...design.background, mode: 'ai', assetId: a.id })} aria-label={`Utiliser le fond « ${(a.prompt || '').split(',')[0]} »`}>
                      {img ? <BitmapThumb bitmap={img} /> : <span className={a.status === 'failed' ? '' : 'spinner'} />}</button>
                    <span className={`badge badge-${col}`}>{lab}</span>
                    {a.message && <small className="muted" title={a.message}>{a.message}</small>}
                    <div className="row" style={{ gap: 4 }}>
                      {a.status === 'failed' && <button className="icon-btn" onClick={() => bgAction(a, 'retry')} aria-label="Relancer"><Icon name="refresh" size={14} /></button>}
                      <button className="icon-btn" onClick={() => bgAction(a, 'delete')} aria-label="Supprimer ce fond"><Icon name="trash" size={14} /></button>
                    </div>
                  </div>)
              })}</div>
            </div>)}
        </aside>
      </div>

      {brandOpen && <BrandKitModal brand={brand} onClose={() => setBrandOpen(false)} onSaved={() => { setBrandOpen(false); config.reload() }} />}
      {publication && <Composer publication={publication} preset={{ product_id: project.product_id }} onClose={() => { setPublication(null); load().catch(() => {}) }}
        onSaved={(p) => { setPublication(null); load().catch(() => {}); if (p) navigate(`/reseaux-sociaux/publications?tab=${tabFor(p.status)}`) }} />}
      {askRegen && <Confirm title="Nouveaux textes" danger={false} label="Remplacer les textes" onClose={() => setAskRegen(false)}
        message="Les titres et textes des visuels, ainsi que la légende et les hashtags, seront remplacés par de nouvelles propositions. Le design (modèle, couleurs, logo) est conservé."
        onConfirm={() => generateCopy()} />}
      <button type="button" className="btn btn-secondary studio-preview-fab" onClick={() => document.querySelector('.studio-stage')?.scrollIntoView({ behavior: 'smooth' })}><Icon name="eye" />Aperçu</button>
    </>
  )
}

function BitmapThumb({ bitmap }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current; const s = 120 / bitmap.width
    c.width = 120; c.height = Math.round(bitmap.height * s)
    c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height)
  }, [bitmap])
  return <canvas ref={ref} />
}
