import { EMPTY } from '../../components/ui'
import CrudPage from '../../components/ui/CrudPage'

export default function Categories() {
  return <CrudPage title="Catégories" subtitle="Organisez vos produits par catégorie." endpoint="/categories" icon="tag"
    fields={[{ name: 'name', label: 'Nom', required: true, full: true }, { name: 'description', label: 'Description', type: 'textarea' }]}
    columns={[{ label: 'Nom', render: (r) => <strong>{r.name}</strong> }, { label: 'Description', render: (r) => <span className="muted">{r.description || EMPTY}</span> },
      { label: 'Produits', className: 'num', render: (r) => r.products_count }]} />
}
