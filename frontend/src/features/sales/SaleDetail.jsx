import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import api, { errorMessage, fieldErrors } from '../../api/client'
import Icon from '../../components/ui/Icon'
import { BackLink, COUNTER, EMPTY, Empty, Field, Modal, ModalCancel, PageHead, Skeleton, StatusBadge, fmtDate, money, useCurrency, useFetch } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { METHODS, methodLabel, refundFor, returnValue, whatsappLink } from './till'

const REFUNDS = ['cash', 'card', 'transfer', 'credit']

/** Encaisser tout ou partie du reste à payer. */
function PaymentModal({ sale, onClose, onDone }) {
  const notify = useToast()
  const cur = useCurrency()
  const credit = Number(sale.customer?.credit_balance || 0)
  const [f, setF] = useState({ amount: String(sale.balance_due), method: 'cash', note: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({})
    try {
      const { data } = await api.post(`/sales/${sale.id}/payments`, { ...f, amount: Number(f.amount) })
      notify(`${money(Number(f.amount), cur)} encaissé.`); onDone(data)
    } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }
  return (
    <Modal title={`Encaisser · ${sale.reference}`} onClose={onClose} dirty={Number(f.amount) !== sale.balance_due || !!f.note}
      footer={<><ModalCancel /><button className="btn btn-primary" form="payf" disabled={busy}><Icon name="collect" />{busy ? 'Enregistrement…' : 'Encaisser'}</button></>}>
      <form id="payf" onSubmit={submit}>
        <p className="muted" style={{ marginBottom: 14 }}>Reste à payer : <strong>{money(sale.balance_due, cur)}</strong></p>
        <Field label="Montant" error={errors.amount}>
          <input className="input" type="number" inputMode="decimal" min="0.01" step="0.01" max={sale.balance_due} required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} autoFocus />
        </Field>
        <div className="pay-methods" role="radiogroup" aria-label="Moyen de paiement" style={{ marginBottom: 14 }}>
          {Object.entries(METHODS).filter(([k]) => k !== 'credit' || credit > 0).map(([k, m]) => (
            <button key={k} type="button" role="radio" aria-checked={f.method === k} className={`pay-method ${f.method === k ? 'is-active' : ''}`} onClick={() => setF({ ...f, method: k })}>
              <Icon name={m.icon} size={18} />{m.label}{k === 'credit' && ` (${money(credit, cur)})`}</button>))}
        </div>
        {errors.method && <p className="field-error">{errors.method}</p>}
        <Field label="Note (facultatif)"><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ex. 2e versement" /></Field>
      </form>
    </Modal>
  )
}

/** Retour ou échange : quantités par article, remboursement limité à ce qui a été payé en trop. */
function ReturnModal({ sale, onClose, onDone }) {
  const notify = useToast()
  const cur = useCurrency()
  const [qty, setQty] = useState({})
  const [method, setMethod] = useState(sale.customer ? 'credit' : 'cash')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const value = sale.details.reduce((s, d) => s + returnValue(sale, d, Number(qty[d.id] || 0)), 0)
  const refund = refundFor(sale, Math.round(value * 100) / 100)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({})
    try {
      const items = sale.details.map((d) => ({ sale_detail_id: d.id, quantity: Number(qty[d.id] || 0) })).filter((i) => i.quantity > 0)
      const { data } = await api.post(`/sales/${sale.id}/returns`, { items, refund_method: refund > 0 ? method : null, reason: reason || null })
      notify(`Retour ${data.return.reference} enregistré, articles remis en stock.`)
      onDone(data)
    } catch (err) { setErrors(fieldErrors(err)); notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }
  return (
    <Modal title={`Retour ou échange · ${sale.reference}`} size="lg" onClose={onClose} dirty={value > 0}
      footer={<><ModalCancel /><button className="btn btn-primary" form="retf" disabled={busy || value <= 0}><Icon name="undo" />{busy ? 'Enregistrement…' : 'Enregistrer le retour'}</button></>}>
      <form id="retf" onSubmit={submit}>
        <div className="table-wrap" style={{ marginBottom: 14 }}><table className="table">
          <thead><tr><th>Article</th><th className="num">Vendu</th><th className="num">Déjà rendu</th><th style={{ width: 120 }}>À rendre</th><th className="num">Valeur</th></tr></thead>
          <tbody>{sale.details.map((d) => { const left = d.quantity - d.returned_quantity; return (
            <tr key={d.id}><td>{d.product?.name} <small className="muted">{d.product?.sku}</small></td><td className="num">{d.quantity}</td><td className="num">{d.returned_quantity || EMPTY}</td>
              <td><input className="input" type="number" inputMode="numeric" min="0" max={left} disabled={!left} value={qty[d.id] || ''} placeholder="0"
                onChange={(e) => setQty({ ...qty, [d.id]: Math.min(left, Math.max(0, parseInt(e.target.value, 10) || 0)) })} aria-label={`Quantité rendue ${d.product?.name}`} /></td>
              <td className="num">{money(returnValue(sale, d, Number(qty[d.id] || 0)), cur)}</td></tr>) })}</tbody>
        </table></div>
        {errors.items && <p className="field-error">{errors.items}</p>}
        <dl className="till-summary">
          <dt>Valeur rendue{sale.discount_amount > 0 ? ' (remise incluse)' : ''}</dt><dd>{money(value, cur)}</dd>
          <dt className="till-total">À rembourser</dt><dd className="till-total">{money(refund, cur)}</dd>
        </dl>
        {value > 0 && refund < value && <p className="field-hint" style={{ marginBottom: 12 }}>Le reste de la valeur vient en déduction de ce que la cliente doit encore.</p>}
        {refund > 0 && <Field label="Rembourser par" error={errors.refund_method}>
          <div className="pay-methods" role="radiogroup" aria-label="Remboursement">
            {REFUNDS.filter((k) => k !== 'credit' || sale.customer).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={method === k} className={`pay-method ${method === k ? 'is-active' : ''}`} onClick={() => setMethod(k)}>
                <Icon name={METHODS[k].icon} size={18} />{k === 'credit' ? 'Avoir (échange)' : METHODS[k].label}</button>))}
          </div>
        </Field>}
        <Field label="Motif (facultatif)"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. taille trop petite, défaut…" /></Field>
      </form>
    </Modal>
  )
}

function CancelModal({ sale, onClose, onDone }) {
  const notify = useToast()
  const cur = useCurrency()
  const [method, setMethod] = useState('cash')
  const [busy, setBusy] = useState(false)
  const paidOther = sale.paid_amount - sale.payments.filter((p) => p.method === 'credit').reduce((s, p) => s + p.amount, 0)
  const submit = async () => {
    setBusy(true)
    try { const { data } = await api.post(`/sales/${sale.id}/cancel`, { refund_method: method }); notify('Vente annulée, stock restauré.'); onDone(data) }
    catch (err) { notify(errorMessage(err), 'error') } finally { setBusy(false) }
  }
  return (
    <Modal title="Annuler la vente" onClose={onClose}
      footer={<><ModalCancel>Garder la vente</ModalCancel><button className="btn btn-danger" onClick={submit} disabled={busy}>{busy ? 'Annulation…' : 'Annuler la vente'}</button></>}>
      <p>Les articles non encore rendus seront remis en stock.</p>
      {sale.paid_amount > 0 && <>
        <p style={{ margin: '12px 0' }}>Montant encaissé à rembourser : <strong>{money(sale.paid_amount, cur)}</strong>{paidOther < sale.paid_amount && ' (la part payée avec l\'avoir retourne sur l\'avoir)'}.</p>
        {paidOther > 0 && <div className="pay-methods" role="radiogroup" aria-label="Remboursement">
          {REFUNDS.filter((k) => k !== 'credit' || sale.customer).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={method === k} className={`pay-method ${method === k ? 'is-active' : ''}`} onClick={() => setMethod(k)}>
              <Icon name={METHODS[k].icon} size={18} />{k === 'credit' ? 'En avoir' : METHODS[k].label}</button>))}
        </div>}
      </>}
    </Modal>
  )
}

export default function SaleDetail() {
  const { id } = useParams()
  const cur = useCurrency()
  const navigate = useNavigate()
  const { data: s, setData, error } = useFetch(`/sales/${id}`)
  const [modal, setModal] = useState(null)
  const [lastReturn, setLastReturn] = useState(null)
  if (error) return <><PageHead title="Vente introuvable" /><div className="card"><Empty icon="search" title="Impossible d'afficher cette vente" action={<Link to="/ventes" className="btn btn-outline">Retour aux ventes</Link>}>Elle a peut-être été supprimée, ou la connexion a été interrompue.</Empty></div></>
  if (!s) return <Skeleton kind="page" rows={3} />
  const active = s.status !== 'cancelled'
  const canReturn = active && s.details.some((d) => d.quantity > d.returned_quantity)
  const wa = whatsappLink(s.customer?.phone, s.balance_due > 0 ? `Bonjour ${s.customer?.name}, petit rappel : il reste ${money(s.balance_due, cur)} à régler pour votre achat ${s.reference}. Merci !` : '')
  return (
    <>
      <BackLink to="/ventes">Ventes</BackLink>
      <PageHead title={`Vente ${s.reference}`} subtitle={`${fmtDate(s.sale_date, true)} · par ${s.author?.name || EMPTY}`}>
        {active && <button type="button" className="btn btn-ghost" onClick={() => setModal('cancel')}>Annuler la vente</button>}
        <button type="button" className="btn btn-outline" onClick={() => window.print()}><Icon name="receipt" />Imprimer</button>
        {canReturn && <button type="button" className="btn btn-outline" onClick={() => setModal('return')}><Icon name="undo" />Retour ou échange</button>}
        {active && s.balance_due > 0 && <button type="button" className="btn btn-primary" onClick={() => setModal('pay')}><Icon name="collect" />Encaisser {money(s.balance_due, cur)}</button>}
      </PageHead>

      {lastReturn?.refund_method === 'credit' && s.customer && (
        <div className="alert alert-success" style={{ marginBottom: 14 }}><Icon name="done" />
          <div>Avoir de <strong>{money(lastReturn.refund_amount, cur)}</strong> ajouté pour {s.customer.name}.{' '}
            <button type="button" className="btn btn-sm btn-primary" style={{ marginLeft: 8 }} onClick={() => navigate(`/ventes?new=1&customer=${s.customer.id}`)}>Échange : nouvelle vente</button></div></div>)}

      <div className="sale-grid">
        <div className="card">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
            <div><div className="muted">Cliente</div><strong>{s.customer?.name || COUNTER}</strong>
              {s.customer?.phone && <div className="muted">{s.customer.phone} {wa && <a className="btn btn-sm btn-outline wa-btn" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={14} />WhatsApp</a>}</div>}</div>
            <StatusBadge status={s.status} />
          </div>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Article</th><th className="num">Qté</th><th className="num">Rendu</th><th className="num">Prix unitaire</th><th className="num">Total</th></tr></thead>
            <tbody>{s.details.map((d) => <tr key={d.id}><td>{d.product?.name} <small className="muted">{d.product?.sku}</small></td><td className="num">{d.quantity}</td>
              <td className="num">{d.returned_quantity || EMPTY}</td><td className="num">{money(d.unit_price, cur)}</td><td className="num">{money(d.line_total, cur)}</td></tr>)}</tbody>
          </table></div>
          {s.notes && <p className="muted" style={{ marginTop: 12 }}>{s.notes}</p>}
        </div>

        <div className="card">
          <div className="card-title"><h2>Règlement</h2></div>
          <dl className="till-summary">
            <dt>Sous-total</dt><dd>{money(s.subtotal || s.total_amount, cur)}</dd>
            {s.discount_amount > 0 && <><dt>Remise{s.discount_type === 'percent' ? ` (${s.discount_value} %)` : ''}</dt><dd>− {money(s.discount_amount, cur)}</dd></>}
            <dt className="till-total">Total</dt><dd className="till-total">{money(s.total_amount, cur)}</dd>
            {s.returned_amount > 0 && <><dt>Articles rendus</dt><dd>− {money(s.returned_amount, cur)}</dd></>}
            <dt>Encaissé</dt><dd>{money(s.paid_amount, cur)}</dd>
            {s.balance_due > 0 && <><dt>Reste à payer</dt><dd className="till-due">{money(s.balance_due, cur)}</dd></>}
            {s.change_given > 0 && <><dt>Reçu en espèces</dt><dd>{money(s.cash_received, cur)} (monnaie {money(s.change_given, cur)})</dd></>}
            <dt>Moyen</dt><dd>{methodLabel(s.payment_method)}</dd>
          </dl>
          {s.payments?.length > 0 && <>
            <h3 className="sub">Encaissements et remboursements</h3>
            <ul className="pay-history">{s.payments.map((p) => (
              <li key={p.id}><span><strong>{methodLabel(p.method)}</strong><small>{fmtDate(p.paid_at, true)}{p.note ? ` · ${p.note}` : ''}</small></span>
                <b className={p.amount < 0 ? 'is-refund' : ''}>{p.amount < 0 ? '− ' : ''}{money(Math.abs(p.amount), cur)}</b></li>))}</ul>
          </>}
          {s.returns?.length > 0 && <>
            <h3 className="sub">Retours</h3>
            <ul className="pay-history">{s.returns.map((r) => (
              <li key={r.id}><span><strong>{r.reference}</strong><small>{fmtDate(r.created_at, true)} · {r.items.map((i) => `${i.product?.name} ×${i.quantity}`).join(', ')}{r.reason ? ` · ${r.reason}` : ''}</small></span>
                <b>{money(r.return_amount, cur)}{r.refund_amount > 0 && <small>remboursé : {money(r.refund_amount, cur)} ({r.refund_method === 'credit' ? 'avoir' : methodLabel(r.refund_method)})</small>}</b></li>))}</ul>
          </>}
        </div>
      </div>

      {modal === 'pay' && <PaymentModal sale={s} onClose={() => setModal(null)} onDone={(data) => { setData(data); setModal(null) }} />}
      {modal === 'return' && <ReturnModal sale={s} onClose={() => setModal(null)} onDone={(data) => { setData(data.sale); setLastReturn(data.return); setModal(null) }} />}
      {modal === 'cancel' && <CancelModal sale={s} onClose={() => setModal(null)} onDone={(data) => { setData(data); setModal(null) }} />}
    </>
  )
}
