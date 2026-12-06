import { useEffect, useState } from 'react'
import { edgeColor, ratioOf, sameOriginPath } from './format'

/**
 * Live CSS preview of an output format: the whole image is contained (never cropped) in a frame of
 * the format's aspect ratio, over a blurred copy of itself or over its average edge colour.
 * It matches what the backend renders, so switching formats is instant and needs no generation.
 */
export default function FormatFrame({ src, format = 'original', fill = 'blur', sourceRatio = null, alt = '', className = '', children, placeholder }) {
  const [natural, setNatural] = useState(null)
  const [color, setColor] = useState({ src: null, value: null })

  useEffect(() => {
    if (fill !== 'solid' || !src) return undefined
    let alive = true
    const img = new Image()
    img.onload = () => {
      try { const value = edgeColor(img); if (alive) setColor({ src, value }) } catch { /* cross-origin image: neutral background */ }
    }
    img.src = sameOriginPath(src)
    return () => { alive = false }
  }, [src, fill])

  const solid = fill === 'solid'
  const style = { '--ar': ratioOf(format, sourceRatio, natural) }
  if (solid && color.src === src && color.value) style['--fmt-color'] = color.value

  return (
    <div className={`fmt-frame ${solid ? 'is-solid' : ''} ${className}`} style={style}>
      {src ? <>
        <img className="fmt-bg" src={src} alt="" aria-hidden="true" />
        <img className="fmt-fg" src={src} alt={alt} onLoad={(e) => setNatural(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || null)} />
      </> : <span className="fmt-ph">{placeholder}</span>}
      {children}
    </div>
  )
}
