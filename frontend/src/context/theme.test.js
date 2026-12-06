import { describe, expect, it } from 'vitest'
import { resolveTheme } from './ThemeContext'

describe('theme preference', () => {
  it('light and dark are used as chosen, whatever the OS says', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('system follows the operating system', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
})
