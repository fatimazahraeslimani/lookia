import { describe, expect, it } from 'vitest'
import { activityLabel } from './activity'

describe('activity labels', () => {
  it('never shows a technical code to a shop', () => {
    expect(activityLabel('sale.create')).toBe('Vente enregistrée')
    expect(activityLabel('something.new')).toBe('Action')
  })
})
