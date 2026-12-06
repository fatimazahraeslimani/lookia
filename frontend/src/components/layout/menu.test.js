import { describe, expect, it } from 'vitest'
import { menu } from './menu'

const visibleFor = (role) => menu.filter((m) => !m.roles || m.roles.includes(role))
const paths = (items) => items.flatMap((m) => (m.children ? m.children.map((c) => c.path) : [m.path]))

describe('navigation menu', () => {
  it('has unique keys and unique paths', () => {
    expect(new Set(menu.map((m) => m.key)).size).toBe(menu.length)
    const all = paths(menu)
    expect(new Set(all).size).toBe(all.length)
  })

  it('stock managers never see sales, AI or settings pages', () => {
    const p = paths(visibleFor('stock_manager'))
    expect(p).toContain('/produits')
    for (const hidden of ['/ventes', '/achats', '/essayage-virtuel', '/reseaux-sociaux', '/parametres', '/statistiques']) expect(p).not.toContain(hidden)
  })

  it('admins only see administration and their profile', () => {
    expect(paths(visibleFor('admin')).sort()).toEqual(['/admin', '/admin/parametres', '/admin/utilisateurs', '/profil'])
  })

  it('groups Instagram, Facebook and TikTok in one entry', () => {
    const social = menu.filter((m) => m.path.startsWith('/reseaux-sociaux') || m.path.includes('studio'))
    expect(social.map((m) => m.path)).toEqual(['/reseaux-sociaux'])
  })

  it('every visible entry has a label and an icon', () => {
    for (const m of menu) { expect(m.label).toBeTruthy(); expect(m.icon).toBeTruthy() }
  })

  it('every entry belongs to a section, and sections are contiguous', () => {
    const order = []
    for (const m of menu) {
      expect(m.section).toBeTruthy()
      if (order[order.length - 1] !== m.section) order.push(m.section)
    }
    expect(new Set(order).size).toBe(order.length)
  })
})

describe('sidebar indicator', () => {
  it('follows the active link box', async () => {
    const { indicatorStyle } = await import('./menu')
    expect(indicatorStyle({ offsetTop: 148, offsetHeight: 36 })).toEqual({ y: 148, h: 36 })
  })
  it('hides when no link is active or the link is not laid out', async () => {
    const { indicatorStyle } = await import('./menu')
    expect(indicatorStyle(null)).toBeNull()
    expect(indicatorStyle({ offsetTop: 0, offsetHeight: 0 })).toBeNull()
  })
})
