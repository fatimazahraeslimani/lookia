import { useEffect, useState } from 'react'
import api, { errorMessage, fieldErrors, toFormData } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { FONTS } from './engine/fonts'
import Icon from '../../components/ui/Icon'
import { AuthImage, Field, Modal } from '../../components/ui'

const TONES = ['Élégant', 'Premium', 'Fun & coloré', 'Streetwear', 'Minimaliste', 'Bohème', 'Sportif', 'Chaleureux']
const LANGS = { fr: 'Français', en: 'Anglais', ar: 'Arabe', darija: 'Darija (latin)' }
const COLOR_KEYS = { primary: 'Principale', secondary: 'Fond clair', accent: 'Accent', text: 'Texte' }

/** Identité de marque : tout est optionnel (l'IA et l'image complètent ce qui manque). */
export default function BrandKitModal({ brand, onClose, onSaved }) {
  const notify = useToast()
  const [f, setF] = useState({
    brand_name: brand?.brand_name || '', handle: brand?.handle || '', tone: brand?.tone || '', language: brand?.language || 'fr',
    heading_font: brand?.heading_font || '', body_font: brand?.body_font || '', colors: brand?.colors || {},
  })
  const [logo, setLogo] = useState(null)
  const [font, setFont] = useState(null)
  const [remove, setRemove] = useState({ logo: false, font: false })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const logoUrl = logo ? URL.createObjectURL(logo) : null
  useEffect(() => () => { if (logoUrl) URL.revokeObjectURL(logoUrl) }, [logoUrl])

  const setColor = (k, v) => setF({ ...f, colors: { ...f.colors, [k]: v } })
  const clearColor = (k) => { const c = { ...f.colors }; delete c[k]; setF({ ...f, colors: c }) }

  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({})
    try {
      const body = { ...f, colors: Object.keys(f.colors).length ? f.colors : '', logo, font, remove_logo: remove.logo, remove_font: remove.font }
      const { data } = await api.post('/studio/brand', toFormData(body))
      notify('Identité de marque enregistrée.'); onSaved(data)
    } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }

  return (
    <Modal title="Identité de marque" size="lg" onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Annuler</button>
      <button className="btn btn-primary" form="brandf" disabled={busy}><Icon name="save" />{busy ? 'Enregistrement…' : 'Enregistrer'}</button></>}>
      <p className="muted" style={{ marginBottom: 16 }}>Tout est facultatif : sans logo ni couleurs, LOOKIA utilise le nom de votre boutique et les couleurs détectées dans vos photos.</p>
      <form id="brandf" onSubmit={save} className="grid grid-2" style={{ alignItems: 'start' }}>
        <div>
          <Field label="Nom de la marque" error={errors.brand_name}><input className="input" maxLength={120} value={f.brand_name} onChange={(e) => setF({ ...f, brand_name: e.target.value })} placeholder="ex. Maison Lina" /></Field>
          <Field label="Compte Instagram" error={errors.handle}><input className="input" maxLength={60} value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value })} placeholder="@votreboutique" /></Field>
          <Field label="Ton de communication">
            <select className="select" value={f.tone} onChange={(e) => setF({ ...f, tone: e.target.value })}><option value="">Automatique</option>{TONES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Langue des textes"><select className="select" value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <div className="grid grid-2" style={{ gap: 12 }}>
            <Field label="Police des titres"><select className="select" value={f.heading_font} onChange={(e) => setF({ ...f, heading_font: e.target.value })}><option value="">Automatique</option>{FONTS.map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Police du texte"><select className="select" value={f.body_font} onChange={(e) => setF({ ...f, body_font: e.target.value })}><option value="">Automatique</option>{FONTS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          </div>
          <Field label="Police de marque (optionnel)" hint="Fichier woff2, woff, ttf ou otf, utilisé pour les titres." error={errors.font}>
            <label className="upload-zone" style={{ padding: 14 }}><Icon name="type" />{font ? font.name : brand?.has_font && !remove.font ? 'Police importée ✓ (remplacer)' : 'Importer une police'}
              <input type="file" accept=".woff2,.woff,.ttf,.otf" onChange={(e) => setFont(e.target.files[0] || null)} /></label>
            {brand?.has_font && !font && <label className="checkbox"><input type="checkbox" checked={remove.font} onChange={(e) => setRemove({ ...remove, font: e.target.checked })} /><span>Supprimer la police importée</span></label>}
          </Field>
        </div>
        <div>
          <Field label="Logo" hint="PNG transparent conseillé. Le fichier est conservé tel quel et n'est jamais déformé." error={errors.logo}>
            <label className="upload-zone brand-logo-zone">
              {logoUrl ? <img src={logoUrl} alt="" /> : brand?.has_logo && !remove.logo ? <AuthImage src="/studio/brand/logo" alt="Logo" /> : <><Icon name="upload" />Importer le logo</>}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { setLogo(e.target.files[0] || null); setRemove({ ...remove, logo: false }) }} /></label>
            {brand?.has_logo && !logo && <label className="checkbox"><input type="checkbox" checked={remove.logo} onChange={(e) => setRemove({ ...remove, logo: e.target.checked })} /><span>Supprimer le logo</span></label>}
          </Field>
          <Field label="Couleurs de marque" hint="Laissez vide pour des couleurs automatiques." error={errors['colors.primary']}>
            <div className="brand-colors">{Object.entries(COLOR_KEYS).map(([k, label]) => (
              <div key={k} className="brand-color">
                <input type="color" value={f.colors[k] || '#cccccc'} onChange={(e) => setColor(k, e.target.value)} aria-label={label} />
                <span>{label}<small>{f.colors[k] || 'auto'}</small></span>
                {f.colors[k] && <button type="button" className="icon-btn" onClick={() => clearColor(k)} aria-label={`Couleur ${label} automatique`}><Icon name="x" size={14} /></button>}
              </div>))}
            </div>
          </Field>
        </div>
      </form>
    </Modal>
  )
}
