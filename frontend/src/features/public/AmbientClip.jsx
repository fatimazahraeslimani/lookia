import { useEffect, useRef, useState } from 'react'
import Icon from '../../components/ui/Icon'
import { asset } from '../../components/ui/asset'
import Picture from '../../components/ui/Picture'

const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData

/**
 * Silent looping clip in place of a still (files and licences: /assets/videos/CREDITS.md). `name` is both the image of
 * images.json shown first, which is the first frame, and /assets/videos/<name>.mp4. The file downloads only when the
 * block comes near the screen, and never by itself with reduced motion or Data Saver. `label` names the pause button.
 */
export default function AmbientClip({ name, alt = '', sizes, label }) {
  const box = useRef(null)
  const video = useRef(null)
  const [near, setNear] = useState(() => !('IntersectionObserver' in window))
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [paused, setPaused] = useState(calm)

  useEffect(() => {
    if (paused || near) return undefined
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '300px 0px' })
    io.observe(box.current)
    return () => io.disconnect()
  }, [paused, near])

  useEffect(() => {
    const v = video.current
    if (!v) return undefined
    if (paused) { v.pause(); return undefined }
    if (!('IntersectionObserver' in window)) { v.play().catch(() => {}); return undefined }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause() })
    io.observe(v)
    return () => io.disconnect()
  }, [near, paused])

  const toggle = () => {
    if (!playing) video.current?.play().catch(() => {}) // the browser may have refused the automatic start
    setPaused(playing)
  }

  return (
    <div ref={box} className={`pic clip ${ready ? 'is-ready' : ''}`}>
      <Picture name={name} alt={alt} sizes={sizes} />
      {near && <video ref={video} src={asset(`videos/${name}.mp4`)} muted loop playsInline preload="auto" tabIndex={-1} aria-hidden="true"
        onPlaying={() => { setReady(true); setPlaying(true) }} onPause={() => setPlaying(false)} />}
      <button type="button" className="clip-toggle" onClick={toggle} aria-label={`${playing ? 'Mettre en pause' : 'Lire'} la vidéo : ${label}`}>
        <Icon name={playing ? 'pause' : 'play'} size={16} />
      </button>
    </div>
  )
}
