import { useEffect, useMemo, useState } from 'react'
import api, { errorMessage, fieldErrors, toFormData } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import Icon from '../../components/ui/Icon'
import { Field, Modal, ModalCancel, MoneyInput, money, useCurrency, useFetch } from '../../components/ui'

const EMPTY = { sku: '', name: '', description: '', category_id: '', supplier_id: '', purchase_price: '', sale_price: '', quantity: 0, min_threshold: 5, variants: [] }
const VARIANT = [['size', 'Taille'], ['color', 'Couleur'], ['model', 'Modèle'], ['sku', 'Référence']]

export default function ProductForm({ product, onClose, onSaved }) {
  const notify = useToast()
  const [f, setF] = useState(product ? { ...EMPTY, ...product, category_id: product.category_id || '', supplier_id: product.supplier_id || '', variants: product.variants || [] } : EMPTY)
  const [files, setFiles] = useState([])
  const cur = useCurrency()
  const previews = useMemo(() => files.map((x) => URL.createObjectURL(x)), [files])
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews])
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const cats = useFetch('/categories').data || []
  const sups = useFetch('/suppliers').data || []
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({})
    const payload = { ...f, images: files, category_id: f.category_id || null, supplier_id: f.supplier_id || null,
      variants: f.variants.map(({ size, color, model, sku, quantity }) => ({ size: size || '', color: color || '', model: model || '', sku: sku || '', quantity: quantity || 0 })) }
    if (product) delete payload.quantity
    ;['id', 'merchant_id', 'category', 'supplier', 'images_list', 'mainImage', 'main_image', 'movements', 'stock_status', 'image_url', 'created_at', 'updated_at', 'is_archived'].forEach((k) => delete payload[k])
    try {
      const fd = toFormData(payload)
      if (!f.variants.length) fd.append('variants', '')
      if (product) fd.append('_method', 'PUT')
      const { data } = await api.post(product ? `/products/${product.id}` : '/products', fd)
      notify(product ? 'Produit modifié.' : 'Produit ajouté.'); onSaved(data)
    } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }

  const setVar = (i, k, v) => setF({ ...f, variants: f.variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)) })

  const margin = Number(f.sale_price || 0) - Number(f.purchase_price || 0)
  const addFiles = (list) => setFiles([...files, ...list].slice(0, 8))

  return (
    <Modal title={product ? 'Modifier le produit' : 'Nouveau produit'} onClose={onClose} size="lg"
      footer={<><ModalCancel /><button className="btn btn-primary" form="pform" disabled={busy}>{busy ? 'Enregistrement…' : product ? 'Enregistrer' : 'Ajouter le produit'}</button></>}>
      <form id="pform" onSubmit={submit} className="form-sections">
        <fieldset><legend>Le produit</legend>
          <div className="form-grid">
            <Field label="Nom *" error={errors.name}><input className="input" required autoFocus={!product} value={f.name} onChange={set('name')} placeholder="Ex. Robe fluide en lin" /></Field>
            <Field label="Référence *" error={errors.sku} hint="Code unique de l'article, lu par la douchette en caisse."><input className="input" required value={f.sku} onChange={set('sku')} placeholder="Ex. ROB-012" /></Field>
            <Field label="Catégorie" error={errors.category_id}><select className="select" value={f.category_id} onChange={set('category_id')}><option value="">Aucune</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Fournisseur" error={errors.supplier_id}><select className="select" value={f.supplier_id} onChange={set('supplier_id')}><option value="">Aucun</option>{sups.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Description" className="full" error={errors.description}><textarea className="textarea" rows={3} value={f.description || ''} onChange={set('description')} placeholder="Matière, coupe, conseils d'entretien…" /></Field>
          </div></fieldset>

        <fieldset><legend>Prix et stock</legend>
          <div className="form-grid">
            <Field label="Prix d'achat *" error={errors.purchase_price}><MoneyInput currency={cur} required value={f.purchase_price} onChange={set('purchase_price')} /></Field>
            <Field label="Prix de vente *" error={errors.sale_price} hint={f.sale_price && f.purchase_price ? `Marge : ${money(margin, cur)} par pièce` : undefined}><MoneyInput currency={cur} required value={f.sale_price} onChange={set('sale_price')} /></Field>
            {!product && <Field label="Quantité de départ" error={errors.quantity} hint="Enregistrée comme une entrée de stock."><input className="input" type="number" inputMode="numeric" min="0" value={f.quantity} onChange={set('quantity')} /></Field>}
            <Field label="M'alerter à partir de *" error={errors.min_threshold} hint="Le produit passe en « stock faible » à cette quantité."><input className="input" type="number" inputMode="numeric" min="0" required value={f.min_threshold} onChange={set('min_threshold')} /></Field>
          </div></fieldset>

        <fieldset><legend>Photos</legend>
          <Field error={errors.images || Object.entries(errors).find(([k]) => k.startsWith('images.'))?.[1]} hint="JPG, PNG ou WebP, 5 Mo maximum par photo. La première devient la photo principale.">
            <div className="photo-grid">
              {product?.images?.map((img) => <figure key={img.id} className="photo"><img src={img.url} alt="Photo déjà enregistrée" /></figure>)}
              {previews.map((src, i) => (
                <figure key={src} className="photo"><img src={src} alt={`Nouvelle photo ${i + 1}`} /><figcaption>Nouvelle</figcaption>
                  <button type="button" className="photo-del" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Retirer cette photo"><Icon name="x" size={16} /></button></figure>))}
              <label className="photo photo-add"><Icon name="upload" /><span>Ajouter</span>
                <input type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Ajouter des photos" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} /></label>
            </div>
          </Field></fieldset>

        <fieldset><legend>Tailles et couleurs <span className="muted">(facultatif)</span></legend>
          {f.variants.map((v, i) => (
            <div key={i} className="variant">
              {VARIANT.map(([k, l]) => <Field key={k} label={l}><input className="input" value={v[k] || ''} onChange={(e) => setVar(i, k, e.target.value)} /></Field>)}
              <Field label="Quantité"><input className="input" type="number" inputMode="numeric" min="0" value={v.quantity ?? 0} onChange={(e) => setVar(i, 'quantity', e.target.value)} /></Field>
              <button type="button" className="icon-btn" onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })} aria-label="Retirer cette variante"><Icon name="trash" size={16} /></button>
            </div>))}
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setF({ ...f, variants: [...f.variants, { size: '', color: '', model: '', sku: '', quantity: 0 }] })}><Icon name="plus" />Ajouter une taille ou une couleur</button>
          {f.variants.length > 0 && <p className="field-hint">Quantités indicatives : une vente met à jour le stock total du produit.</p>}
        </fieldset>
      </form>
    </Modal>
  )
}
