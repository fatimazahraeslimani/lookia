import { describe, expect, it } from 'vitest'
import { buildPayments, refundFor, returnValue, totals, whatsappLink } from './till'

const lines = [{ price: 200, quantity: 2 }, { price: 500, quantity: 1 }]

describe('till totals', () => {
  it('applies a percent or amount discount, capped at the subtotal', () => {
    expect(totals(lines)).toEqual({ subtotal: 900, discount: 0, total: 900 })
    expect(totals(lines, 'percent', 10)).toEqual({ subtotal: 900, discount: 90, total: 810 })
    expect(totals(lines, 'amount', 2000)).toEqual({ subtotal: 900, discount: 900, total: 0 })
    expect(totals(lines, 'percent', 150).total).toBe(0)
  })
})

describe('payments', () => {
  it('single method: cash gives change', () => {
    expect(buildPayments({ mode: 'full', method: 'cash', cashReceived: 1000 }, 810)).toEqual({ payments: [{ method: 'cash', amount: 810 }], change: 190, paid: 810 })
    expect(buildPayments({ mode: 'full', method: 'card' }, 810).change).toBe(0)
  })
  it('mixed: other methods first, cash covers the rest and returns change', () => {
    const r = buildPayments({ mode: 'split', rows: [{ method: 'cash', amount: 600 }, { method: 'card', amount: 300 }] }, 810)
    expect(r.payments).toEqual([{ method: 'card', amount: 300 }, { method: 'cash', amount: 510 }])
    expect(r.change).toBe(90)
    expect(r.paid).toBe(810)
  })
  it('credit sale with a deposit', () => {
    expect(buildPayments({ mode: 'credit', deposit: 200, depositMethod: 'cash' }, 500)).toEqual({ payments: [{ method: 'cash', amount: 200 }], change: 0, paid: 200 })
    expect(buildPayments({ mode: 'credit', deposit: 0 }, 500).payments).toEqual([])
  })
})

describe('returns', () => {
  const sale = { subtotal: 600, total_amount: 540, paid_amount: 540, returned_amount: 0 }
  it('spreads the discount and refunds only what was paid', () => {
    expect(returnValue(sale, { unit_price: 200 }, 1)).toBe(180)
    expect(refundFor(sale, 180)).toBe(180)
    expect(refundFor({ ...sale, paid_amount: 0 }, 180)).toBe(0) // vente à crédit : la dette diminue
  })
})

describe('whatsapp', () => {
  it('normalises Moroccan numbers', () => {
    expect(whatsappLink('06 12 34 56 78')).toBe('https://wa.me/212612345678')
    expect(whatsappLink('+212 7 11 22 33 44', 'Bonjour')).toBe('https://wa.me/212711223344?text=Bonjour')
    expect(whatsappLink('')).toBeNull()
  })
})
