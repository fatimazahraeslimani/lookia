import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

const clamp = (v) => Math.min(100, Math.max(0, v))

/**
 * Before / After comparison. Drag anywhere (pointer capture, works with mouse, pen and touch while
 * vertical scrolling stays free), or focus the handle and use the arrow keys, Home and End.
 * The split is a clip-path plus a translated line: no layout work while dragging.
 * `peek` nudges the split once after mounting to show it can move (skipped with reduced motion,
 * cancelled as soon as the user touches it).
 */
export default function CompareSlider({ before, after, initial = 50, labels = ['Avant', 'Après'], label = 'Comparer avant et après', peek = false }) {
  const ref = useRef(null)
  const timers = useRef([])
  const [pos, setPos] = useState(initial)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (!peek || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    timers.current = [setTimeout(() => setPos(clamp(initial + 20)), 900), setTimeout(() => setPos(initial), 1600)]
    return () => timers.current.forEach(clearTimeout)
  }, [peek, initial])
  const stopPeek = () => { timers.current.forEach(clearTimeout); timers.current = [] }

  const moveTo = (clientX) => {
    const r = ref.current.getBoundingClientRect()
    if (r.width) setPos(clamp(((clientX - r.left) / r.width) * 100))
  }
  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return
    stopPeek()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDragging(true)
    moveTo(e.clientX)
  }
  const onKeyDown = (e) => {
    const step = e.shiftKey ? 10 : 5
    const next = { ArrowLeft: pos - step, ArrowRight: pos + step, Home: 0, End: 100 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    stopPeek()
    setPos(clamp(next))
  }
  const stop = () => setDragging(false)

  return (
    <div ref={ref} className={`compare ${dragging ? 'is-dragging' : ''}`} style={{ '--pos': `${pos}%` }}
      onPointerDown={onPointerDown} onPointerMove={(e) => dragging && moveTo(e.clientX)} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
      <div className="compare-layer compare-after">{after}</div>
      <div className="compare-layer compare-before" aria-hidden={pos === 0}>{before}</div>
      <div className="compare-line">
        <span className="compare-handle" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={Math.round(pos)} aria-valuetext={`${Math.round(pos)} % ${labels[0].toLowerCase()}`} onKeyDown={onKeyDown}>
          <Icon name="drag" />
        </span>
      </div>
      <span className="compare-tag compare-tag-before">{labels[0]}</span>
      <span className="compare-tag compare-tag-after">{labels[1]}</span>
    </div>
  )
}
