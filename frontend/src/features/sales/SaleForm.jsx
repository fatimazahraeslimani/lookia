import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { errorMessage, fieldErrors } from '../../api/client'
import Icon from '../../components/ui/Icon'
import { Field, Modal, ModalCancel, Thumb, money, useCurrency } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { METHODS, buildPayments, totals } from './till'

function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value)
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t) }, [value, ms])
  return v
}

const EMPTY_PAY = { mode: 'full', method: 'cash', cashReceived: '', rows: [{ method: 'cash', amount: '' }, { method: 'card', amount: '' }], deposit: '', depositMethod: 'cash' }

/**
 * Caisse : recherche ou scan des articles, cliente (avec création rapide), remise, paiement
 * (un moyen, plusieurs moyens, ou à crédit avec acompte) et calcul de la monnaie à rendre.
 */
export default function SaleForm({ onClose, onSaved, initialCustomerId = null }) {
  const notify = useToast()
  const cur = useCurrency()
  const navigate = useNavigate()
  const searchRef = useRef(null)

  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const [found, setFound] = useState({ q: null, items: [] }) // résultats et recherche à laquelle ils répondent
  const results = found.items
  const searching = found.q !== dq
  const [lines, setLines] = useState([])
  const [customer, setCustomer] = useState(null)
  const [cq, setCq] = useState('')
  const dcq = useDebounced(cq)
  const [customers, setCustomers] = useState([])
  const [newCustomer, setNewCustomer] = useState(null) // { name, phone } while typing
  const [discount, setDiscount] = useState({ type: null, value: '' })
  const [pay, setPay] = useState(EMPTY_PAY)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState({})
  const [done, setDone] = useState(null)

  // Recherche produits (nom ou référence) : 8 résultats, mis à jour pendant la frappe
  useEffect(() => {
    let alive = true
    api.get('/products', { params: { q: dq || undefined, per_page: 8, sort: 'name' } })
      .then((r) => alive && setFound({ q: dq, items: r.data.data || [] }))
      .catch(() => alive && setFound({ q: dq, items: [] }))
    return () => { alive = false }
  }, [dq])
  useEffect(() => {
    if (!dcq) return undefined
    let alive = true
    api.get('/customers', { params: { q: dcq } }).then((r) => alive && setCustomers((r.data || []).slice(0, 6))).catch(() => {})
    return () => { alive = false }
  }, [dcq])
  useEffect(() => {
    if (!initialCustomerId) return
    api.get(`/customers/${initialCustomerId}`).then((r) => setCustomer(r.data)).catch(() => {})
  }, [initialCustomerId])

  const sums = useMemo(() => totals(lines, discount.type, discount.value), [lines, discount])
  const payment = useMemo(() => buildPayments(pay, sums.total), [pay, sums.total])
  const due = Math.max(0, Math.round((sums.total - payment.paid) * 100) / 100)
  const credit = Number(customer?.credit_balance || 0)
  const shortages = lines.filter((l) => l.quantity > l.stock)

  const addProduct = (p) => {
    setErrors({})
    setLines((ls) => {
      const i = ls.findIndex((l) => l.product_id === p.id)
      if (i >= 0) return ls.map((l, j) => (j === i ? { ...l, quantity: l.quantity + 1 } : l))
      return [...ls, { product_id: p.id, name: p.name, sku: p.sku, stock: p.quantity, price: Number(p.sale_price), quantity: 1, image_url: p.image_url }]
    })
    setQ('')
    searchRef.current?.focus()
  }
  // Entrée (ou lecteur de codes-barres) : référence exacte d'abord, sinon premier résultat
  const onSearchKey = async (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const term = q.trim()
    if (!term) return
    try {
      const { data } = await api.get('/products', { params: { exact_sku: term, per_page: 1 } })
      if (data.data?.[0]) return addProduct(data.data[0])
    } catch { /* recherche normale ci-dessous */ }
    if (results[0]) addProduct(results[0])
    else notify(`Aucun article pour « ${term} ».`, 'error')
  }
  const setLine = (i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const setRow = (i, patch) => setPay((p) => ({ ...p, rows: p.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }))

  const createCustomer = async () => {
    if (!newCustomer?.name?.trim()) return setErrors({ customer: 'Indiquez le nom de la cliente.' })
    try {
      const { data } = await api.post('/customers', { name: newCustomer.name.trim(), phone: newCustomer.phone || null })
      setCustomer({ ...data, credit_balance: 0, balance_due: 0 }); setNewCustomer(null); setCq(''); setErrors({})
      notify(`Cliente « ${data.name} » ajoutée.`)
    } catch (err) { setErrors({ customer: errorMessage(err) }) }
  }

  const check = () => {
    if (!lines.length) return { items: 'Ajoutez au moins un article.' }
    if (shortages.length) return { items: `Stock insuffisant : ${shortages.map((l) => `${l.name} (${l.stock} dispo)`).join(', ')}.` }
    if (pay.mode === 'full' && pay.method === 'cash' && pay.cashReceived !== '' && Number(pay.cashReceived) < sums.total) return { cash_received: 'Le montant reçu est inférieur au total.' }
    if (pay.mode === 'full' && pay.method === 'credit' && credit < sums.total) return { payments: `Avoir insuffisant (${money(credit, cur)}). Utilisez « Plusieurs moyens ».` }
    if (payment.payments.some((p) => p.method === 'credit') && !customer) return { payments: 'Le paiement par avoir nécessite une cliente.' }
    if (due > 0 && !customer) return { customer: 'Une vente avec un reste à payer doit être rattachée à une cliente.' }
    return null
  }

  const submit = async (e) => {
    e.preventDefault()
    const problem = check()
    if (problem) { setErrors(problem); return }
    setBusy(true); setErrors({})
    const cashTendered = pay.mode === 'full' ? (pay.method === 'cash' && pay.cashReceived !== '' ? Number(pay.cashReceived) : null)
      : pay.mode === 'split' ? pay.rows.filter((r) => r.method === 'cash').reduce((s, r) => s + Number(r.amount || 0), 0) || null : null
    try {
      const { data } = await api.post('/sales', {
        customer_id: customer?.id || null, notes: notes || null,
        items: lines.map((l) => ({ product_id: l.product_id, quantity: Number(l.quantity), unit_price: Number(l.price) })),
        discount_type: discount.type, discount_value: discount.type ? Number(discount.value || 0) : 0,
        payments: payment.payments, cash_received: cashTendered,
      })
      setDone(data)
      onSaved?.(data)
    } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }
  const restart = () => {
    setDone(null); setLines([]); setCustomer(null); setDiscount({ type: null, value: '' }); setPay(EMPTY_PAY); setNotes(''); setErrors({})
    setTimeout(() => searchRef.current?.focus(), 50)
  }

  if (done) {
    return (
      <Modal title="Vente enregistrée" size="xl" onClose={onClose}
        footer={<><ModalCancel>Fermer</ModalCancel>
          <button type="button" className="btn btn-outline" onClick={() => navigate(`/ventes/${done.id}`)}><Icon name="receipt" />Voir la vente</button>
          <button type="button" className="btn btn-primary" onClick={restart}><Icon name="plus" />Nouvelle vente</button></>}>
        <div className="till-done">
          <span className="till-done-icon"><Icon name="done" size={34} /></span>
          <h3>{done.reference}</h3>
          <dl className="till-done-grid">
            <dt>Total</dt><dd>{money(done.total_amount, cur)}</dd>
            <dt>Encaissé</dt><dd>{money(done.paid_amount, cur)}</dd>
            {done.change_given > 0 && <><dt>Monnaie rendue</dt><dd className="till-change">{money(done.change_given, cur)}</dd></>}
            {done.balance_due > 0 && <><dt>Reste à payer</dt><dd className="till-due">{money(done.balance_due, cur)}</dd></>}
          </dl>
          <p className="muted">Stock mis à jour{done.customer ? ` · cliente : ${done.customer.name}` : ''}.</p>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title="Caisse · nouvelle vente" size="xl" onClose={onClose} dirty={lines.length > 0}
      footer={<>
        <div className="till-foot-total"><span>Total</span><strong>{money(sums.total, cur)}</strong></div>
        <ModalCancel />
        <button className="btn btn-primary btn-lg" form="till" disabled={busy || !lines.length}>
          <Icon name="check" />{busy ? 'Enregistrement…' : due > 0 ? `Valider (reste ${money(due, cur)})` : 'Encaisser et valider'}</button>
      </>}>
      <form id="till" className="till" onSubmit={submit} noValidate>
        {/* Articles */}
        <section className="till-cart" aria-label="Articles">
          <label className="till-search">
            <Icon name="scan" />
            <input ref={searchRef} className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onSearchKey}
              placeholder="Nom, référence ou code-barres…" aria-label="Rechercher ou scanner un article" />
          </label>
          <div className="till-results" role="list">
            {results.map((p) => (
              <button type="button" role="listitem" key={p.id} className="till-result" onClick={() => addProduct(p)} disabled={p.quantity <= 0}>
                <Thumb src={p.image_url} alt="" size="sm" />
                <span><strong>{p.name}</strong><small>{p.sku} · {p.quantity > 0 ? `${p.quantity} en stock` : 'rupture'}</small></span>
                <b>{money(p.sale_price, cur)}</b>
              </button>))}
            {!results.length && <p className="muted till-hint">{searching ? 'Recherche…' : 'Aucun article trouvé.'}</p>}
          </div>

          {lines.length === 0 ? <p className="till-empty"><Icon name="cart" size={22} />Touchez un article ou scannez son code-barres pour l'ajouter.</p> : (
            <ul className="till-lines">
              {lines.map((l, i) => (
                <li key={l.product_id} className={`till-line ${l.quantity > l.stock ? 'is-short' : ''}`}>
                  <span className="till-line-name"><strong>{l.name}</strong><small>{l.sku}{l.quantity > l.stock ? ` · seulement ${l.stock} en stock` : ''}</small></span>
                  <span className="qty-stepper">
                    <button type="button" onClick={() => (l.quantity > 1 ? setLine(i, { quantity: l.quantity - 1 }) : setLines(lines.filter((_, j) => j !== i)))} aria-label="Moins"><Icon name={l.quantity > 1 ? 'minus' : 'trash'} size={15} /></button>
                    <input type="number" inputMode="numeric" min="1" value={l.quantity} onChange={(e) => setLine(i, { quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })} aria-label={`Quantité ${l.name}`} />
                    <button type="button" onClick={() => setLine(i, { quantity: l.quantity + 1 })} aria-label="Plus"><Icon name="plus" size={15} /></button>
                  </span>
                  <input className="input till-price" type="number" inputMode="decimal" step="0.01" min="0" value={l.price}
                    onChange={(e) => setLine(i, { price: e.target.value === '' ? 0 : Number(e.target.value) })} aria-label={`Prix unitaire ${l.name}`} />
                  <b className="till-line-total">{money(l.price * l.quantity, cur)}</b>
                </li>))}
            </ul>)}
          {errors.items && <p className="field-error">{errors.items}</p>}
        </section>

        {/* Cliente, remise, paiement */}
        <section className="till-side" aria-label="Paiement">
          <div className="till-block">
            <div className="till-block-head"><h4>Cliente</h4>
              {!customer && !newCustomer && <button type="button" className="btn btn-sm btn-secondary" onClick={() => setNewCustomer({ name: cq, phone: '' })}><Icon name="userplus" />Nouvelle</button>}</div>
            {customer ? (
              <div className="till-customer">
                <span><strong>{customer.name}</strong><small>{customer.phone || 'Sans téléphone'}</small>
                  {(Number(customer.balance_due) > 0 || credit > 0) && <small className="till-customer-meta">
                    {Number(customer.balance_due) > 0 && <span className="badge badge-warning">Doit {money(customer.balance_due, cur)}</span>}
                    {credit > 0 && <span className="badge badge-success">Avoir {money(credit, cur)}</span>}</small>}</span>
                <button type="button" className="btn btn-sm btn-outline" onClick={() => setCustomer(null)}>Changer</button>
              </div>
            ) : newCustomer ? (
              <div className="till-new-customer">
                <input className="input" placeholder="Nom de la cliente" value={newCustomer.name} onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} autoFocus />
                <input className="input" type="tel" inputMode="tel" placeholder="Téléphone (06…)" value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
                <div className="row"><button type="button" className="btn btn-sm btn-primary" onClick={createCustomer}>Ajouter</button><button type="button" className="btn btn-sm btn-outline" onClick={() => setNewCustomer(null)}>Annuler</button></div>
              </div>
            ) : (
              <div className="till-customer-search">
                <input className="input" placeholder="Client comptoir · ou rechercher (nom, téléphone)" value={cq} onChange={(e) => setCq(e.target.value)} aria-label="Rechercher une cliente" />
                {cq && <div className="till-customer-results">
                  {customers.map((c) => <button type="button" key={c.id} onClick={() => { setCustomer(c); setCq('') }}><strong>{c.name}</strong><small>{c.phone}</small></button>)}
                  {!customers.length && <small className="muted">Aucune cliente. Utilisez « Nouvelle ».</small>}
                </div>}
              </div>
            )}
            {errors.customer && <p className="field-error">{errors.customer}</p>}
          </div>

          <div className="till-block">
            <div className="till-block-head"><h4>Remise</h4>
              <div className="seg" role="radiogroup" aria-label="Type de remise">
                {[[null, 'Aucune'], ['percent', '%'], ['amount', cur]].map(([k, l]) => <button key={l} type="button" role="radio" aria-checked={discount.type === k} onClick={() => setDiscount({ type: k, value: k ? discount.value : '' })}>{l}</button>)}
              </div></div>
            {discount.type && <input className="input" type="number" inputMode="decimal" min="0" step="0.01" value={discount.value} placeholder={discount.type === 'percent' ? 'Ex. 10' : 'Ex. 50'}
              onChange={(e) => setDiscount({ ...discount, value: e.target.value })} aria-label="Valeur de la remise" />}
          </div>

          <div className="till-block">
            <div className="till-block-head"><h4>Paiement</h4></div>
            <div className="seg till-modes" role="radiogroup" aria-label="Mode de paiement">
              {[['full', 'Payé en totalité'], ['split', 'Plusieurs moyens'], ['credit', 'À crédit / acompte']].map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={pay.mode === k} onClick={() => setPay({ ...pay, mode: k })}>{l}</button>))}
            </div>
            {pay.mode === 'full' && <>
              <div className="pay-methods" role="radiogroup" aria-label="Moyen de paiement">
                {Object.entries(METHODS).filter(([k]) => k !== 'credit' || credit > 0).map(([k, m]) => (
                  <button key={k} type="button" role="radio" aria-checked={pay.method === k} className={`pay-method ${pay.method === k ? 'is-active' : ''}`} onClick={() => setPay({ ...pay, method: k })}>
                    <Icon name={m.icon} size={18} />{m.label}</button>))}
              </div>
              {pay.method === 'cash' && <Field label="Montant reçu (pour la monnaie)" error={errors.cash_received}>
                <input className="input" type="number" inputMode="decimal" min="0" step="0.01" value={pay.cashReceived} placeholder={String(sums.total)} onChange={(e) => setPay({ ...pay, cashReceived: e.target.value })} />
                <span className="quick-cash">{[50, 100, 200, 500].map((v) => <button key={v} type="button" className="chip" onClick={() => setPay({ ...pay, cashReceived: String(Math.ceil(sums.total / v) * v || v) })}>{money(Math.ceil(sums.total / v) * v || v, '').trim()}</button>)}</span>
              </Field>}
            </>}
            {pay.mode === 'split' && <div className="pay-rows">
              {pay.rows.map((r, i) => (
                <div key={i} className="pay-row">
                  <select className="select" value={r.method} onChange={(e) => setRow(i, { method: e.target.value })} aria-label="Moyen">
                    {Object.entries(METHODS).filter(([k]) => k !== 'credit' || credit > 0).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select>
                  <input className="input" type="number" inputMode="decimal" min="0" step="0.01" value={r.amount} onChange={(e) => setRow(i, { amount: e.target.value })} placeholder="Montant" aria-label="Montant" />
                  {pay.rows.length > 1 && <button type="button" className="icon-btn" onClick={() => setPay({ ...pay, rows: pay.rows.filter((_, j) => j !== i) })} aria-label="Retirer"><Icon name="x" size={15} /></button>}
                </div>))}
              {pay.rows.length < 4 && <button type="button" className="btn btn-sm btn-outline" onClick={() => setPay({ ...pay, rows: [...pay.rows, { method: 'transfer', amount: '' }] })}><Icon name="plus" />Autre moyen</button>}
            </div>}
            {pay.mode === 'credit' && <div className="pay-rows">
              <p className="field-hint">Le reste sera noté sur la fiche de la cliente et pourra être encaissé plus tard.</p>
              <div className="pay-row">
                <select className="select" value={pay.depositMethod} onChange={(e) => setPay({ ...pay, depositMethod: e.target.value })} aria-label="Moyen de l'acompte">
                  {Object.entries(METHODS).filter(([k]) => k !== 'credit' || credit > 0).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select>
                <input className="input" type="number" inputMode="decimal" min="0" step="0.01" value={pay.deposit} onChange={(e) => setPay({ ...pay, deposit: e.target.value })} placeholder="Acompte (facultatif)" aria-label="Acompte" />
              </div>
            </div>}
            {errors.payments && <p className="field-error">{errors.payments}</p>}
          </div>

          <dl className="till-summary">
            <dt>Sous-total</dt><dd>{money(sums.subtotal, cur)}</dd>
            {sums.discount > 0 && <><dt>Remise</dt><dd>− {money(sums.discount, cur)}</dd></>}
            <dt className="till-total">Total</dt><dd className="till-total">{money(sums.total, cur)}</dd>
            <dt>Encaissé</dt><dd>{money(payment.paid, cur)}</dd>
            {due > 0 && <><dt>Reste à payer</dt><dd className="till-due">{money(due, cur)}</dd></>}
            {payment.change > 0 && <><dt>Monnaie à rendre</dt><dd className="till-change">{money(payment.change, cur)}</dd></>}
          </dl>
          <textarea className="textarea" rows={2} placeholder="Note (facultatif)" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Note" />
        </section>
      </form>
    </Modal>
  )
}
