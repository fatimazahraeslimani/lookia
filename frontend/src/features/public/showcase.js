import { useEffect, useState } from 'react'
import { asset } from '../../components/ui/asset'

/*
 * Homepage try-on demonstration.
 *
 * DEMO: one licensed photograph; the dress of the starting picture is recoloured by retouching. It did not go through
 * the try-on service, so it is always labelled as a demonstration, never as a result.
 * REAL: a genuine customer result, placed in /public/assets/results (see README.md there) with the written
 * consent of the person shown. It replaces the demonstration as soon as its three files load.
 */
const RESULT = (name) => asset(`results/${name}`)
const REAL = { person: RESULT('femme-photo.jpg'), garment: RESULT('femme-piece.jpg'), result: RESULT('femme-resultat.jpg') }

const loads = (src) => new Promise((resolve) => {
  const img = new Image()
  img.onload = () => resolve(img.naturalWidth > 0)
  img.onerror = () => resolve(false)
  img.src = src
})

/** The real example once its three files are known to exist, else null (demonstration). */
export function useRealResult() {
  const [real, setReal] = useState(null)
  useEffect(() => {
    if (import.meta.env.VITE_REAL_TRYON !== '1') return undefined
    let alive = true
    Promise.all(Object.values(REAL).map(loads)).then((ok) => alive && ok.every(Boolean) && setReal(REAL))
    return () => { alive = false }
  }, [])
  return real
}
