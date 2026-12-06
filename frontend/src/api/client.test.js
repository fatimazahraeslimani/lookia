import { describe, expect, it } from 'vitest'
import { errorMessage, fieldErrors, toFormData } from './client'

describe('errorMessage', () => {
  it('joins Laravel validation errors', () => {
    const err = { response: { status: 422, data: { message: 'x', errors: { name: ['Le nom est obligatoire.'], sku: ['SKU déjà utilisé.'] } } } }
    expect(errorMessage(err)).toBe('Le nom est obligatoire. SKU déjà utilisé.')
  })
  it('explains timeouts, unreachable server and rate limits in French', () => {
    expect(errorMessage({ code: 'ECONNABORTED', request: {} })).toMatch(/trop de temps/)
    expect(errorMessage({ request: {} })).toMatch(/Serveur injoignable/)
    expect(errorMessage({ response: { status: 429, data: {} } })).toMatch(/Trop de requêtes/)
  })
  it('falls back to the server message', () => {
    expect(errorMessage({ response: { status: 503, data: { message: 'IA indisponible' } } })).toBe('IA indisponible')
  })
})

describe('fieldErrors', () => {
  it('keeps the first message of each field', () => {
    expect(fieldErrors({ response: { data: { errors: { email: ['a', 'b'] } } } })).toEqual({ email: 'a' })
  })
})

describe('toFormData', () => {
  it('encodes nested objects, arrays, booleans and skips null values', () => {
    const fd = toFormData({ name: 'Veste', archived: true, tags: ['a', 'b'], brief: { offer: '-20%', notes: null }, empty: null })
    expect(fd.get('name')).toBe('Veste')
    expect(fd.get('archived')).toBe('1')
    expect(fd.getAll('tags[]')).toEqual(['a', 'b'])
    expect(fd.get('brief[offer]')).toBe('-20%')
    expect(fd.has('brief[notes]')).toBe(false)
    expect(fd.has('empty')).toBe(false)
  })
})
