import CompareSlider from '../../components/ui/CompareSlider'
import Icon from '../../components/ui/Icon'
import Picture from '../../components/ui/Picture'
import { useRealResult } from './showcase'

const SIZES = '(max-width: 640px) 92vw, (max-width: 1100px) 460px, 480px'

/** Hero: person photo ↔ worn garment (drag to compare), with the garment it started from. Always labelled. */
export default function TryOnDemo() {
  const real = useRealResult()
  return (
    <figure className="demo">
      <div className="demo-frame">
        <CompareSlider peek initial={38} labels={['Photo', 'Essayage']} label="Comparer la photo de départ et l'essayage"
          before={real ? <img src={real.person} alt="Photo de départ" /> : <Picture name="hero-model" sizes={SIZES} priority alt="Photo de départ : une femme en robe ceinturée ivoire" />}
          after={real ? <img src={real.result} alt="La même personne portant la pièce choisie" /> : <Picture name="hero-result" sizes={SIZES} priority alt="La même femme portant la robe ceinturée terracotta" />} />
      </div>
      <div className="demo-garment">
        {real ? <img src={real.garment} alt="" /> : <Picture name="hero-garment" sizes="120px" alt="" />}
        <span><small>Dans votre stock</small><strong>{real ? 'Votre pièce' : 'Robe terracotta'}</strong></span>
      </div>
      <figcaption><Icon name="sparkles" size={14} />{real ? 'Résultat généré par LOOKIA' : 'Démonstration : photo d\'illustration retouchée'}</figcaption>
    </figure>
  )
}
