import { describe, expect, it } from 'vitest'
import { BRAND_FONT } from './fonts'
import { initialDesign, luminance, readableOn, TEMPLATES, variations } from './render'

describe('colour helpers', () => {
  it('computes relative luminance', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1, 5)
    expect(luminance('#000000')).toBeCloseTo(0, 5)
  })
  it('picks a readable text colour for any background', () => {
    expect(readableOn('#ffffff')).toBe('#141414')
    expect(readableOn('#141414')).toBe('#ffffff')
    expect(readableOn('#5b45e0')).toBe('#ffffff')
    expect(readableOn('#f4efe8')).toBe('#141414')
  })
})

describe('initialDesign', () => {
  const content = {
    headlines: ['Denim iconique'], sublines: ['Coupe ample'], ctas: ['Commandez'], badge: 'NOUVEAU',
    slides: [{ kind: 'cover', title: 'x', body: 'y' }, { kind: 'benefit', title: 'Confort', body: 'Doux' }, { kind: 'cta', title: 'Shop', body: 'Maintenant' }],
    palette: ['#112233', '#ffaa00', '#ddeeff'],
  }

  it('builds one slide for a post, with the AI headline, CTA and price', () => {
    const d = initialDesign({ format: 'post', brief: { price: '249 DH' } }, content, null, null)
    expect(d.slides).toHaveLength(1)
    expect(d.slides[0]).toMatchObject({ kind: 'cover', headline: 'Denim iconique', cta: 'Commandez', badge: 'NOUVEAU', price: '249 DH' })
    expect(d.template).toBe('editorial')
  })

  it('builds carousel slides from the AI slides (cover first, CTA last)', () => {
    const d = initialDesign({ format: 'carousel', brief: {} }, content, null, null)
    expect(d.slides.map((s) => s.kind)).toEqual(['cover', 'benefit', 'cta'])
    expect(d.slides[1].headline).toBe('Confort')
    expect(d.slides[2].cta).toBe('Commandez')
  })

  it('brand colours and brand font take priority over AI suggestions', () => {
    const brand = { colors: { primary: '#000000' }, has_font: true, body_font: 'DM Sans' }
    const d = initialDesign({ format: 'story', brief: {} }, content, brand, null)
    expect(d.palette.primary).toBe('#000000')
    expect(d.fonts).toEqual({ heading: BRAND_FONT, body: 'DM Sans' })
    expect(d.template).toBe('bold') // stories start with the full-bleed template
  })

  it('works without AI content (manual editing stays possible)', () => {
    const d = initialDesign({ format: 'post', brief: {}, product: { name: 'Sac cuir' } }, null, null, null)
    expect(d.slides[0].headline).toBe('Sac cuir')
  })
})

describe('variations', () => {
  it('offers every template with the current palette and a preset', () => {
    const v = variations({ palette: { primary: '#111111' } }, { noir: { primary: '#141414' } })
    expect(new Set(v.map((x) => x.template))).toEqual(new Set(Object.keys(TEMPLATES)))
    expect(v.some((x) => x.paletteKey === 'current')).toBe(true)
  })
})
