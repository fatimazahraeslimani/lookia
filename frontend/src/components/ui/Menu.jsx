import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

/**
 * « Plus » menu for secondary actions. items = [{ label, icon, onClick, danger?, disabled? }] (falsy items are skipped).
 * Keyboard: arrows move, Escape closes and gives the focus back; a click elsewhere closes.
 */
export default function Menu({ items, label = 'Plus d\'actions', text = 'Plus' }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const button = useRef(null)
  const list = items.filter(Boolean)

  useEffect(() => {
    if (!open) return undefined
    box.current.querySelector('[role="menuitem"]:not(:disabled)')?.focus()
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  const onKeyDown = (e) => {
    if (!open) return
    if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current.focus(); return }
    if (e.key === 'Tab') { setOpen(false); return }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const all = [...box.current.querySelectorAll('[role="menuitem"]:not(:disabled)')]
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus()
  }

  if (!list.length) return null
  return (
    <span className="menu" ref={box} onKeyDown={onKeyDown}>
      <button ref={button} type="button" className="btn btn-sm btn-ghost" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}><Icon name="more" />{text}</button>
      {open && <span className="menu-list" role="menu" aria-label={label}>
        {list.map((it) => (
          <button key={it.label} type="button" role="menuitem" disabled={it.disabled} className={it.danger ? 'is-danger' : ''} onClick={() => { setOpen(false); it.onClick() }}>
            <Icon name={it.icon} size={16} />{it.label}</button>))}
      </span>}
    </span>
  )
}
