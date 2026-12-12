import { asset } from './asset'
import IMAGES from './images.json'

/**
 * Brand image from /assets/brand (AVIF with WebP fallback, two widths, fixed dimensions so nothing moves
 * while loading). `name` is a key of images.json; `sizes` says how wide it is shown; `priority` for the hero only.
 */
export default function Picture({ name, alt = '', sizes = '100vw', priority = false, className = '', position }) {
  const { w, h, widths } = IMAGES[name]
  const set = (ext) => widths.map((x) => `${asset(`brand/${name}-${x}.${ext}`)} ${x}w`).join(', ')
  return (
    <picture className={`pic ${className}`}>
      <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
      <img src={asset(`brand/${name}-${widths[0]}.webp`)} srcSet={set('webp')} sizes={sizes} width={w} height={h} alt={alt} decoding="async"
        loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} style={position ? { objectPosition: position } : undefined} />
    </picture>
  )
}
