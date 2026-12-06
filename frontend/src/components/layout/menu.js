/**
 * Main navigation (single source of truth for the sidebar).
 * - roles: roles allowed to see the entry (missing = every role)
 * - section: heading shown above the first visible entry of each group
 * - badge: short tag shown at the end of the entry (e.g. "IA")
 * To add a page: add its route in App.jsx, then an entry here.
 */
const M = ['merchant']
const MS = ['merchant', 'stock_manager']

export const menu = [
  { key: 'dashboard', section: 'Pilotage', label: 'Tableau de bord', icon: 'dashboard', path: '/', roles: MS },
  { key: 'statistiques', section: 'Pilotage', label: 'Statistiques', icon: 'chart', path: '/statistiques', roles: M },
  { key: 'notifications', section: 'Pilotage', label: 'Notifications', icon: 'bell', path: '/notifications', roles: MS },

  { key: 'produits', section: 'Catalogue', label: 'Produits', icon: 'box', path: '/produits', roles: MS },
  { key: 'categories', section: 'Catalogue', label: 'Catégories', icon: 'tag', path: '/categories', roles: MS },
  { key: 'mouvements', section: 'Catalogue', label: 'Mouvements', icon: 'swap', path: '/mouvements-stock', roles: MS },
  { key: 'fournisseurs', section: 'Catalogue', label: 'Fournisseurs', icon: 'truck', path: '/fournisseurs', roles: MS },

  { key: 'ventes', section: 'Commerce', label: 'Ventes', icon: 'cart', path: '/ventes', roles: M },
  { key: 'achats', section: 'Commerce', label: 'Achats', icon: 'purchase', path: '/achats', roles: M },
  { key: 'clients', section: 'Commerce', label: 'Clients', icon: 'users', path: '/clients', roles: M },

  { key: 'essayage', section: 'Création IA', label: 'Essayage virtuel', icon: 'shirt', path: '/essayage-virtuel', roles: M, badge: 'IA' },

  // Instagram, Facebook et TikTok : un seul espace (publications, création, calendrier, comptes)
  { key: 'social', section: 'Réseaux sociaux', label: 'Réseaux sociaux', icon: 'megaphone', path: '/reseaux-sociaux', roles: M },

  // Administrator
  { key: 'admin', section: 'Administration', label: 'Vue d\'ensemble', icon: 'shield', path: '/admin', roles: ['admin'] },
  { key: 'admin-users', section: 'Administration', label: 'Utilisateurs', icon: 'admin', path: '/admin/utilisateurs', roles: ['admin'] },
  { key: 'admin-settings', section: 'Administration', label: 'Paramètres plateforme', icon: 'cog', path: '/admin/parametres', roles: ['admin'] },

  { key: 'parametres', section: 'Compte', label: 'Paramètres', icon: 'cog', path: '/parametres', roles: M },
  { key: 'profil', section: 'Compte', label: 'Profil utilisateur', icon: 'profile', path: '/profil' },
]

/** Entries visible for a role, in menu order. */
export const visibleMenu = (role) => menu.filter((m) => !m.roles || m.roles.includes(role))

/** Position of the sliding sidebar indicator for the active link (offsets relative to the .nav box). */
export const indicatorStyle = (link) => (link && link.offsetHeight > 0 ? { y: link.offsetTop, h: link.offsetHeight } : null)
