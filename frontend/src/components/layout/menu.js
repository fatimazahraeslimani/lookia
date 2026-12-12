/**
 * Main navigation (single source of truth for the sidebar and the phone bar).
 * - roles: roles allowed to see the entry (missing = every role)
 * - section: heading shown above the first visible entry of each group (« Compte » is pinned at the bottom, without heading)
 * - badge: short tag shown at the end of the entry (e.g. "IA")
 * To add a page: add its route in App.jsx, then an entry here.
 */
const M = ['merchant']
const MS = ['merchant', 'stock_manager']

export const menu = [
  { key: 'dashboard', section: 'Boutique', label: 'Accueil', icon: 'home', path: '/', roles: MS },
  { key: 'ventes', section: 'Boutique', label: 'Ventes', icon: 'receipt', path: '/ventes', roles: M },
  { key: 'clients', section: 'Boutique', label: 'Clientes', icon: 'users', path: '/clients', roles: M },

  { key: 'produits', section: 'Stock', label: 'Produits', icon: 'hanger', path: '/produits', roles: MS },
  { key: 'mouvements', section: 'Stock', label: 'Mouvements', icon: 'swap', path: '/mouvements-stock', roles: MS },
  { key: 'achats', section: 'Stock', label: 'Achats', icon: 'purchase', path: '/achats', roles: M },
  { key: 'fournisseurs', section: 'Stock', label: 'Fournisseurs', icon: 'truck', path: '/fournisseurs', roles: MS },
  { key: 'categories', section: 'Stock', label: 'Catégories', icon: 'tag', path: '/categories', roles: MS },

  { key: 'essayage', section: 'Créer et publier', label: 'Essayage virtuel', icon: 'sparkles', path: '/essayage-virtuel', roles: M, badge: 'IA' },
  // Instagram, Facebook et TikTok : un seul espace (publications, création, calendrier, comptes)
  { key: 'social', section: 'Créer et publier', label: 'Réseaux sociaux', icon: 'megaphone', path: '/reseaux-sociaux', roles: M },

  { key: 'statistiques', section: 'Suivi', label: 'Statistiques', icon: 'chart', path: '/statistiques', roles: M },
  { key: 'notifications', section: 'Suivi', label: 'Notifications', icon: 'bell', path: '/notifications', roles: MS },

  // Administrator
  { key: 'admin', section: 'Administration', label: 'Vue d\'ensemble', icon: 'shield', path: '/admin', roles: ['admin'] },
  { key: 'admin-users', section: 'Administration', label: 'Utilisateurs', icon: 'admin', path: '/admin/utilisateurs', roles: ['admin'] },
  { key: 'admin-settings', section: 'Administration', label: 'Paramètres plateforme', icon: 'cog', path: '/admin/parametres', roles: ['admin'] },

  { key: 'parametres', section: 'Compte', label: 'Paramètres', icon: 'cog', path: '/parametres', roles: M },
  { key: 'profil', section: 'Compte', label: 'Mon profil', icon: 'profile', path: '/profil' },
]

/** Phone bar: the four daily actions of each role (the fifth button opens the full menu). `main` = highlighted. */
export const phoneBar = {
  merchant: [
    { label: 'Accueil', icon: 'home', path: '/' },
    { label: 'Produits', icon: 'hanger', path: '/produits' },
    { label: 'Vendre', icon: 'plus', path: '/ventes?new=1', main: true },
    { label: 'Essayage', icon: 'sparkles', path: '/essayage-virtuel' },
  ],
  stock_manager: [
    { label: 'Accueil', icon: 'home', path: '/' },
    { label: 'Produits', icon: 'hanger', path: '/produits' },
    { label: 'Mouvement', icon: 'swap', path: '/mouvements-stock?new=1', main: true },
    { label: 'Alertes', icon: 'bell', path: '/notifications' },
  ],
}

/** Entries visible for a role, in menu order. */
export const visibleMenu = (role) => menu.filter((m) => !m.roles || m.roles.includes(role))

/** Position of the sliding sidebar indicator for the active link (offsets relative to the .nav box). */
export const indicatorStyle = (link) => (link && link.offsetHeight > 0 ? { y: link.offsetTop, h: link.offsetHeight } : null)
