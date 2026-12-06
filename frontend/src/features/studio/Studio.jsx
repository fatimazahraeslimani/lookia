import { Bookmark, Heart, MessageCircle, Send } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import api, { errorMessage, fieldErrors, toFormData } from '../../api/client'
import BrandKitModal from './BrandKitModal'
import Icon from '../../components/ui/Icon'
import { EMPTY, AuthImage, Confirm, Empty, Field, fmtDate, Pagination, Segmented, Spinner, useFetch } from '../../components/ui'
import BrandLogo from '../../components/ui/BrandLogo'
import { STATUS_LABEL, tabFor } from '../social/social'
import { useToast } from '../../context/ToastContext'
import { slug } from './engine/assets'
import { downloadExports, FORMATS } from './formats'
import './studio.css'

const LANGS = { fr: 'Français', en: 'Anglais', ar: 'Arabe', darija: 'Darija (latin)' }


const SOURCE_TABS = [['product', 'Produits'], ['tryon', 'Essayages IA'], ['upload', 'Importer']]

function SourcePicker({ value, onChange, sources, localUrl, pickedLabel }) {
  const [tab, setTab] = useState(value.source_type)
  const [over, setOver] = useState(false)
  const pick = (patch) => onChange({ ...value, image: null, generated_image_id: null, product_id: null, ...patch })
  const drop = (e) => {
    e.preventDefault(); setOver(false)
    const file = [...(e.dataTransfer.files || [])].find((x) => /^image\/(jpeg|png|webp)$/.test(x.type))
    if (file) pick({ source_type: 'upload', image: file })
  }

  return (
    <div>
      <div className="card-title">
        <h2><span className="step-n">1</span>Image du produit</h2>
        <Segmented label="Source de l'image" value={tab} onChange={setTab} options={SOURCE_TABS} />
      </div>
      {tab === 'upload' && (
        <label className={`upload-zone studio-drop ${over ? 'is-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
          {localUrl ? <img src={localUrl} alt="Aperçu de l'image importée" /> : <><Icon name="upload" size={22} /><strong>Glissez une photo ou parcourez</strong><small className="muted">JPG, PNG ou WebP · 300 px minimum</small></>}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files[0] && pick({ source_type: 'upload', image: e.target.files[0] })} />
        </label>)}
      {tab === 'tryon' && (!sources ? <Spinner /> : sources.tryon.length ? (
        <div className="pick-grid">{sources.tryon.map((g) => (
          <button type="button" key={g.id} aria-pressed={value.source_type === 'tryon' && value.generated_image_id === g.id} className={`pick ${value.source_type === 'tryon' && value.generated_image_id === g.id ? 'is-selected' : ''}`} onClick={() => pick({ source_type: 'tryon', generated_image_id: g.id })}>
            <img src={g.result_url} alt="" /><span className="pick-label">{g.product?.name || `Essayage #${g.id}`}</span></button>))}</div>
      ) : <Empty icon="shirt" title="Aucun essayage terminé" action={<Link to="/essayage-virtuel" className="btn btn-secondary btn-sm">Ouvrir l'essayage</Link>}>Les résultats renvoyés par le service d'essayage apparaissent ici.</Empty>)}
      {tab === 'product' && (!sources ? <Spinner /> : sources.products.length ? (
        <div className="pick-grid">{sources.products.map((p) => (
          <button type="button" key={p.id} aria-pressed={value.source_type === 'product' && value.product_id === p.id} className={`pick ${value.source_type === 'product' && value.product_id === p.id ? 'is-selected' : ''}`} onClick={() => pick({ source_type: 'product', product_id: p.id })}>
            <img src={p.image_url} alt="" /><span className="pick-label">{p.name}</span></button>))}</div>
      ) : <Empty icon="box" title="Aucun produit avec photo" action={<Link to="/produits" className="btn btn-secondary btn-sm">Produits</Link>}>Ajoutez une photo à un produit pour l'utiliser ici.</Empty>)}
      {pickedLabel && <p className="studio-picked"><Icon name="check" size={14} />Image retenue : <strong>{pickedLabel}</strong></p>}
    </div>
  )
}

/* Generic social-feed icons (outline) for the preview chrome */
const FEED = { strokeWidth: 1.8, size: 22, 'aria-hidden': true }

/**
 * Live preview of the selected image in the chosen format, with the brand frame.
 * It shows only what the user picked or typed: the final design and caption are produced
 * by the AI after « Créer avec l'IA » (in the editor).
 */
function StudioPreview({ src, format, brand, name, price, slides }) {
  const handle = brand?.handle || (brand?.brand_name ? slug(brand.brand_name).replace(/-/g, '.') : 'votre.boutique')
  const accent = brand?.colors?.accent || brand?.colors?.primary || '#b5532f'
  const initial = (brand?.brand_name || 'L').slice(0, 1).toUpperCase()
  if (!src) {
    return <div className="sp-empty"><Icon name="image" size={26} /><strong>Aperçu</strong><span className="muted">Choisissez une image pour voir votre {FORMATS[format].label.toLowerCase()} prendre forme.</span></div>
  }
  const overlay = (name || price) && (
    <span className="sp-overlay">
      <span className="sp-title">{brand?.brand_name && <small>{brand.brand_name}</small>}{name && <b>{name}</b>}</span>
      {price && <span className="sp-price" style={{ background: accent }}>{price}</span>}
    </span>)

  if (format === 'story') {
    return (
      <div className="sp-story">
        <img src={src} alt="Image sélectionnée" />
        <span className="sp-story-shade" aria-hidden="true" />
        <span className="sp-story-bars" aria-hidden="true"><i className="is-on" /><i /><i /></span>
        <span className="sp-story-head"><span className="sp-avatar">{initial}</span><b>{handle}</b></span>
        {overlay}
        <span className="sp-story-foot" aria-hidden="true"><span>Envoyer un message</span><Heart {...FEED} /></span>
      </div>)
  }
  return (
    <div className={`sp-post ${format === 'square' ? 'is-square' : ''}`}>
      <div className="sp-head"><span className="sp-avatar">{initial}</span><span><b>{handle}</b>{brand?.brand_name && <small>{brand.brand_name}</small>}</span><Icon name="more" size={18} /></div>
      <div className="sp-media">
        <img src={src} alt="Image sélectionnée" />
        {overlay && <span className="sp-shade" aria-hidden="true" />}
        {overlay}
        {format === 'carousel' && <span className="sp-count">1/{slides}</span>}
      </div>
      {format === 'carousel' && <div className="sp-dots" aria-hidden="true">{Array.from({ length: Math.min(slides, 8) }, (_, i) => <i key={i} className={i === 0 ? 'is-on' : ''} />)}</div>}
      <div className="sp-actions" aria-hidden="true">
        <Heart {...FEED} /><MessageCircle {...FEED} /><Send {...FEED} /><span style={{ flex: 1 }} /><Bookmark {...FEED} />
      </div>
      <div className="sp-caption"><i /><i /><small>Légende et hashtags : rédigés par l'IA après « Créer avec l'IA ».</small></div>
    </div>)
}

/** État d'une création : publication liée (programmée, publiée, à traiter) sinon prête ou brouillon. */
function ProjectState({ p }) {
  if (p.publication) {
    const [c, l] = STATUS_LABEL[p.publication.status] || ['primary', p.publication.status]
    return <span className={`badge badge-${c} studio-item-state`}>{l}</span>
  }
  return p.status === 'ready' ? <span className="badge badge-success studio-item-state">Prête</span> : <span className="badge badge-neutral studio-item-state">Brouillon</span>
}

export default function Studio() {
  const notify = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const config = useFetch('/studio/config')
  const sources = useFetch('/studio/sources').data
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState('')
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('')
  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1) }, 300); return () => clearTimeout(t) }, [q])
  const history = useFetch('/studio/projects', { page, format: filter || undefined, q: dq || undefined })
  const [brandOpen, setBrandOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null)
  const fromGen = Number(params.get('generation')) || null
  const [f, setF] = useState({ source_type: fromGen ? 'tryon' : 'product', image: null, generated_image_id: fromGen, product_id: null, format: 'post',
    brief: { language: '', product_name: '', price: '', offer: '', audience: '', tone: '', cta: '', notes: '', slides_count: 5 } })
  // Essayage ouvert depuis l'essayage IA (même ancien) ; s'il n'existe plus, retour au choix d'un produit
  const [genDetail, setGenDetail] = useState(null)
  useEffect(() => {
    if (!fromGen) return undefined
    const run = { alive: true }
    api.get(`/tryon/generations/${fromGen}`).then((r) => run.alive && setGenDetail(r.data)).catch(() => {
      if (!run.alive) return
      setF((x) => (x.generated_image_id === fromGen ? { ...x, source_type: 'product', generated_image_id: null } : x))
      notify('Cet essayage n\'existe plus : choisissez une autre image.', 'info')
    })
    return () => { run.alive = false }
  }, [fromGen]) // eslint-disable-line react-hooks/exhaustive-deps
  const brand = config.data?.brand
  const ready = (f.source_type === 'upload' && f.image) || (f.source_type === 'tryon' && f.generated_image_id) || (f.source_type === 'product' && f.product_id)
  const setBrief = (k, v) => setF({ ...f, brief: { ...f.brief, [k]: v } })

  const localUrl = useMemo(() => (f.image ? URL.createObjectURL(f.image) : null), [f.image])
  useEffect(() => () => { if (localUrl) URL.revokeObjectURL(localUrl) }, [localUrl])
  const pickedProduct = f.source_type === 'product' ? sources?.products.find((p) => p.id === f.product_id) : null
  const pickedTryon = f.source_type === 'tryon' ? (sources?.tryon.find((g) => g.id === f.generated_image_id) || (genDetail?.id === f.generated_image_id ? genDetail : null)) : null
  const shownSources = sources && genDetail && !sources.tryon.some((g) => g.id === genDetail.id) ? { ...sources, tryon: [genDetail, ...sources.tryon] } : sources
  const pickedLabel = f.source_type === 'upload' ? f.image?.name : pickedProduct?.name || (pickedTryon ? (pickedTryon.product?.name || `Essayage #${pickedTryon.id}`) : null)
  const previewSrc = f.source_type === 'upload' ? localUrl : pickedProduct?.image_url || pickedTryon?.result_url || null
  const previewName = f.brief.product_name || pickedProduct?.name || pickedTryon?.product?.name || ''

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({})
    try {
      const brief = { ...f.brief, language: f.brief.language || brand?.language || 'fr' }
      if (f.format !== 'carousel') delete brief.slides_count
      const { data } = await api.post('/studio/projects', toFormData({ ...f, brief }))
      navigate(`/reseaux-sociaux/studio/${data.id}`, { state: { auto: true } })
    } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }
  const duplicate = async (p) => { try { const { data } = await api.post(`/studio/projects/${p.id}/duplicate`); notify('Copie créée.'); navigate(`/reseaux-sociaux/studio/${data.id}`) } catch (err) { notify(errorMessage(err), 'error') } }
  const download = async (p) => {
    try { const { data } = await api.get(`/studio/projects/${p.id}`); if (!data.media.exports.length) { notify('Ouvrez ce visuel et cliquez sur « Télécharger » ou « Publier » pour l\'enregistrer d\'abord.', 'error'); return } await downloadExports(data) } catch (err) { notify(errorMessage(err), 'error') }
  }

  const image = config.data?.image

  return (
    <>
      <div className="hub-subhead">
        <div><h2>Créer un visuel</h2><p className="muted">Post, carré, story ou carrousel à partir d'un produit ou d'un essayage, prêt pour Instagram, Facebook et TikTok.</p></div>
        <button className="btn btn-outline" onClick={() => setBrandOpen(true)}>
          <span className="studio-swatches" aria-hidden="true">{['primary', 'accent', 'secondary'].map((k) => <i key={k} style={{ background: brand?.colors?.[k] || 'var(--surface-3)' }} />)}</span>
          Ma marque</button>
      </div>

      {config.error && <div className="alert alert-danger" style={{ marginBottom: 16 }}><Icon name="alert" /><div>Le Studio n'a pas pu se charger. <button className="btn btn-sm btn-outline" onClick={config.reload}>Réessayer</button></div></div>}
      {config.data && !image.configured && (
        <p className="muted small studio-note" style={{ marginBottom: 12 }}><Icon name="info" size={14} /> Les fonds créés par IA ne sont pas activés sur votre LOOKIA : vous pouvez utiliser la photo floutée, une couleur ou un dégradé.</p>)}

      <div className="studio-home">
        <form className="stack" onSubmit={create} style={{ gap: 12, minWidth: 0 }}>
          <section className="card">
            <SourcePicker key={f.source_type} value={f} onChange={setF} sources={shownSources} localUrl={localUrl} pickedLabel={pickedLabel} />
            {errors.image && <span className="field-error">{errors.image}</span>}
          </section>

          <section className="card">
            <div className="card-title"><h2><span className="step-n">2</span>Format</h2></div>
            <div className="studio-formats" role="radiogroup" aria-label="Format">{Object.entries(FORMATS).map(([k, v]) => (
              <button type="button" key={k} role="radio" aria-checked={f.format === k} className={`option ${f.format === k ? 'is-active' : ''}`} onClick={() => setF({ ...f, format: k })}>
                <span className={`studio-format-shape shape-${k}`} aria-hidden="true" /><span><strong>{v.label}</strong><small>{v.ratio} · {v.hint}</small></span></button>))}</div>
            {f.format === 'carousel' && (
              <label className="studio-slides">Nombre de diapositives
                <input className="input" type="number" min={3} max={8} value={f.brief.slides_count} onChange={(e) => setBrief('slides_count', Math.max(3, Math.min(8, Number(e.target.value) || 3)))} /></label>)}
          </section>

          <section className="card">
            <div className="card-title"><div><h2><span className="step-n">3</span>Informations</h2><p>Facultatives : l'IA complète le reste</p></div></div>
            <div className="form-grid">
              <Field label="Nom du produit"><input className="input" maxLength={120} value={f.brief.product_name} onChange={(e) => setBrief('product_name', e.target.value)} placeholder={pickedProduct?.name || 'Auto (produit ou image)'} /></Field>
              <Field label="Prix"><input className="input" maxLength={40} value={f.brief.price} onChange={(e) => setBrief('price', e.target.value)} placeholder="ex. 499 DH" /></Field>
              <Field label="Offre / promotion" hint="Jamais inventée par l'IA si vide."><input className="input" maxLength={160} value={f.brief.offer} onChange={(e) => setBrief('offer', e.target.value)} placeholder="ex. -20 % ce week-end" /></Field>
              <Field label="Public cible"><input className="input" maxLength={160} value={f.brief.audience} onChange={(e) => setBrief('audience', e.target.value)} placeholder="ex. femmes 20-35 ans, Casablanca" /></Field>
              <Field label="Appel à l'action souhaité"><input className="input" maxLength={60} value={f.brief.cta} onChange={(e) => setBrief('cta', e.target.value)} placeholder="ex. Commandez en DM" /></Field>
              <Field label="Langue"><select className="select" value={f.brief.language} onChange={(e) => setBrief('language', e.target.value)}><option value="">{`Marque (${LANGS[brand?.language || 'fr']})`}</option>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              <Field label="Notes" className="full"><textarea className="textarea" rows={2} maxLength={600} value={f.brief.notes} onChange={(e) => setBrief('notes', e.target.value)} placeholder="Matière, occasion, style de la campagne…" /></Field>
            </div>
            <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
              <small className="muted">{config.data ? <>{Math.max(0, config.data.daily_limit - config.data.used_today)} créations IA restantes aujourd'hui</> : '…'}</small>
              <span className="row" style={{ gap: 8 }}>{!ready && <small className="muted">Choisissez d'abord une image</small>}
                <button className="btn btn-primary btn-lg" disabled={!ready || busy}><Icon name="sparkles" />{busy ? 'Préparation…' : 'Créer avec l\'IA'}</button></span>
            </div>
          </section>
        </form>

        <div className="stack studio-side" style={{ gap: 12, minWidth: 0 }}>
          <section className="card">
            <div className="card-title"><div><h2>Aperçu</h2><p>Votre image dans le cadre {FORMATS[f.format].label.toLowerCase()}</p></div><span className="muted" style={{ fontSize: '.78rem' }}>{FORMATS[f.format].ratio}</span></div>
            <StudioPreview src={previewSrc} format={f.format} brand={brand} name={previewName} price={f.brief.price} slides={f.brief.slides_count} />
          </section>

          <section className="card studio-brand-card">
            <div className="card-title"><h2>Votre marque</h2><button type="button" className="card-link" style={{ border: 0, background: 'none', cursor: 'pointer', font: 'inherit' }} onClick={() => setBrandOpen(true)}>Modifier</button></div>
            {!config.data ? <Spinner /> : <>
              <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
                <div className="studio-brand-logo">{brand?.has_logo ? <AuthImage src="/studio/brand/logo" alt="Logo" /> : <span>{(brand?.brand_name || 'Logo').slice(0, 1)}</span>}</div>
                <div style={{ minWidth: 0 }}><strong className="truncate">{brand?.brand_name || config.data?.shop_name || 'Nom de la boutique'}</strong>{brand?.handle && <small className="muted">@{brand.handle}</small>}</div>
              </div>
              <div className="studio-colors">{['primary', 'secondary', 'accent', 'text'].map((k) => (
                <span key={k}><i className="swatch" style={{ background: brand?.colors?.[k] || 'var(--surface-3)' }} /><small>{brand?.colors?.[k] || EMPTY}</small></span>))}</div>
              <p className="muted" style={{ fontSize: '.82rem' }}>{brand?.colors ? 'Couleurs de marque appliquées.' : 'Couleurs détectées automatiquement dans chaque photo.'} {brand?.heading_font && `Titres : ${brand.heading_font}.`}</p>
            </>}
          </section>
        </div>
      </div>

      <div className="page-head" style={{ marginTop: 28, marginBottom: 14 }}>
        <div><h2 style={{ fontSize: '1.05rem' }}>Mes créations</h2><p className="muted">Modifiez, dupliquez, téléchargez ou publiez vos visuels.</p></div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="search"><Icon name="search" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une création…" aria-label="Rechercher une création" /></div>
          <Segmented label="Filtrer par format" value={filter} onChange={(k) => { setFilter(k); setPage(1) }} options={[['', 'Tous'], ...Object.entries(FORMATS).map(([k, v]) => [k, v.label])]} />
        </div>
      </div>
      {history.error && !history.data ? <div className="card"><Empty icon="alert" title="Chargement impossible" action={<button className="btn btn-primary" onClick={history.reload}>Réessayer</button>} /></div>
        : history.loading && !history.data ? <Spinner /> : !history.data?.data.length ? (
        <div className="card">{dq || filter
          ? <Empty icon="search" title="Aucune création ne correspond" action={<button className="btn btn-outline" onClick={() => { setQ(''); setFilter('') }}>Effacer les filtres</button>} />
          : <Empty icon="studio" title="Aucune création pour l'instant">Choisissez une image ci-dessus et cliquez sur « Créer avec l'IA ».</Empty>}</div>
      ) : <>
        <div className="studio-history">{history.data.data.map((p) => (
          <article key={p.id} className="studio-item">
            <Link to={`/reseaux-sociaux/studio/${p.id}`} className={`studio-item-img ratio-${p.format}`}>
              {p.preview_url ? <img src={`${p.preview_url}?v=${new Date(p.updated_at).getTime()}`} alt="" loading="lazy" /> : <AuthImage src={`/studio/projects/${p.id}/media/source`} alt="" />}
              <ProjectState p={p} />
              <span className="studio-item-kind">{FORMATS[p.format].label}{p.format === 'carousel' && p.exports_count ? ` · ${p.exports_count}` : ''}</span>
            </Link>
            <div className="studio-item-body">
              <strong className="truncate" title={p.title}>{p.title}</strong>
              <small className="muted">Modifié le {fmtDate(p.updated_at, true)}</small>
              {p.publication && <Link className="small studio-item-pub" to={`/reseaux-sociaux/publications?tab=${tabFor(p.publication.status)}`}>
                {p.publication.platforms?.map((x) => <BrandLogo key={x} name={x} size={12} />)} Voir la publication</Link>}
              <div className="row studio-item-actions">
                <Link className="btn btn-sm btn-primary" to={`/reseaux-sociaux/studio/${p.id}`}><Icon name="edit" size={14} />Ouvrir</Link>
                <button className="btn btn-sm btn-outline" onClick={() => duplicate(p)}><Icon name="duplicate" size={14} />Dupliquer</button>
                {p.exports_count > 0 && <button className="btn btn-sm btn-outline" onClick={() => download(p)}><Icon name="download" size={14} />Télécharger</button>}
                <button className="btn btn-sm btn-ghost-danger" onClick={() => setConfirm(p)} aria-label={`Supprimer ${p.title}`}><Icon name="trash" size={14} /></button>
              </div>
            </div>
          </article>))}</div>
        <Pagination meta={history.data} onPage={setPage} />
      </>}

      {brandOpen && <BrandKitModal brand={brand} onClose={() => setBrandOpen(false)} onSaved={() => { setBrandOpen(false); config.reload() }} />}
      {confirm && <Confirm message={`Supprimer « ${confirm.title} » et ses visuels ?`} label="Supprimer" onClose={() => setConfirm(null)}
        onConfirm={async () => {
          await api.delete(`/studio/projects/${confirm.id}`); notify('Création supprimée.')
          if (history.data?.data.length === 1 && page > 1) setPage(page - 1); else history.reload()
        }} />}
    </>
  )
}
