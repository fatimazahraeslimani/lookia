import { Link } from 'react-router-dom'
import { COUNTER, StatusBadge, fmtDate, money } from '../../components/ui'

/** One sale on phones: two lines (who and how much, then when and status) instead of a seven-line table row. */
export default function SaleRow({ s, amount, cur, link = true }) {
  const body = <>
    <span className="row-card-line"><strong>{s.customer?.name || COUNTER}</strong><strong className="num">{money(amount, cur)}</strong></span>
    <span className="row-card-line"><small>{s.reference} · {fmtDate(s.sale_date)}</small>{s.balance_due > 0 ? <span className="badge badge-warning">Reste {money(s.balance_due, cur)}</span> : <StatusBadge status={s.status} />}</span>
  </>
  return link ? <Link to={`/ventes/${s.id}`} className="row-card">{body}</Link> : <div className="row-card">{body}</div>
}
