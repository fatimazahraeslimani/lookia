import { useEffect } from 'react'

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Scroll reveal: elements marked [data-reveal] inside `rootRef` are revealed when they enter
 * the viewport (CSS in lookia.css fades and lifts them; an optional --d index staggers a grid).
 * The state lives in a data-revealed attribute that React never renders, so re-renders keep it.
 * Elements added later (data loaded, pagination) are picked up through a MutationObserver.
 * Without IntersectionObserver, or with reduced motion, everything is shown at once: content is
 * only hidden while <html> has `.reveal-on`, which this hook sets while it runs.
 */
export default function useReveal(rootRef) {
  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const showAll = () => root.querySelectorAll('[data-reveal]:not([data-revealed])').forEach((el) => el.setAttribute('data-revealed', ''))
    if (!('IntersectionObserver' in window) || reduced()) { showAll(); return undefined }

    const html = document.documentElement
    html.classList.add('reveal-on')
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.setAttribute('data-revealed', ''); io.unobserve(e.target) }
    }), { threshold: 0.08, rootMargin: '0px 0px -32px 0px' })
    const scan = () => root.querySelectorAll('[data-reveal]:not([data-revealed]):not([data-reveal-seen])').forEach((el) => {
      el.setAttribute('data-reveal-seen', '')
      io.observe(el)
    })
    scan()
    const mo = new MutationObserver(scan)
    mo.observe(root, { childList: true, subtree: true })
    return () => { io.disconnect(); mo.disconnect(); html.classList.remove('reveal-on'); showAll() }
  }, [rootRef])
}
