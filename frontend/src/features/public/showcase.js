import { useEffect, useState } from 'react'

/*
 * Homepage try-on examples.
 *
 * `real` points to genuine LOOKIA results in /public/assets/results (see README.md there): the
 * person photo sent to the AI, the garment, and the generated image. They are shown only when all
 * three files load. Until then the homepage shows the `demo` inputs (licensed photos, used as
 * inputs only) and an empty result slot: a stock photo is never presented as an AI result.
 */
const RESULT = (name) => `/assets/results/${name}`
const PHOTO = (name) => `/assets/photos/${name}.jpg`

export const EXAMPLES = [
  {
    key: 'femme', label: 'Femme',
    real: { person: RESULT('femme-photo.jpg'), garment: RESULT('femme-piece.jpg'), result: RESULT('femme-resultat.jpg'), piece: 'Robe' },
    demo: { person: PHOTO('tryon-sample-person-marrakech'), personPos: '50% 28%', garment: PHOTO('product-robe-fluide-ete'), garmentPos: '50% 45%', piece: 'Robe' },
  },
  {
    key: 'homme', label: 'Homme',
    real: { person: RESULT('homme-photo.jpg'), garment: RESULT('homme-piece.jpg'), result: RESULT('homme-resultat.jpg'), piece: 'Veste' },
    demo: { person: null, garment: PHOTO('product-blazer-black-hanger'), garmentPos: '50% 50%', piece: 'Veste' },
  },
]

const loads = (src) => new Promise((resolve) => {
  const img = new Image()
  img.onload = () => resolve(img.naturalWidth > 0)
  img.onerror = () => resolve(false)
  img.src = src
})

// Checked once per page load and shared by every component that asks.
let checking = null
const checkAll = () => {
  checking ||= Promise.all(EXAMPLES.map(async (e) => {
    const ok = await Promise.all([e.real.person, e.real.garment, e.real.result].map(loads))
    return [e.key, ok.every(Boolean)]
  })).then(Object.fromEntries)
  return checking
}

/** { femme: true|false, homme: true|false } once known, {} before. */
export function useRealResults() {
  const [real, setReal] = useState({})
  useEffect(() => {
    let alive = true
    checkAll().then((r) => alive && setReal(r))
    return () => { alive = false }
  }, [])
  return real
}
