import { useState } from 'react'
import api, { errorMessage, fieldErrors } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { Field, Modal, ModalCancel, SearchInput, useFetch } from '../../components/ui'

const TYPES = [['in', 'Entrée', 'Marchandise reçue'], ['out', 'Sortie', 'Casse, perte, don'], ['return', 'Retour', 'Pièce rendue'], ['adjustment', 'Correction', 'Après un comptage']]

export default function MovementForm({ product, onClose, onSaved }) {
  const notify = useToast()
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState(null)
  const products = useFetch(product ? null : '/products', { per_page: 100, sort: 'name', q: q || undefined }).data?.data || []
  const [f, setF] = useState({ product_id: product?.id || '', type: 'in', quantity: '', reason: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const current = product || picked
  const n = Number(f.quantity || 0)
  const after = current && f.quantity !== '' ? { in: current.quantity + n, return: current.quantity + n, out: current.quantity - n, adjustment: n }[f.type] : null
  const submit = async (e) => {
    e.preventDefault(); setErrors({}); setBusy(true)
    try { await api.post('/stock/movements', f); notify('Mouvement enregistré, stock mis à jour.'); onSaved() } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }
  const options = picked && !products.some((p) => p.id === picked.id) ? [picked, ...products] : products
  return (
    <Modal title="Mouvement de stock" onClose={onClose} footer={<><ModalCancel /><button className="btn btn-primary" form="mform" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></>}>
      {!product && <div className="field"><SearchInput value={q} onChange={setQ} placeholder="Filtrer par nom ou référence…" label="Filtrer les produits" /></div>}
      <form id="mform" onSubmit={submit}>
        {product ? <p className="form-subject"><strong>{product.name}</strong> <span className="muted">Réf. {product.sku}</span></p>
          : <Field label="Produit *" error={errors.product_id}><select className="select" required value={f.product_id} onChange={(e) => { setF({ ...f, product_id: e.target.value }); setPicked(options.find((p) => String(p.id) === e.target.value) || null) }}>
            <option value="">Choisir un produit…</option>{options.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}), stock {p.quantity}</option>)}</select></Field>}
        <Field label="Type de mouvement *"><div className="options options-2" role="radiogroup" aria-label="Type de mouvement">{TYPES.map(([v, l, hint]) => (
          <button type="button" key={v} role="radio" aria-checked={f.type === v} className={`option ${f.type === v ? 'is-active' : ''}`} onClick={() => setF({ ...f, type: v })}><span className="option-radio" /><span><strong>{l}</strong><small>{hint}</small></span></button>))}</div></Field>
        <Field label={f.type === 'adjustment' ? 'Quantité comptée en boutique *' : 'Quantité *'} error={errors.quantity}
          hint={current ? `Stock actuel : ${current.quantity}${after !== null ? ` → après : ${after}` : ''}` : undefined}>
          <input className="input" type="number" inputMode="numeric" min={f.type === 'adjustment' ? 0 : 1} required value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
        <Field label="Motif (facultatif)"><input className="input" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Ex. réception, casse, inventaire du mois…" /></Field>
      </form>
    </Modal>
  )
}
