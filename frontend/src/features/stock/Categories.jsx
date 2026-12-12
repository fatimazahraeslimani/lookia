import { EMPTY } from '../../components/ui'
import CrudPage from '../../components/ui/CrudPage'

export default function Categories() {
  return <CrudPage title="Catégories" subtitle="Elles servent à filtrer le catalogue et à analyser le stock." endpoint="/categories" icon="tag"
    addLabel="Ajouter une catégorie" searchHint="Nom de la catégorie…" empty={{ title: 'Aucune catégorie', text: 'Créez par exemple « Robes », « Caftans » ou « Accessoires ».' }}
    card={(r) => [r.name, r.description, <small key="n">{r.products_count} produit{r.products_count > 1 ? 's' : ''}</small>]}
    fields={[{ name: 'name', label: 'Nom', required: true, full: true }, { name: 'description', label: 'Description', type: 'textarea' }]}
    columns={[{ label: 'Nom', render: (r) => <span className="strong">{r.name}</span> }, { label: 'Description', render: (r) => <span className="muted">{r.description || EMPTY}</span> },
      { label: 'Produits', className: 'num', render: (r) => r.products_count }]} />
}
