import { useState } from 'react'
import CrudPage from '../../components/ui/CrudPage'
import { ErrorState, Modal, Spinner, StatusBadge, fmtDate, money, useCurrency, useFetch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

function SupplierHistory({ id, onClose }) {
  const { data, error, reload } = useFetch(`/suppliers/${id}`)
  const cur = useCurrency()
  return (
    <Modal title={data ? data.name : 'Fournisseur'} onClose={onClose} size="lg">
      {!data ? (error ? <ErrorState error={error} onRetry={reload} /> : <Spinner />) : <>
        <p className="muted form-subject">{[data.contact_name, data.phone, data.email, data.address].filter(Boolean).join(' · ')}</p>
        <h3 className="sub">Historique des achats</h3>
        <div className="table-wrap"><table className="table"><thead><tr><th>Référence</th><th>Date</th><th>Statut</th><th className="num">Montant</th></tr></thead>
          <tbody>{data.purchases.map((p) => <tr key={p.id}><td>{p.reference}</td><td>{fmtDate(p.purchase_date)}</td><td><StatusBadge status={p.status} /></td><td className="num">{money(p.total_amount, cur)}</td></tr>)}
            {!data.purchases.length && <tr><td colSpan="4" className="muted">Aucun achat.</td></tr>}</tbody></table></div>
        <h3 className="sub">Produits associés</h3>
        <p>{data.products.map((p) => p.name).join(', ') || <span className="muted">Aucun produit.</span>}</p>
      </>}
    </Modal>
  )
}

export default function Suppliers() {
  const [open, setOpen] = useState(null)
  const cur = useCurrency()
  const { can } = useAuth()
  return <CrudPage title="Fournisseurs" subtitle="Leurs coordonnées et l'historique de vos achats."
    addLabel="Ajouter un fournisseur" searchHint="Nom, contact ou téléphone…" empty={{ title: 'Aucun fournisseur', text: 'Enregistrez vos fournisseurs pour suivre vos achats et retrouver leurs coordonnées.' }}
    card={(r) => [r.name, [r.contact_name, r.phone].filter(Boolean).join(' · ') || 'Sans coordonnées', <small key="n">{r.products_count} produit{r.products_count > 1 ? 's' : ''}</small>]}
    endpoint="/suppliers" icon="truck"
    onRowClick={can('merchant') ? (r) => setOpen(r.id) : undefined}
    extra={open && <SupplierHistory id={open} onClose={() => setOpen(null)} />}
    fields={[{ name: 'name', label: 'Raison sociale', required: true }, { name: 'contact_name', label: 'Contact' }, { name: 'phone', label: 'Téléphone' },
      { name: 'email', label: 'E-mail', type: 'email' }, { name: 'address', label: 'Adresse', full: true }, { name: 'notes', label: 'Notes', type: 'textarea' }]}
    columns={[{ label: 'Fournisseur', render: (r) => <><strong>{r.name}</strong>{r.contact_name && <small>{r.contact_name}</small>}</> },
      { label: 'Contact', render: (r) => <>{r.phone}<br /><small className="muted">{r.email}</small></> },
      { label: 'Produits', className: 'num', render: (r) => r.products_count },
      { label: 'Achats reçus', className: 'num', render: (r) => money(r.purchases_sum_total_amount, cur) }]} />
}
