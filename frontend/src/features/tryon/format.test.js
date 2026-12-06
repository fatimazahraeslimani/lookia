import { describe, expect, it } from 'vitest'
import { FORMATS, ratioOf, sourceRatioOf, stageIndex } from './format'

describe('try-on output formats', () => {
  it('mirror the backend target sizes', () => {
    const size = (k) => FORMATS[k].size.match(/(\d+) × (\d+)/).slice(1).map(Number)
    for (const k of ['square', 'portrait', 'vertical', 'landscape']) {
      const [w, h] = size(k)
      expect(FORMATS[k].ratio).toBeCloseTo(w / h, 5)
    }
    expect(size('square')).toEqual([1080, 1080])
    expect(size('portrait')).toEqual([1080, 1350])
    expect(size('vertical')).toEqual([1080, 1920])
    expect(size('landscape')).toEqual([1920, 1080])
  })

  it('uses the uploaded photo ratio for "original", then the image ratio, then 4:5', () => {
    expect(ratioOf('square', 0.66)).toBe(1)
    expect(ratioOf('original', 2 / 3, 0.75)).toBeCloseTo(2 / 3)
    expect(ratioOf('original', null, 0.75)).toBe(0.75)
    expect(ratioOf('original')).toBe(0.8)
  })

  it('reads the source ratio recorded by the backend', () => {
    expect(sourceRatioOf({ source_width: 600, source_height: 900 })).toBeCloseTo(2 / 3)
    expect(sourceRatioOf({})).toBeNull()
  })

  it('maps the real job stage to the stepper', () => {
    expect(stageIndex({ status: 'pending' })).toBe(-1)
    expect(stageIndex({ status: 'processing', stage: null })).toBe(0)
    expect(stageIndex({ status: 'processing', stage: 'garment' })).toBe(1)
    expect(stageIndex({ status: 'processing', stage: 'finalizing' })).toBe(2)
    expect(stageIndex({ status: 'completed' })).toBe(3)
    expect(stageIndex({ status: 'failed', stage: null })).toBe(-1)
  })
})
