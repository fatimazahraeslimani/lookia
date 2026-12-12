import { useEffect, useRef, useState } from 'react'
import { asset } from '../../components/ui/asset'
import Icon from '../../components/ui/Icon'

const matches = (q) => !!window.matchMedia?.(q).matches
const calm = () => matches('(prefers-reduced-motion: reduce)') || !!navigator.connection?.saveData
const file = (name) => asset(`videos/hero-portant-${name}`)

/**
 * Silent background video of the homepage hero (files and licence: /assets/videos/CREDITS.md).
 * The still image shows first; the video downloads only once the page is loaded, and never by itself with
 * reduced motion or Data Saver. Phones get a portrait file. It pauses off screen, and a button stops it.
 */
export default function HeroVideo() {
  const video = useRef(null)
  const [src, setSrc] = useState(null)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [paused, setPaused] = useState(calm)

  useEffect(() => {
    if (paused || src) return undefined
    const load = () => setSrc(file(matches('(max-width: 640px)') ? 'mobile.mp4' : '1600.mp4'))
    if (document.readyState === 'complete') { load(); return undefined }
    window.addEventListener('load', load, { once: true })
    return () => window.removeEventListener('load', load)
  }, [paused, src])

  useEffect(() => {
    const v = video.current
    if (!v || !src) return undefined
    if (paused) { v.pause(); return undefined }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause() })
    io.observe(v)
    return () => io.disconnect()
  }, [src, paused])

  return (
    <>
      <div className={`hero-bg ${ready ? 'is-ready' : ''}`} aria-hidden="true">
        <picture>
          <source media="(max-width: 640px)" srcSet={file('mobile.webp')} />
          <img src={file('1600.webp')} alt="" fetchPriority="high" decoding="async" />
        </picture>
        {src && <video ref={video} src={src} muted loop playsInline preload="auto" tabIndex={-1}
          onPlaying={() => { setReady(true); setPlaying(true) }} onPause={() => setPlaying(false)} />}
      </div>
      <button type="button" className="hero-pause" onClick={() => setPaused(playing)} aria-label={playing ? 'Mettre la vidéo de fond en pause' : 'Lire la vidéo de fond'}>
        <Icon name={playing ? 'pause' : 'play'} size={16} />
      </button>
    </>
  )
}
