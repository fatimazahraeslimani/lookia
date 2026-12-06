import { useState } from 'react'
import api, { errorMessage, fieldErrors } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { Field, Modal, useFetch } from '../../components/ui'

export default function MovementForm({ product, onClose, onSaved }) {
  const notify = useToast()
  const products = useFetch('/products', { per_page: 100 }, [product]).data?.data || []
  const [f, setF] = useState({ product_id: product?.id || '', type: 'in', quantity: '', reason: '' })
  const [errors, setErrors] = useState({})
  const current = product || products.find((p) => String(p.id) === String(f.product_id))
  const submit = async (e) => {
    e.preventDefault(); setErrors({})
    try { await api.post('/stock/movements', f); notify('Mouvement enregistré, stock mis à jour.'); onSaved() } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') }
  }
  return (
    <Modal title="Mouvement de stock" onClose={onClose} footer={<><button className="btn btn-outline" onClick={onClose}>Annuler</button><button className="btn btn-primary" form="mform">Valider</button></>}>
      <form id="mform" onSubmit={submit}>
        {!product && <Field label="Produit *" error={errors.product_id}><select className="select" required value={f.product_id} onChange={(e) => setF({ ...f, product_id: e.target.value })}>
          <option value="">Choisir…</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) · stock {p.quantity}</option>)}</select></Field>}
        <Field label="Type d'opération *"><div className="chips">{[['in', 'Entrée'], ['out', 'Sortie'], ['return', 'Retour'], ['adjustment', 'Correction d\'inventaire']].map(([v, l]) => (
          <button type="button" key={v} className={`chip ${f.type === v ? 'is-active' : ''}`} onClick={() => setF({ ...f, type: v })}>{l}</button>))}</div></Field>
        <Field label={f.type === 'adjustment' ? 'Quantité réelle comptée *' : 'Quantité *'} error={errors.quantity}
          hint={current ? `Stock actuel : ${current.quantity}` : undefined}>
          <input className="input" type="number" min={f.type === 'adjustment' ? 0 : 1} required value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
        <Field label="Motif"><input className="input" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Ex : réception, casse, inventaire mensuel…" /></Field>
      </form>
    </Modal>
  )
}
