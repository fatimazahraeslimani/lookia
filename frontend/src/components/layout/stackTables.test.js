import { describe, expect, it } from 'vitest'
import { labelTable } from './stackTables'

/* Minimal DOM stand-ins: labelTable only needs querySelectorAll, children, attributes and classList. */
function el(tag, children = [], text = '') {
  const attrs = {}
  const classes = new Set()
  const node = {
    tag, children, textContent: text,
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    setAttribute: (k, v) => { attrs[k] = String(v) },
    classList: { add: (c) => classes.add(c), contains: (c) => classes.has(c) },
    querySelectorAll: (sel) => {
      if (sel.includes('thead')) return children.find((c) => c.tag === 'thead')?.children[0].children || []
      if (sel.includes('tbody')) return children.find((c) => c.tag === 'tbody')?.children || []
      return []
    },
  }
  return node
}

describe('mobile table labels', () => {
  it('copies each column header onto its cells', () => {
    const tds = [el('td'), el('td'), el('td')]
    const table = el('table', [
      el('thead', [el('tr', [el('th', [], 'Produit'), el('th', [], 'Quantité'), el('th', [], '')])]),
      el('tbody', [el('tr', tds)]),
    ])
    labelTable(table)
    expect(table.classList.contains('is-labelled')).toBe(true)
    expect(tds.map((td) => td.getAttribute('data-label'))).toEqual(['Produit', 'Quantité', ''])
  })

  it('leaves tables without a header untouched', () => {
    const table = el('table', [el('tbody', [el('tr', [el('td')])])])
    labelTable(table)
    expect(table.classList.contains('is-labelled')).toBe(false)
  })
})
