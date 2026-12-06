import { useState } from 'react'
import api, { errorMessage, fieldErrors, toFormData } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import Icon from '../../components/ui/Icon'
import { Field, Modal, useFetch } from '../../components/ui'

const EMPTY = { sku: '', name: '', description: '', category_id: '', supplier_id: '', purchase_price: '', sale_price: '', quantity: 0, min_threshold: 5, variants: [] }

export default function ProductForm({ product, onClose, onSaved }) {
  const notify = useToast()
  const [f, setF] = useState(product ? { ...EMPTY, ...product, category_id: product.category_id || '', supplier_id: product.supplier_id || '', variants: product.variants || [] } : EMPTY)
  const [files, setFiles] = useState([])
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

  return (
    <Modal title={product ? 'Modifier le produit' : 'Nouveau produit'} onClose={onClose} size="lg"
      footer={<><button className="btn btn-outline" onClick={onClose}>Annuler</button><button className="btn btn-primary" form="pform" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></>}>
      <form id="pform" onSubmit={submit}>
        <div className="form-grid">
          <Field label="Nom *" error={errors.name}><input className="input" required value={f.name} onChange={set('name')} /></Field>
          <Field label="Référence SKU *" error={errors.sku}><input className="input" required value={f.sku} onChange={set('sku')} /></Field>
          <Field label="Catégorie" error={errors.category_id}><select className="select" value={f.category_id} onChange={set('category_id')}><option value="">Aucune</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Fournisseur" error={errors.supplier_id}><select className="select" value={f.supplier_id} onChange={set('supplier_id')}><option value="">Aucun</option>{sups.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Prix d'achat *" error={errors.purchase_price}><input className="input" type="number" step="0.01" min="0" required value={f.purchase_price} onChange={set('purchase_price')} /></Field>
          <Field label="Prix de vente *" error={errors.sale_price}><input className="input" type="number" step="0.01" min="0" required value={f.sale_price} onChange={set('sale_price')} /></Field>
          {!product && <Field label="Quantité initiale" error={errors.quantity} hint="Enregistrée comme mouvement d'entrée."><input className="input" type="number" min="0" value={f.quantity} onChange={set('quantity')} /></Field>}
          <Field label="Seuil minimal *" error={errors.min_threshold} hint="Alerte « stock faible » sous ce seuil."><input className="input" type="number" min="0" required value={f.min_threshold} onChange={set('min_threshold')} /></Field>
          <Field label="Description" className="full" error={errors.description}><textarea className="textarea" value={f.description || ''} onChange={set('description')} /></Field>
          <Field label="Photos (JPG, PNG, WEBP · 5 Mo max)" className="full" error={errors.images || Object.entries(errors).find(([k]) => k.startsWith('images.'))?.[1]}>
            <label className="upload-zone"><Icon name="upload" />{files.length ? `${files.length} fichier(s) sélectionné(s)` : 'Cliquez pour ajouter une ou plusieurs photos'}
              <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => setFiles([...e.target.files])} /></label>
          </Field>
        </div>
        <div className="row" style={{ justifyContent: 'space-between', margin: '8px 0' }}>
          <h3>Variantes (taille, couleur, modèle)</h3>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setF({ ...f, variants: [...f.variants, { size: '', color: '', model: '', sku: '', quantity: 0 }] })}><Icon name="plus" />Variante</button>
        </div>
        {f.variants.map((v, i) => (
          <div key={i} className="row" style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
            {['size', 'color', 'model', 'sku'].map((k) => <input key={k} className="input" placeholder={{ size: 'Taille', color: 'Couleur', model: 'Modèle', sku: 'SKU' }[k]} value={v[k] || ''} onChange={(e) => setVar(i, k, e.target.value)} />)}
            <input className="input" type="number" min="0" style={{ maxWidth: 90 }} placeholder="Qté" value={v.quantity ?? 0} onChange={(e) => setVar(i, 'quantity', e.target.value)} />
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })} aria-label="Retirer"><Icon name="trash" /></button>
          </div>))}
        {!f.variants.length && <p className="muted" style={{ fontSize: '.85rem' }}>Aucune variante.</p>}
      </form>
    </Modal>
  )
}
