import { useState } from 'react'
import CrudPage from '../../components/ui/CrudPage'
import { Modal, Spinner, StatusBadge, fmtDate, money, useCurrency, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

function SupplierHistory({ id, onClose }) {
  const { data } = useFetch(`/suppliers/${id}`)
  const cur = useCurrency()
  return (
    <Modal title={data ? `Fournisseur : ${data.name}` : 'Fournisseur'} onClose={onClose} size="lg">
      {!data ? <Spinner /> : <>
        <p className="muted" style={{ marginBottom: 16 }}>{[data.contact_name, data.phone, data.email, data.address].filter(Boolean).join(' · ')}</p>
        <h3 className="section-title">Historique des approvisionnements</h3>
        <div className="table-wrap"><table className="table"><thead><tr><th>Référence</th><th>Date</th><th>Statut</th><th className="num">Montant</th></tr></thead>
          <tbody>{data.purchases.map((p) => <tr key={p.id}><td>{p.reference}</td><td>{fmtDate(p.purchase_date)}</td><td><StatusBadge status={p.status} /></td><td className="num">{money(p.total_amount, cur)}</td></tr>)}
            {!data.purchases.length && <tr><td colSpan="4" className="muted">Aucun achat.</td></tr>}</tbody></table></div>
        <h3 className="section-title">Produits associés</h3>
        <p>{data.products.map((p) => p.name).join(', ') || <span className="muted">Aucun produit.</span>}</p>
      </>}
    </Modal>
  )
}

export default function Suppliers() {
  const [open, setOpen] = useState(null)
  const cur = useCurrency()
  const { can } = useAuth()
  return <CrudPage title="Fournisseurs" subtitle="Coordonnées et historique des approvisionnements." endpoint="/suppliers" icon="truck"
    onRowClick={can('merchant') ? (r) => setOpen(r.id) : undefined}
    extra={open && <SupplierHistory id={open} onClose={() => setOpen(null)} />}
    fields={[{ name: 'name', label: 'Raison sociale', required: true }, { name: 'contact_name', label: 'Contact' }, { name: 'phone', label: 'Téléphone' },
      { name: 'email', label: 'E-mail', type: 'email' }, { name: 'address', label: 'Adresse', full: true }, { name: 'notes', label: 'Notes', type: 'textarea' }]}
    columns={[{ label: 'Fournisseur', render: (r) => <><strong>{r.name}</strong><br /><small className="muted">{r.contact_name}</small></> },
      { label: 'Contact', render: (r) => <>{r.phone}<br /><small className="muted">{r.email}</small></> },
      { label: 'Produits', className: 'num', render: (r) => r.products_count },
      { label: 'Achats reçus', className: 'num', render: (r) => money(r.purchases_sum_total_amount, cur) }]} />
}
