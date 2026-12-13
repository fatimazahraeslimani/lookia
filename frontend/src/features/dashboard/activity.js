/** Activity log codes written by the server → readable French. Unknown codes fall back to « Action ». */
const LABELS = {
  'product.create': 'Produit ajouté', 'product.update': 'Produit modifié', 'product.archive': 'Produit archivé', 'product.restore': 'Produit restauré', 'product.delete': 'Produit supprimé',
  'category.create': 'Catégorie ajoutée', 'category.delete': 'Catégorie supprimée', 'supplier.create': 'Fournisseur ajouté',
  'sale.create': 'Vente enregistrée', 'sale.payment': 'Paiement encaissé', 'sale.return': 'Retour enregistré', 'sale.cancel': 'Vente annulée',
  'purchase.create': 'Achat enregistré', 'purchase.receive': 'Achat réceptionné',
  'stock.in': 'Entrée de stock', 'stock.out': 'Sortie de stock', 'stock.return': 'Retour en stock', 'stock.adjustment': 'Correction d\'inventaire',
  'generation.create': 'Essayage IA lancé', 'generation.reformat': 'Format d\'essayage modifié', 'personal_image.upload': 'Photo de personne importée', 'personal_image.delete': 'Photo de personne supprimée',
  'publication.create': 'Publication créée', 'publication.duplicate': 'Publication dupliquée', 'publication.manual': 'Publication marquée en ligne', 'publication.publish': 'Publication envoyée',
  'social.connect': 'Réseau connecté', 'social.disconnect': 'Réseau déconnecté',
  'studio.brand': 'Marque modifiée', 'studio.copy': 'Texte créé par l\'IA', 'studio.create': 'Visuel créé', 'studio.duplicate': 'Visuel dupliqué', 'studio.export': 'Visuel enregistré',
}
export const activityLabel = (code) => LABELS[code] || 'Action'
