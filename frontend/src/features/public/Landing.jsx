import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import Brand from '../../components/ui/Brand'
import BrandLogo from '../../components/ui/BrandLogo'
import Icon from '../../components/ui/Icon'
import { asset } from '../../components/ui/asset'
import Picture from '../../components/ui/Picture'
import ThemeToggle from '../../components/ui/ThemeToggle'
import useReveal from '../../hooks/useReveal'
import AmbientClip from './AmbientClip'
import HeroVideo from './HeroVideo'
import TryOnDemo from './TryOnDemo'
import './landing.css'

/* Every image is a licensed photograph or clip, listed in /assets/{brand,videos}/CREDITS.md. App screens are real captures of a demo shop. */

const NAV = [['#essayage', 'Essayage IA'], ['#publication', 'Publication'], ['#gestion', 'Stock et ventes'], ['#questions', 'Questions']]

const CAPABILITIES = [
  { href: '#essayage', image: 'cap-essayage', title: 'Faites porter vos pièces', text: 'Une photo de personne, un article de votre stock : l\'IA crée l\'image du vêtement porté.', more: 'L\'essayage virtuel' },
  { href: '#publication', image: 'cap-publication', title: 'Publiez sur vos réseaux', text: 'Post, story ou vidéo : préparez, programmez et suivez Instagram, Facebook et TikTok au même endroit.', more: 'La publication' },
  { href: '#gestion', image: 'cap-gestion', title: 'Gérez votre boutique', text: 'Stock, caisse, acomptes, retours et fiches clientes, à jour après chaque vente.', more: 'Stock et ventes' },
]

const STEPS = [
  ['Créez votre boutique', 'Votre nom, celui de la boutique, une adresse e‑mail : votre espace est ouvert.', 'etape-boutique', 'Une commerçante crée son espace sur un ordinateur portable, dans sa boutique'],
  ['Ajoutez vos pièces', 'Une photo, un prix, une quantité. Le catalogue sert ensuite à la caisse, aux essayages et aux publications.', 'etape-pieces', 'Une robe sur mannequin photographiée au téléphone'],
  ['Essayez, publiez, vendez', 'Lancez un premier essayage, programmez la publication, encaissez depuis l\'ordinateur ou le téléphone.', 'etape-vente', 'Une vendeuse remet son achat à une cliente au comptoir'],
]

const TRYON = [
  ['camera', 'Une photo au téléphone suffit', 'Une personne seule, de face, en bonne lumière, qui a donné son accord. Pas besoin de studio.'],
  ['hanger', 'Les pièces de votre catalogue', 'Robes, ensembles, hauts et bas, photographiés à plat ou sur cintre.'],
  ['lock', 'Des photos privées', 'Visibles dans votre boutique seulement, et transmises au service d\'essayage uniquement pour créer l\'image. Vous pouvez les supprimer à tout moment.'],
]
const FORMATS = [['9:16', 'r916', 'Story', 'format-story'], ['4:5', 'r45', 'Post', 'format-post'], ['1:1', 'r11', 'Carré', 'format-carre']]

const PUBLISH = [
  ['edit', 'Un texte prêt à relire', 'L\'IA propose légende et hashtags en français, en arabe ou en darija. Vous gardez le dernier mot.'],
  ['calendar', 'Un calendrier à l\'heure du Maroc', 'Choisissez le jour et l\'heure ; LOOKIA publie et vous dit où en est chaque réseau.'],
  ['chat', 'Toujours une solution', 'Si un réseau ne permet pas l\'envoi direct, l\'image et le texte sont prêts à partager vous-même.'],
]

const MANAGE = [
  ['Caisse', 'Recherche ou douchette, remises, paiements mixtes, monnaie à rendre.'],
  ['Acomptes et crédit', 'Ce que chaque cliente doit encore, avec un rappel WhatsApp prêt à envoyer.'],
  ['Retours et avoirs', 'Article par article, avec remise en stock automatique.'],
  ['Stock et alertes', 'Un seuil par produit, et une alerte avant la rupture.'],
  ['Achats', 'Vos commandes fournisseurs et le prix d\'achat à jour.'],
  ['Équipe', 'Un compte séparé pour la personne qui gère le stock.'],
]

const SHOPS = [
  ['type-robes', 'Robes et prêt-à-porter', 'Une femme en robe longue en lin clair'],
  ['type-caftans', 'Caftans et tenues de fête', 'Une femme assise sur des marches en caftan violet brodé'],
  ['type-chemises', 'Hauts et chemises', 'Une femme en chemise violette rayée'],
  ['type-boutique', 'Multimarques et créatrices', 'Une main parcourt les pièces d\'un portant', true],
]

const FAQ = [
  ['Faut-il un mannequin professionnel ?', 'Non. Une cliente, une amie ou une personne de l\'équipe convient, à condition qu\'elle ait donné son accord. LOOKIA vous demande de le confirmer à chaque photo importée.'],
  ['L\'essayage est-il fidèle au vêtement ?', 'C\'est une image créée par IA : elle reprend la coupe et la couleur, mais un motif, un logo ou un détail de visage peut légèrement varier. Vérifiez toujours l\'image avant de la publier.'],
  ['LOOKIA publie-t-il vraiment à ma place ?', 'Oui, une fois vos comptes professionnels connectés, dans la limite de ce que Meta et TikTok autorisent. Sinon, tout est préparé et vous publiez en deux gestes depuis l\'application du réseau.'],
  ['Les autres boutiques voient-elles mes données ?', 'Non. Vos produits, vos ventes, vos clientes et vos images ne sont visibles que dans votre boutique. Vous pouvez choisir d\'afficher vos produits dans la vitrine publique.'],
  ['Puis-je travailler depuis mon téléphone ?', 'Oui. La caisse, le catalogue, l\'essayage et les publications sont pensés pour le téléphone comme pour l\'ordinateur.'],
]

const YEAR = new Date().getFullYear()

/** Real capture of the app (demo shop), in a plain frame. */
function Screen({ name, alt, mobile = false }) {
  const [s, l] = mobile ? [390, 780] : [720, 1440]
  const set = (ext) => [s, l].map((x) => `${asset(`app/${name}-${x}.${ext}`)} ${x}w`).join(', ')
  const sizes = mobile ? '260px' : '(max-width: 960px) 92vw, 800px'
  return (
    <picture className={`screen ${mobile ? 'is-phone' : ''}`}>
      <source type="image/avif" srcSet={set('avif')} sizes={sizes} />
      <img src={asset(`app/${name}-${s}.webp`)} srcSet={set('webp')} sizes={sizes} width={mobile ? 390 : 1280} height={800} alt={alt} loading="lazy" decoding="async" />
    </picture>
  )
}

const Points = ({ items }) => (
  <ul className="points">{items.map(([icon, title, text]) => (
    <li key={title}><Icon name={icon} size={20} /><div><h3>{title}</h3><p>{text}</p></div></li>))}</ul>
)

export default function Landing() {
  const [nav, setNav] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [showcase, setShowcase] = useState([])
  const [platform, setPlatform] = useState(null)
  const rootRef = useRef(null)
  useReveal(rootRef)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    api.get('/public/showcase').then((r) => setShowcase(r.data.products || [])).catch(() => {})
    api.get('/public/platform').then((r) => setPlatform(r.data)).catch(() => {})
  }, [])
  useEffect(() => { document.title = 'LOOKIA · Essayage IA, publication et gestion pour les boutiques de mode féminine' }, [])
  useEffect(() => {
    if (!nav) return undefined
    const onKey = (e) => e.key === 'Escape' && setNav(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nav])

  const close = () => setNav(false)
  const signupOpen = platform?.registrations_open !== false
  const start = signupOpen ? ['/inscription', 'Créer ma boutique'] : ['/connexion', 'Se connecter']
  const Start = ({ className = '' }) => <Link to={start[0]} className={`btn btn-primary btn-lg ${className}`}>{start[1]}<Icon name="arrow" /></Link>

  return (
    <div className="lp" ref={rootRef}>
      <a href="#contenu" className="skip-link">Aller au contenu</a>

      <header className={`lp-nav ${scrolled || nav ? 'is-solid' : ''}`} data-theme={scrolled || nav ? undefined : 'dark'}>
        <div className="lp-wrap">
          <Brand onClick={close} tagline={false} />
          <nav className="lp-links" aria-label="Navigation principale">{NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}</nav>
          <div className="lp-nav-actions">
            <ThemeToggle className="lp-wide" />
            <Link to="/connexion" className="btn btn-ghost lp-wide">Se connecter</Link>
            {signupOpen && <Link to="/inscription" className="btn btn-primary">Créer ma boutique</Link>}
            <button type="button" className="icon-btn lp-burger" onClick={() => setNav(!nav)} aria-expanded={nav} aria-controls="lp-menu" aria-label={nav ? 'Fermer le menu' : 'Ouvrir le menu'}><Icon name={nav ? 'x' : 'menu'} /></button>
          </div>
        </div>
        <div id="lp-menu" className="lp-menu" hidden={!nav}>
          {NAV.map(([href, label]) => <a key={href} href={href} onClick={close}>{label}</a>)}
          <div className="lp-menu-foot"><ThemeToggle /><Link to="/connexion" className="btn btn-outline" onClick={close}>Se connecter</Link></div>
        </div>
      </header>

      <main id="contenu">
        {/* Always on the dark tokens: the text sits on the darkened video in both themes */}
        <section className="hero-stage" data-theme="dark" aria-labelledby="hero-title">
          <HeroVideo />
          <div className="lp-wrap hero">
            <div className="hero-copy">
              <h1 id="hero-title">Vos pièces portées, publiées, <em>vendues.</em></h1>
              <p className="lead">LOOKIA réunit l'essayage virtuel par IA, la publication sur vos réseaux sociaux et la gestion du stock et des clientes, dans un seul outil pour les boutiques de mode féminine.</p>
              <div className="hero-cta">
                <Start />
                <a href="#demarrer" className="btn btn-outline btn-lg">Comment ça marche</a>
              </div>
              <ul className="hero-nets" aria-label="Réseaux pris en charge">
                {[['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok']].map(([k, n]) => <li key={k}><BrandLogo name={k} size={20} />{n}</li>)}
              </ul>
            </div>
            <TryOnDemo />
          </div>
        </section>

        <section className="lp-wrap lp-section" aria-labelledby="cap-title">
          <h2 id="cap-title" className="sr-only">Les trois services de LOOKIA</h2>
          <div className="caps">{CAPABILITIES.map(({ href, image, title, text, more }) => (
            <a key={href} href={href} className="cap"><Picture name={image} sizes="(max-width: 640px) 92vw, (max-width: 960px) 200px, 370px" alt="" /><h3>{title}</h3><p>{text}</p><span className="cap-more">{more}<Icon name="arrow" size={16} /></span></a>))}</div>
        </section>

        <section id="demarrer" className="lp-wrap lp-section" aria-labelledby="start-title">
          <h2 id="start-title">Trois étapes pour commencer</h2>
          <ol className="steps">{STEPS.map(([title, text, image, alt], i) => <li key={title}><Picture name={image} alt={alt} sizes="(max-width: 640px) 92vw, 380px" /><span aria-hidden="true">{i + 1}</span><h3>{title}</h3><p>{text}</p></li>)}</ol>
        </section>

        <section id="essayage" className="lp-section lp-band" aria-labelledby="try-title">
          <div className="lp-wrap split-2">
            <div className="formats" data-reveal>
              {FORMATS.map(([ratio, cls, use, image]) => (
                <figure key={cls} className={cls}><Picture name={image} sizes="(max-width: 960px) 50vw, 310px" alt="" /><figcaption>{use} {ratio}</figcaption></figure>))}
              <small>Photo d'illustration, recadrée aux trois formats</small>
            </div>
            <div>
              <h2 id="try-title">Toute la collection portée, sans organiser de shooting</h2>
              <p className="lead">Choisissez une personne et une pièce : l'image s'affiche avec sa photo de départ pour comparer. Un seul essayage donne ensuite tous les formats de vos réseaux.</p>
              <Points items={TRYON} />
              {platform?.tryon?.available === false && <p className="lp-note"><Icon name="info" size={16} />L'essayage IA est en cours d'activation sur cette plateforme.</p>}
            </div>
          </div>
        </section>

        <section id="publication" className="lp-section lp-dark" aria-labelledby="pub-title">
          <div className="lp-wrap split-2">
            <div>
              <h2 id="pub-title">Du portant au fil d'actualité, sans changer d'outil</h2>
              <p className="lead">Partez d'un essayage, d'une photo de produit ou d'une vidéo. LOOKIA vérifie les règles de chaque réseau avant l'envoi.</p>
              <Points items={PUBLISH} />
            </div>
            <div className="feed" role="img" aria-label="Exemple : une publication préparée dans LOOKIA, programmée sur trois réseaux" data-reveal>
              <article className="post">
                <header><span className="avatar">V</span><span><b>votre.boutique</b><small>Exemple</small></span></header>
                <Picture name="post-feed" sizes="(max-width: 640px) 80vw, 340px" alt="" position="50% 60%" />
                <p>Nouvelle arrivée : le caftan rouge brodé. Essayage en boutique ou commande par message.</p>
              </article>
              <ul className="sched">
                <li><BrandLogo name="instagram" size={20} /><span><b>Instagram</b><small>Vendredi, 18:30</small></span><Icon name="clock" size={16} /></li>
                <li><BrandLogo name="facebook" size={20} /><span><b>Facebook</b><small>Vendredi, 18:30</small></span><Icon name="clock" size={16} /></li>
                <li><BrandLogo name="tiktok" size={20} /><span><b>TikTok</b><small>Samedi, 11:00</small></span><Icon name="clock" size={16} /></li>
              </ul>
            </div>
          </div>
        </section>

        <section id="gestion" className="lp-wrap lp-section" aria-labelledby="man-title">
          <div className="head-2">
            <h2 id="man-title">Le stock, la caisse et les clientes se mettent à jour ensemble</h2>
            <p className="lead">Une vente enregistrée, et tout suit : quantités, paiement, fiche de la cliente, chiffre du jour.</p>
          </div>
          <div className="screens" data-reveal>
            <Screen name="caisse" alt="La caisse de LOOKIA : recherche d'articles, cliente, moyens de paiement et total" />
            <Screen name="produits-mobile" mobile alt="Le catalogue de LOOKIA sur téléphone, avec photos, prix et état du stock" />
          </div>
          <dl className="features">{MANAGE.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
        </section>

        <section className="lp-wrap lp-section" aria-labelledby="shops-title">
          <h2 id="shops-title">Pour toutes les garde-robes</h2>
          <ul className="shops">{SHOPS.map(([name, label, alt, clip]) => <li key={name}>{clip ? <AmbientClip name={name} alt={alt} sizes="(max-width: 640px) 46vw, 290px" label="portant de boutique" /> : <Picture name={name} alt={alt} sizes="(max-width: 640px) 46vw, 290px" />}<span>{label}</span></li>)}</ul>
        </section>

        {showcase.length > 0 && (
          <section id="vitrine" className="lp-wrap lp-section" aria-labelledby="show-title">
            <h2 id="show-title">En ce moment dans les boutiques</h2>
            <div className="shelf">{showcase.map((p) => (
              <article key={p.id}><img src={p.image_url} alt={p.name} loading="lazy" /><h3>{p.name}</h3><p>{Number(p.price).toLocaleString('fr-FR')} {p.currency}<small>{p.shop}</small></p></article>))}</div>
          </section>
        )}

        <section id="questions" className="lp-wrap lp-section faq" aria-labelledby="faq-title">
          <h2 id="faq-title">Vos questions</h2>
          <div>{FAQ.map(([q, a]) => <details key={q}><summary>{q}<Icon name="plus" size={18} /></summary><p>{a}</p></details>)}</div>
        </section>

        <section className="lp-wrap lp-section">
          <div className="final">
            <AmbientClip name="cta-boutique" sizes="(max-width: 960px) 92vw, 460px" label="une femme choisit une robe en boutique" />
            <div>
              <h2>Votre prochaine arrivée mérite d'être vue</h2>
              <p className="lead">Ouvrez votre boutique, ajoutez une première pièce et voyez le résultat.</p>
              <div className="hero-cta"><Start />{signupOpen && <Link to="/connexion" className="btn btn-outline btn-lg">J'ai déjà un compte</Link>}</div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap">
          <Brand />
          <nav aria-label="Pied de page">
            {NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
            <Link to="/connexion">Se connecter</Link>
            <Link to="/confidentialite">Confidentialité</Link>
            <Link to="/conditions">Conditions</Link>
            <a href="/assets/brand/CREDITS.md" target="_blank" rel="noopener">Crédits images</a>
          </nav>
          <small>© {YEAR} LOOKIA</small>
        </div>
      </footer>
    </div>
  )
}
