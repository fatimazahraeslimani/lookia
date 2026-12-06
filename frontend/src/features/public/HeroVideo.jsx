import { useEffect, useRef, useState } from 'react'
import Icon from '../../components/ui/Icon'

/*
 * Background video of a homepage section (Pexels License, credits in /assets/videos/CREDITS.md).
 * - The poster loads first (high priority for the hero).
 * - One playlist per screen size (wide / mid / tall); several clips alternate with a cross-fade
 *   (two stacked <video> layers), a single clip loops. Phones get the lightest file.
 * - Playback pauses when the section leaves the screen and never starts by itself with
 *   prefers-reduced-motion or Data Saver (nothing is downloaded then); a play / pause button is always available.
 */
const QUERIES = [['tall', '(max-width: 640px)'], ['mid', '(max-width: 1280px)']]
const pick = (playlists) => {
  const size = typeof window === 'undefined' || !window.matchMedia ? 'wide' : (QUERIES.find(([, q]) => window.matchMedia(q).matches)?.[0] || 'wide')
  return playlists[size] || playlists.wide
}
const calm = () => typeof window !== 'undefined' && !!(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData)

export default function HeroVideo({ playlists, poster, label, priority = false, className = '' }) {
  const box = useRef(null)
  const layers = [useRef(null), useRef(null)]
  const [list] = useState(() => pick(playlists)) // chosen once: no reload when the screen rotates
  const [active, setActive] = useState(0)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [userPaused, setUserPaused] = useState(calm)

  const current = () => layers[active].current
  const play = (v) => v?.play().catch(() => {})

  // Plays only while the section is on screen
  useEffect(() => {
    const el = box.current
    if (!el || !('IntersectionObserver' in window)) return undefined
    const io = new IntersectionObserver(([e]) => {
      const v = layers[active].current
      if (!v) return
      if (e.isIntersecting && !userPaused) play(v)
      else v.pause()
    }, { threshold: 0.05 })
    io.observe(el)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, userPaused])

  // End of a clip: the next one starts and fades in
  const onEnded = (i) => {
    if (list.length < 2) return
    const next = (i + 1) % list.length
    const v = layers[next].current
    if (!v) return
    v.currentTime = 0
    play(v)
    setActive(next)
  }

  const toggle = () => {
    const v = current()
    if (!v) return
    if (v.paused) { setUserPaused(false); play(v) } else { setUserPaused(true); v.pause() }
  }

  return (
    <div ref={box} className={`hero-video ${ready ? 'is-ready' : ''} ${className}`}>
      <img className="hero-video-poster" src={poster} alt="" fetchPriority={priority ? 'high' : 'auto'} loading={priority ? 'eager' : 'lazy'} decoding="async" />
      {list.map((src, i) => (
        <video key={src} ref={layers[i]} className={`hero-video-layer ${i === active ? 'is-active' : ''}`} src={src}
          muted playsInline loop={list.length < 2} preload={i === 0 && !userPaused ? (priority ? 'auto' : 'metadata') : 'none'}
          aria-hidden={i !== active} aria-label={i === active ? label : undefined}
          onPlaying={() => {
            if (i === active) { setReady(true); setPlaying(true) }
            // The next clip only downloads once the first one plays
            const next = list.length > 1 ? layers[(i + 1) % list.length]?.current : null
            if (next && next.preload !== 'auto') { next.preload = 'auto'; next.load() }
          }}
          onPause={() => { if (i === active) setPlaying(false) }}
          onEnded={() => onEnded(i)} />))}
      <button type="button" className="hero-video-toggle" onClick={toggle}
        aria-label={playing ? 'Mettre la vidéo de fond en pause' : 'Lire la vidéo de fond'} title={playing ? 'Pause' : 'Lecture'}>
        <Icon name={playing ? 'pause' : 'play'} size={16} />
      </button>
    </div>
  )
}
