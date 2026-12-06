/**
 * Mobile tables → cards.
 * Copies each column header onto its cells as data-label, so that on narrow screens
 * lookia.css can lay every row out as a labelled card (see ".table td[data-label]").
 * Runs on a container and keeps watching it, so tables rendered later
 * (after data loads, pagination, filters) are labelled too.
 */
export function labelTable(table) {
  const heads = [...table.querySelectorAll(':scope > thead > tr > th')].map((th) => th.textContent.trim())
  if (!heads.length) return
  table.classList.add('is-labelled')
  table.querySelectorAll(':scope > tbody > tr').forEach((tr) => {
    [...tr.children].forEach((td, i) => {
      const label = heads[i] || ''
      if (td.getAttribute('data-label') !== label) td.setAttribute('data-label', label)
    })
  })
}

export function watchTables(root) {
  if (!root) return () => {}
  const run = () => root.querySelectorAll('table.table:not(.no-stack)').forEach(labelTable)
  run()
  if (typeof MutationObserver === 'undefined') return () => {}
  let queued = false
  const obs = new MutationObserver(() => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => { queued = false; run() })
  })
  obs.observe(root, { childList: true, subtree: true })
  return () => obs.disconnect()
}
