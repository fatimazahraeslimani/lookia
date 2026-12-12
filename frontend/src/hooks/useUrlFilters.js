import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

/** Query string + changes: empty values are removed, and any change but `page` goes back to page 1. */
export function patchQuery(search, patch) {
  const next = new URLSearchParams(search)
  Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, String(v)) : next.delete(k)))
  if (!('page' in patch)) next.delete('page')
  return next
}

/**
 * List filters kept in the address bar, so they survive opening an item and coming back.
 * Returns [filters, update, reset, active]: update({ q: 'robe' }) goes back to page 1 unless `page` is given.
 */
export default function useUrlFilters(names) {
  const [params, setParams] = useSearchParams()
  const key = names.join()
  const filters = useMemo(() => {
    const f = Object.fromEntries(key.split(',').map((n) => [n, params.get(n) || '']))
    return { ...f, page: Number(params.get('page')) || 1 }
  }, [params, key])
  // Starts from the address itself, not from the last render: two quick changes never overwrite each other
  const update = useCallback((patch) => setParams(patchQuery(window.location.search, patch), { replace: true }), [setParams])
  const reset = useCallback(() => setParams({}, { replace: true }), [setParams])
  const active = key.split(',').some((n) => filters[n])
  return [filters, update, reset, active]
}
