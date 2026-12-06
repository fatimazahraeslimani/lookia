import { createContext, useCallback, useContext, useEffect, useState } from 'react'

/**
 * Theme preference: 'light' | 'dark' | 'system' (follows the OS).
 * The resolved theme is written to <html data-theme>, which switches every
 * semantic token in lookia.css. index.html applies it before first paint.
 */
const KEY = 'lookia-theme'
const PREFS = ['light', 'dark', 'system']
const THEME_MS = 320 // matches --dur-theme (300 ms) plus one frame
const ThemeContext = createContext({ pref: 'system', theme: 'light', setPref: () => {} })

const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null)
const readPref = () => {
  try { const v = localStorage.getItem(KEY); return PREFS.includes(v) ? v : 'system' } catch { return 'system' }
}
export const resolveTheme = (pref, systemDark) => (pref === 'system' ? (systemDark ? 'dark' : 'light') : pref)

export function ThemeProvider({ children }) {
  const [pref, setPrefState] = useState(readPref)
  const [systemDark, setSystemDark] = useState(() => !!media()?.matches)
  const theme = resolveTheme(pref, systemDark)

  // Follow OS changes live (only matters while the preference is "system")
  useEffect(() => {
    const m = media()
    if (!m) return undefined
    const on = (e) => setSystemDark(e.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    // Smooth 300 ms colour cross-fade, only when the theme actually changes (not on first paint)
    let t
    if (root.dataset.theme && root.dataset.theme !== theme && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('theme-switching')
      t = setTimeout(() => root.classList.remove('theme-switching'), THEME_MS)
    }
    root.dataset.theme = theme
    root.dataset.themePref = pref
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#11100F' : '#F7F4EE')
    return () => { clearTimeout(t); root.classList.remove('theme-switching') }
  }, [theme, pref])

  const setPref = useCallback((p) => {
    if (!PREFS.includes(p)) return
    setPrefState(p)
    try { localStorage.setItem(KEY, p) } catch { /* private mode: preference lasts for the session */ }
  }, [])

  return <ThemeContext.Provider value={{ pref, theme, setPref }}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
