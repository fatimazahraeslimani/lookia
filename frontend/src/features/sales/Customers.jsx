import { useState } from 'react'
import { Link } from 'react-router-dom'
import CrudPage from '../../components/ui/CrudPage'
import Icon from '../../components/ui/Icon'
import { EMPTY, ErrorState, Modal, Spinner, StatusBadge, fmtDate, money, useCurrency, useFetch } from '../../components/ui'
import { whatsappLink } from './till'

function WhatsApp({ phone, text, label = 'WhatsApp' }) {
  const href = whatsappLink(phone, text)
  return href ? <a className="btn btn-sm btn-outline wa-btn" href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} aria-label={`${label || 'WhatsApp'} ${phone}`}><Icon name="chat" size={14} />{label}</a> : null
}

function CustomerHistory({ id, onClose }) {
  const { data, error, reload } = useFetch(`/customers/${id}`)
  const cur = useCurrency()
  const unpaid = data?.sales?.filter((s) => s.balance_due > 0) || []
  return (
    <Modal title={data ? data.name : 'Cliente'} onClose={onClose} size="lg"
      footer={data && <Link className="btn btn-primary" to={`/ventes?new=1&customer=${data.id}`}><Icon name="plus" />Nouvelle vente</Link>}>
      {!data ? (error ? <ErrorState error={error} onRetry={reload} /> : <Spinner />) : <>
        <div className="contact-cell form-subject">
          <p className="muted">{[data.phone, data.email, data.address].filter(Boolean).join(' · ') || 'Aucune coordonnée.'}</p>
          <WhatsApp phone={data.phone} />
        </div>
        <div className="kpi-mini">
          <div><span>Reste à payer</span><strong className={data.balance_due > 0 ? 'till-due' : ''}>{money(data.balance_due, cur)}</strong></div>
          <div><span>Avoir disponible</span><strong>{money(data.credit_balance, cur)}</strong></div>
          <div><span>Achats</span><strong>{data.sales.length}</strong></div>
        </div>
        {unpaid.length > 0 && <>
          <h3 className="sub">À encaisser</h3>
          <ul className="pay-history">{unpaid.map((s) => (
            <li key={s.id}><span><strong>{s.reference}</strong><small>{fmtDate(s.sale_date)}</small></span>
              <b className="till-due">{money(s.balance_due, cur)}</b>
              <Link className="btn btn-sm btn-primary" to={`/ventes/${s.id}`}><Icon name="collect" />Encaisser</Link></li>))}</ul>
          <WhatsApp phone={data.phone} label="Envoyer un rappel" text={`Bonjour ${data.name}, petit rappel : il reste ${money(data.balance_due, cur)} à régler. Merci et à bientôt !`} />
        </>}
        <h3 className="sub">Historique d'achats</h3>
        <div className="table-wrap"><table className="table"><thead><tr><th>Vente</th><th>Date</th><th>Articles</th><th>Statut</th><th className="num">Montant</th></tr></thead>
          <tbody>{data.sales.map((s) => <tr key={s.id}><td><Link to={`/ventes/${s.id}`}>{s.reference}</Link></td><td>{fmtDate(s.sale_date)}</td>
            <td>{s.details.map((d) => `${d.product?.name} ×${d.quantity}`).join(', ')}</td><td><StatusBadge status={s.status} /></td><td className="num">{money(s.total_amount - (s.returned_amount || 0), cur)}</td></tr>)}
            {!data.sales.length && <tr><td colSpan="5" className="muted">Aucun achat.</td></tr>}</tbody></table></div>
      </>}
    </Modal>
  )
}

export default function Customers() {
  const [open, setOpen] = useState(null)
  const cur = useCurrency()
  return <CrudPage title="Clientes" subtitle="Leurs coordonnées, leurs achats, ce qu'elles doivent et leurs avoirs."
    addLabel="Ajouter une cliente" searchHint="Nom, téléphone ou e-mail…" empty={{ title: 'Aucune cliente enregistrée', text: 'Créez une fiche ici, ou directement depuis la caisse pendant une vente.' }}
    card={(r) => [r.name, `${r.phone || 'Sans téléphone'} · ${r.sales_count} achat${r.sales_count > 1 ? 's' : ''}`, r.balance_due > 0 ? <span className="badge badge-warning">Doit {money(r.balance_due, cur)}</span> : r.credit_balance > 0 ? <span className="badge badge-success">Avoir {money(r.credit_balance, cur)}</span> : null]} endpoint="/customers" icon="users" onRowClick={(r) => setOpen(r.id)}
    extra={open && <CustomerHistory id={open} onClose={() => setOpen(null)} />}
    fields={[{ name: 'name', label: 'Nom complet', required: true }, { name: 'phone', label: 'Téléphone', type: 'tel' }, { name: 'email', label: 'E-mail', type: 'email' },
      { name: 'address', label: 'Adresse' }, { name: 'notes', label: 'Notes', type: 'textarea' }]}
    columns={[{ label: 'Cliente', render: (r) => r.name },
      { label: 'Contact', render: (r) => <span className="contact-cell"><span>{r.phone}<br /><small className="muted">{r.email}</small></span><WhatsApp phone={r.phone} label="" /></span> },
      { label: 'Achats', className: 'num', render: (r) => r.sales_count },
      { label: 'Total acheté', className: 'num', render: (r) => money(r.sales_sum_total_amount, cur) },
      { label: 'Reste à payer', className: 'num', render: (r) => (r.balance_due > 0 ? <span className="badge badge-warning">{money(r.balance_due, cur)}</span> : <span className="muted">{EMPTY}</span>) },
      { label: 'Avoir', className: 'num', render: (r) => (r.credit_balance > 0 ? <span className="badge badge-success">{money(r.credit_balance, cur)}</span> : <span className="muted">{EMPTY}</span>) }]} />
}
