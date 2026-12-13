import { describe, expect, it } from 'vitest'
import { patchQuery } from './useUrlFilters'

describe('patchQuery', () => {
  it('adds a filter without losing the others, and goes back to page 1', () => {
    expect(patchQuery('?q=Nadia&page=3', { status: 'paid' }).toString()).toBe('q=Nadia&status=paid')
  })
  it('removes empty filters and keeps the page when only the page changes', () => {
    expect(patchQuery('?q=Nadia&status=paid', { q: '' }).toString()).toBe('status=paid')
    expect(patchQuery('?q=Nadia', { page: 2 }).toString()).toBe('q=Nadia&page=2')
  })
})
