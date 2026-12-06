import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import BrandLogo from '../../components/ui/BrandLogo'
import CompareSlider from '../../components/ui/CompareSlider'
import Icon from '../../components/ui/Icon'
import FormatFrame from '../tryon/FormatFrame'
import { FORMATS } from '../tryon/format'
import { EXAMPLES, useRealResults } from './showcase'

const SHOWN_FORMATS = ['square', 'portrait', 'vertical']
const NETWORKS = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok']]

/**
 * Homepage hero demo: person photo + garment → LOOKIA result (before / after slider), output
 * formats, then a share sheet that mirrors the app's ShareDialog. Pure UI on static files: it calls
 * no API. Without a real result (see showcase.js) the result slot stays empty and says so.
 */
export default function TryOnShowcase({ startTo }) {
  const real = useRealResults()
  const [key, setKey] = useState(EXAMPLES[0].key)
  const [format, setFormat] = useState('portrait')
  const [share, setShare] = useState(false)

  const ex = EXAMPLES.find((e) => e.key === key)
  const isReal = real[key] === true
  const img = isReal ? ex.real : ex.demo

  useEffect(() => {
    if (!share) return undefined
    const onKey = (e) => e.key === 'Escape' && setShare(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [share])

  return (
    <div className="lp-show">
      <div className="lp-show-head">
        <span className="lp-show-title"><Icon name="sparkles" size={15} />Essayage IA</span>
        <div className="lp-tabs" role="radiogroup" aria-label="Exemple d'essayage">
          {EXAMPLES.map((e) => (
            <button key={e.key} type="button" role="radio" aria-checked={key === e.key} onClick={() => { setKey(e.key); setShare(false) }}>{e.label}</button>))}
        </div>
      </div>

      <div className="lp-show-inputs">
        <figure>
          {img.person ? <img src={img.person} alt="" style={{ objectPosition: img.personPos }} /> : <span className="lp-show-ph"><Icon name="person" size={22} /></span>}
          <figcaption>Photo</figcaption>
        </figure>
        <span className="lp-show-plus" aria-hidden="true"><Icon name="plus" size={14} /></span>
        <figure>
          <img src={img.garment} alt="" style={{ objectPosition: img.garmentPos }} />
          <figcaption>{img.piece} du stock</figcaption>
        </figure>
      </div>

      <div className="lp-show-stage">
        <div className="lp-show-frame" style={{ '--ar': FORMATS[format].ratio }}>
          {isReal ? (
            <>
              <CompareSlider key={key} peek initial={45} labels={['Photo', 'Essayé par LOOKIA']} label="Comparer la photo d'origine et le résultat LOOKIA"
                before={<FormatFrame src={img.person} format={format} alt="Photo d'origine" />}
                after={<FormatFrame src={img.result} format={format} alt={`Résultat d'essayage LOOKIA : ${img.piece.toLowerCase()} portée`} />} />
              <span className="lp-show-badge"><Icon name="sparkles" size={12} />Résultat généré par LOOKIA</span>
            </>
          ) : (
            <div className="lp-show-pending" role="img" aria-label="Emplacement du résultat d'essayage">
              <span className="lp-scan" aria-hidden="true" />
              <Icon name="shirt" size={26} />
              <b>Le look porté s'affiche ici</b>
              <small>Exemple réel en préparation</small>
            </div>
          )}
        </div>

        {share && (
          <div className="lp-sheet" role="dialog" aria-label="Partager ce look">
            <div className="lp-sheet-head">
              <b>Partager ce look</b>
              <button type="button" className="lp-sheet-x" onClick={() => setShare(false)} aria-label="Fermer"><Icon name="x" size={16} /></button>
            </div>
            <div className="lp-sheet-nets">
              {NETWORKS.map(([k, name]) => (
                <Link key={k} to={startTo}><BrandLogo name={k} size={22} /><span>{name}</span></Link>))}
            </div>
            <div className="lp-sheet-more">
              <Link to={startTo}><Icon name="calendar" size={15} />Programmer</Link>
              <Link to={startTo}><Icon name="share" size={15} />WhatsApp, appareil</Link>
              <Link to={startTo}><Icon name="download" size={15} />Télécharger</Link>
            </div>
            <small>Créez votre boutique pour publier vos propres essayages.</small>
          </div>
        )}
      </div>

      <div className="lp-show-foot">
        <div className="lp-show-formats" role="radiogroup" aria-label="Format de publication">
          {SHOWN_FORMATS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => setFormat(f)}>{FORMATS[f].label}</button>))}
        </div>
        <button type="button" className="lp-show-share" onClick={() => setShare(!share)} aria-expanded={share}>
          <Icon name="send" size={15} />Partager
        </button>
      </div>
    </div>
  )
}
