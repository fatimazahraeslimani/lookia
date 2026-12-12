import { useState } from 'react'
import api, { errorMessage } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import Icon from '../../components/ui/Icon'
import { EMPTY, Field, Modal, ModalCancel, money, useCurrency, useFetch } from '../../components/ui'

/** Formulaire commun vente / achat : sélection de produits, calcul du total. */
export default function OrderForm({ kind, onClose, onSaved }) {
  const isSale = kind === 'sale'
  const notify = useToast()
  const cur = useCurrency()
  const products = useFetch('/products', { per_page: 100, sort: 'name' }).data?.data || []
  const parties = useFetch(isSale ? '/customers' : '/suppliers').data || []
  const [party, setParty] = useState('')
  const [items, setItems] = useState([{ product_id: '', quantity: 1, price: '' }])
  const [extra, setExtra] = useState({ status: 'paid', receive_now: true, notes: '' })
  const [busy, setBusy] = useState(false)

  const prod = (id) => products.find((p) => String(p.id) === String(id))
  const priceOf = (it) => it.price !== '' ? Number(it.price) : Number((isSale ? prod(it.product_id)?.sale_price : prod(it.product_id)?.purchase_price) || 0)
  const total = items.reduce((s, it) => s + (it.product_id ? priceOf(it) * Number(it.quantity || 0) : 0), 0)
  const setIt = (i, k, v) => setItems(items.map((x, j) => (j === i ? { ...x, [k]: v, ...(k === 'product_id' ? { price: '' } : {}) } : x)))

  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    const lines = items.filter((i) => i.product_id).map((i) => ({ product_id: i.product_id, quantity: Number(i.quantity), [isSale ? 'unit_price' : 'unit_cost']: priceOf(i) }))
    try {
      const body = isSale ? { customer_id: party || null, status: extra.status, notes: extra.notes, items: lines }
        : { supplier_id: party || null, receive_now: extra.receive_now, notes: extra.notes, items: lines }
      const { data } = await api.post(isSale ? '/sales' : '/purchases', body)
      notify(isSale ? `Vente ${data.reference} enregistrée. Stock mis à jour.` : `Achat ${data.reference} enregistré.`); onSaved(data)
    } catch (err) { notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }

  return (
    <Modal title={isSale ? 'Nouvelle vente' : 'Nouvel achat'} size="lg" onClose={onClose}
      footer={<><span className="till-foot-total"><span>Total</span><strong>{money(total, cur)}</strong></span>
        <ModalCancel /><button className="btn btn-primary" form="oform" disabled={busy || !items.some((i) => i.product_id)}>{busy ? 'Enregistrement…' : 'Enregistrer l\'achat'}</button></>}>
      <form id="oform" onSubmit={submit}>
        <div className="form-grid">
          <Field label={isSale ? 'Client' : 'Fournisseur'}><select className="select" value={party} onChange={(e) => setParty(e.target.value)}>
            <option value="">{isSale ? 'Cliente de passage' : 'Aucun'}</option>{parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          {isSale ? <Field label="Statut du paiement"><select className="select" value={extra.status} onChange={(e) => setExtra({ ...extra, status: e.target.value })}><option value="paid">Payée</option><option value="pending">En attente</option></select></Field>
            : <Field label="Réception"><label className="checkbox"><input type="checkbox" checked={extra.receive_now} onChange={(e) => setExtra({ ...extra, receive_now: e.target.checked })} />Marchandise déjà reçue : ajouter au stock maintenant</label></Field>}
        </div>
        <div className="table-wrap" style={{ marginBottom: 12 }}><table className="table">
          <thead><tr><th>Produit</th><th style={{ width: 100 }}>Qté</th><th style={{ width: 140 }}>{isSale ? 'Prix unitaire' : 'Coût unitaire'}</th><th className="num">Total</th><th /></tr></thead>
          <tbody>{items.map((it, i) => { const p = prod(it.product_id); return (
            <tr key={i}>
              <td><select className="select" aria-label={`Produit, ligne ${i + 1}`} required value={it.product_id} onChange={(e) => setIt(i, 'product_id', e.target.value)}>
                <option value="">Choisir un produit…</option>{products.map((x) => <option key={x.id} value={x.id} disabled={isSale && x.quantity <= 0}>{x.name} ({x.sku}), stock {x.quantity}</option>)}</select>
                {isSale && p && Number(it.quantity) > p.quantity && <small className="field-error">Stock insuffisant ({p.quantity} disponible)</small>}</td>
              <td><input className="input" aria-label={`Quantité, ligne ${i + 1}`} type="number" inputMode="numeric" min="1" required value={it.quantity} onChange={(e) => setIt(i, 'quantity', e.target.value)} /></td>
              <td><input className="input" aria-label={`Coût unitaire, ligne ${i + 1}`} type="number" inputMode="decimal" step="0.01" min="0" placeholder={p ? String(isSale ? p.sale_price : p.purchase_price) : ''} value={it.price} onChange={(e) => setIt(i, 'price', e.target.value)} /></td>
              <td className="num">{it.product_id ? money(priceOf(it) * Number(it.quantity || 0), cur) : EMPTY}</td>
              <td><button type="button" className="icon-btn" disabled={items.length === 1} onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Retirer cette ligne"><Icon name="trash" size={16} /></button></td>
            </tr>) })}</tbody></table></div>
        <button type="button" className="btn btn-sm btn-outline" onClick={() => setItems([...items, { product_id: '', quantity: 1, price: '' }])}><Icon name="plus" />Ajouter une ligne</button>
        <Field label="Notes" className="full"><textarea className="textarea" style={{ marginTop: 12 }} value={extra.notes} onChange={(e) => setExtra({ ...extra, notes: e.target.value })} /></Field>
      </form>
    </Modal>
  )
}
