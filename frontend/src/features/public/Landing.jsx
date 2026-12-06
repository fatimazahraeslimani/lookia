import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import BrandLogo from '../../components/ui/BrandLogo'
import Icon from '../../components/ui/Icon'
import ThemeToggle from '../../components/ui/ThemeToggle'
import useReveal from '../../hooks/useReveal'
import TryOnShowcase from './TryOnShowcase'
import HeroVideo from './HeroVideo'
import { EXAMPLES, useRealResults } from './showcase'
import './landing.css'

/* Licensed photos (Pexels and Unsplash licences): sources in /assets/photos/CREDITS.md.
   They illustrate inputs, products and posts: none of them is ever presented as an AI try-on result.
   Real LOOKIA results come from /assets/results (see showcase.js). */
const PHOTO = (name) => `/assets/photos/${name}.jpg`
const APP_SHOT = (name) => `/assets/app/${name}.webp`

const NAV = [['#essayage', 'Essayage IA'], ['#partage', 'Partage'], ['#pour-qui', 'Pour qui'], ['#services', 'Services']]

const FLOW = [
  { n: '01', icon: 'camera', title: 'Une photo', text: 'Un mannequin, un membre de l\'équipe ou un client qui donne son accord, pris au téléphone. La photo reste privée.' },
  { n: '02', icon: 'hanger', title: 'Une pièce de votre stock', text: 'Haut, bas, robe ou ensemble : choisissez un article de votre catalogue ou importez sa photo.' },
  { n: '03', icon: 'sparkles', title: 'Le look porté', text: 'L\'IA calcule le tombé, les plis et la lumière. Le résultat se décline en 1:1, 4:5, 9:16 et 16:9 sans nouvelle génération.' },
  { n: '04', icon: 'send', title: 'Partagé partout', text: 'Publiez tout de suite ou programmez sur Instagram, Facebook et TikTok, ou partagez par WhatsApp et téléchargement.' },
]

const AUDIENCE = [
  { tag: 'Femme', name: 'Robes & prêt-à-porter', hint: 'Robes, ensembles, lin, soie', photo: 'product-robe-fluide-ete', pos: '50% 40%' },
  { tag: 'Homme', name: 'Costumes & vestes', hint: 'Blazers, vestes, tenues de cérémonie', photo: 'product-blazer-black-hanger', pos: '50% 55%' },
  { tag: 'Femme · Homme', name: 'Chemises & hauts', hint: 'Chemises, t-shirts, pulls', photo: 'product-chemise-rayee', pos: '50% 62%' },
  { tag: 'Homme', name: 'Casual & denim', hint: 'Jeans, chinos, looks du quotidien', photo: 'product-outfit-khaki-blazer-flatlay', pos: '50% 50%' },
  { tag: 'Mixte', name: 'Basiques & streetwear', hint: 'Sweats, oversize, essentiels', photo: 'boutique-rack-white', pos: '55% 50%' },
  { tag: 'Femme · Homme', name: 'Mode traditionnelle', hint: 'Caftans, djellabas, gandouras', photo: 'product-caftan-violet-brode', pos: '50% 40%' },
]
const SHOP_TYPES = ['Prêt-à-porter', 'Mode femme', 'Mode homme', 'Multimarque', 'Créateur', 'Concept store']

const SOCIAL_POINTS = [
  ['video', 'Posts, Stories, Reels et vidéos', 'Un seul éditeur pour Instagram, Facebook et TikTok, avec la compatibilité vérifiée réseau par réseau.'],
  ['calendar', 'Programmation et suivi', 'Calendrier, publication automatique à l\'heure du Maroc, et l\'état réel de chaque réseau.'],
  ['chat', 'Légendes et hashtags par l\'IA', 'En français, en arabe ou en darija. Vous gardez toujours le dernier mot.'],
  ['share', 'Toujours un plan B', 'Partage via le téléphone, WhatsApp, téléchargement ou lien quand un réseau ne publie pas directement.'],
]

const SERVICES = [
  { key: 'studio', icon: 'studio', title: 'Studio de création', text: 'Posts, carrousels et stories à vos couleurs, avec fonds IA, prix et logo.', accent: true },
  { key: 'caisse', icon: 'collect', title: 'Caisse & paiements', text: 'Scan, remises, paiements mixtes, acomptes, retours et avoirs.' },
  { key: 'stock', icon: 'box', title: 'Stock & alertes', text: 'Variantes taille et couleur, seuils d\'alerte, mouvements.' },
  { key: 'clients', icon: 'users', title: 'Clients & crédit', text: 'Historique, reste à payer et relance WhatsApp en un clic.' },
  { key: 'dashboard', icon: 'chart', title: 'Tableau de bord', text: 'Chiffre d\'affaires, valeur du stock, meilleures ventes et publications.', shot: 'app-dashboard', wide: true },
  { key: 'achats', icon: 'truck', title: 'Achats & fournisseurs', text: 'Commandes, réception et coût d\'achat à jour.' },
  { key: 'equipe', icon: 'shield', title: 'Équipe & accès', text: 'Comptes gestionnaire de stock, données isolées par boutique.' },
]

const TRUST = [
  ['lock', 'Photos privées', 'Le consentement est demandé et les photos de personnes ne sont jamais publiées.'],
  ['sparkles', 'Jamais d\'image truquée', 'Chaque résultat est calculé à partir de vos propres photos.'],
  ['shield', 'Vos données à part', 'Chaque boutique ne voit que ses produits, ses ventes et ses images.'],
  ['globe', 'Pensée pour le Maroc', 'Dirhams, heure du Maroc, textes en darija et relances WhatsApp.'],
]

const YEAR = new Date().getFullYear()

function Logo() {
  return (
    <span className="lp-logo-inner">
      <span className="lp-logo-mark" aria-hidden="true">L</span>
      <span className="lp-logo-text"><strong>LOOKIA</strong><small>Essayage IA · Réseaux sociaux</small></span>
    </span>
  )
}

/** Small UI illustrations for the 4 steps (no photo is ever shown as a result). */
function FlowVisual({ step, results }) {
  if (step === 0) return <img src={PHOTO('tryon-sample-person-marrakech')} alt="" loading="lazy" style={{ objectPosition: '50% 28%' }} />
  if (step === 1) {
    return (
      <div className="lp-flow-pieces" aria-hidden="true">
        {[['product-robe-fluide-ete', '50% 40%', 'Robe'], ['product-blazer-black-hanger', '50% 50%', 'Haut'], ['product-outfit-khaki-blazer-flatlay', '20% 50%', 'Bas']].map(([p, pos, l]) => (
          <figure key={p}><img src={PHOTO(p)} alt="" loading="lazy" style={{ objectPosition: pos }} /><figcaption>{l}</figcaption></figure>))}
      </div>
    )
  }
  if (step === 2) {
    const src = results[0]
    return (
      <div className="lp-ratios" aria-hidden="true">
        {[['9:16', 'r916'], ['4:5', 'r45'], ['1:1', 'r11']].map(([l, k]) => (
          <figure key={k} className={k}>{src ? <img src={src} alt="" loading="lazy" /> : <span><Icon name="shirt" size={18} /></span>}<figcaption>{l}</figcaption></figure>))}
      </div>
    )
  }
  return (
    <div className="lp-flow-share" aria-hidden="true">
      {[['instagram', 'Instagram', 'Publiée'], ['facebook', 'Facebook', 'Publiée'], ['tiktok', 'TikTok', 'Vendredi 18:30']].map(([k, n, s], i) => (
        <span key={k} className="lp-flow-net" style={{ '--d': i }}><BrandLogo name={k} size={18} /><b>{n}</b><small className={i < 2 ? 'is-done' : ''}>{i < 2 ? <Icon name="check" size={12} /> : <Icon name="clock" size={12} />}{s}</small></span>))}
    </div>
  )
}

export default function Landing() {
  const [nav, setNav] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [showcase, setShowcase] = useState(null)
  const [platform, setPlatform] = useState(null)
  const real = useRealResults()
  const rootRef = useRef(null)
  useReveal(rootRef)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    api.get('/public/showcase').then((r) => setShowcase(r.data.products)).catch(() => setShowcase([]))
    api.get('/public/platform').then((r) => setPlatform(r.data)).catch(() => {})
  }, [])
  useEffect(() => { document.title = 'LOOKIA · Essayage virtuel IA et publication sur les réseaux pour boutiques de mode' }, [])
  useEffect(() => {
    if (!nav) return undefined
    const onKey = (e) => e.key === 'Escape' && setNav(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [nav])

  const close = () => setNav(false)
  const signupOpen = platform?.registrations_open !== false
  const startTo = signupOpen ? '/inscription' : '/connexion'
  const startLabel = signupOpen ? 'Créer ma boutique' : 'Se connecter'
  const tryLabel = signupOpen ? 'Lancer mon premier essayage' : 'Se connecter'
  const tryonOff = platform && platform.tryon?.available === false

  // Real LOOKIA results (when provided) replace illustrations in the posts and the final call to action.
  const results = EXAMPLES.filter((e) => real[e.key]).map((e) => e.real.result)
  const postImg = results[0] || PHOTO('product-chemise-rayee')
  const storyImg = results[1] || PHOTO('product-outfit-khaki-blazer-flatlay')

  return (
    <div className="lp" ref={rootRef}>
      <a href="#contenu" className="lp-skip">Aller au contenu</a>

      <header className={`lp-nav ${scrolled ? 'is-scrolled' : ''} ${nav ? 'is-open' : ''}`}>
        <div className="lp-wrap lp-nav-inner">
          <Link to="/" className="lp-logo" onClick={close} aria-label="LOOKIA, accueil"><Logo /></Link>
          <nav className="lp-links" aria-label="Navigation principale">
            {NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          </nav>
          <div className="lp-nav-actions">
            <ThemeToggle />
            <Link to="/connexion" className="lp-btn lp-btn-ghost lp-desktop">Se connecter</Link>
            {signupOpen && <Link to="/inscription" className="lp-btn lp-btn-accent lp-desktop">Essayer gratuitement</Link>}
            <button type="button" className="lp-burger" onClick={() => setNav(!nav)} aria-expanded={nav} aria-controls="lp-menu" aria-label={nav ? 'Fermer le menu' : 'Ouvrir le menu'}><Icon name={nav ? 'x' : 'menu'} /></button>
          </div>
        </div>
        <div id="lp-menu" className="lp-menu" hidden={!nav}>
          {NAV.map(([href, label]) => <a key={href} href={href} onClick={close}>{label}</a>)}
          <div className="lp-menu-theme"><span>Thème</span><ThemeToggle /></div>
          <div className="lp-menu-cta">
            <Link to="/connexion" className="lp-btn lp-btn-ghost" onClick={close}>Se connecter</Link>
            {signupOpen && <Link to="/inscription" className="lp-btn lp-btn-accent" onClick={close}>Essayer gratuitement</Link>}
          </div>
        </div>
      </header>

      <main id="contenu">
        {/* 1. HÉROS : ESSAYAGE IA + PARTAGE */}
        <section className="lp-hero" aria-labelledby="hero-title">
          <HeroVideo
              playlists={{
                wide: ['/assets/videos/8423878-uhd_4096_2160_25fps.mp4'],
                mid: ['/assets/videos/8423878-uhd_4096_2160_25fps.mp4'],
                tall: ['/assets/videos/8423878-uhd_4096_2160_25fps.mp4'],
              }}
              label="Vidéo de présentation de LOOKIA"
              priority
            />
        
          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <span className="lp-eyebrow" data-reveal><span className="lp-star" aria-hidden="true" />Essayage virtuel par IA pour boutiques de mode</span>
              <h1 id="hero-title" data-reveal>Faites porter vos vêtements. <em>Publiez</em> en un clic.</h1>
              <p className="lp-lead" data-reveal>Une photo d'un mannequin ou d'un client, une pièce de votre stock : LOOKIA génère le look porté, prêt pour Instagram, Facebook et TikTok. Femme, homme, du jean au costume.</p>
              <div className="lp-cta" data-reveal>
                <Link to={startTo} className="lp-btn lp-btn-accent lp-btn-lg">{tryLabel} <Icon name="arrow" size={17} /></Link>
                <a href="#essayage" className="lp-btn lp-btn-glass lp-btn-lg"><Icon name="play" size={15} />Voir comment ça marche</a>
              </div>
              {tryonOff && <p className="lp-note lp-note-dark"><Icon name="info" size={15} />Le service d'essayage est en cours d'activation sur cette plateforme.</p>}
              <ul className="lp-proof" data-reveal>
                <li><Icon name="lock" size={15} />Photo privée, avec consentement</li>
                <li><Icon name="sparkles" size={15} />Résultat réel, jamais un montage</li>
                <li><Icon name="layers" size={15} />1:1 · 4:5 · 9:16 · 16:9</li>
              </ul>
            </div>
            <div className="lp-hero-stage" data-reveal>
              <TryOnShowcase startTo={startTo} />
              <div className="lp-float lp-float-a"><BrandLogo name="instagram" size={18} /><span><b>Prêt pour Instagram</b><small>Format 4:5 · 1080 × 1350</small></span></div>
              <div className="lp-float lp-float-b"><Icon name="calendar" size={16} /><span><b>Programmée</b><small>Vendredi 18:30 · TikTok</small></span></div>
            </div>
          </div>
        </section>

        {/* 2. DE LA PHOTO À LA PUBLICATION */}
        <section id="essayage" className="lp-section">
          <div className="lp-wrap">
            <div className="lp-head" data-reveal>
              <span className="lp-kicker">Essayage IA et partage</span>
              <h2>De la photo à la publication, <em>en quatre gestes</em>.</h2>
              <p className="lp-sub">Plus besoin d'un shooting pour chaque nouvelle pièce : LOOKIA habille une vraie photo avec vos vêtements, puis l'envoie sur vos réseaux. Vous gardez le contrôle à chaque étape.</p>
            </div>
            <ol className="lp-flow">
              {FLOW.map((s, i) => (
                <li key={s.n} className="lp-flow-step" data-reveal style={{ '--d': i }}>
                  <div className={`lp-flow-media is-step-${i + 1}`}><FlowVisual step={i} results={results} /></div>
                  <div className="lp-flow-meta"><span className="lp-flow-n">{s.n}</span><span className="lp-flow-ico"><Icon name={s.icon} size={16} /></span></div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>))}
            </ol>
            <div className="lp-flow-bar" data-reveal>
              <ul>
                <li><Icon name="zap" size={16} />Rapide, équilibrée ou haute qualité</li>
                <li><Icon name="clock" size={16} />Suivi en temps réel</li>
                <li><Icon name="download" size={16} />Historique et téléchargement</li>
              </ul>
              <Link to={startTo} className="lp-btn lp-btn-dark lp-btn-lg">Essayer sur mes pièces <Icon name="arrow" size={17} /></Link>
            </div>
          </div>
        </section>

        {/* 3. POUR QUI */}
        <section id="pour-qui" className="lp-section">
          <div className="lp-wrap">
            <div className="lp-head lp-head-split" data-reveal>
              <div><span className="lp-kicker">Pour qui</span><h2>Femme, homme, <em>toutes vos collections</em>.</h2></div>
              <p className="lp-sub">Boutique multimarque, prêt-à-porter, créateur ou concept store : LOOKIA part de votre catalogue, quel qu'il soit.</p>
            </div>
            <div className="lp-audience">
              {AUDIENCE.map((a, i) => (
                <article key={a.name} className="lp-aud" data-reveal style={{ '--d': i % 3 }}>
                  <div className="lp-aud-img"><img src={PHOTO(a.photo)} alt="" loading="lazy" style={{ objectPosition: a.pos }} /><span className="lp-aud-tag">{a.tag}</span></div>
                  <h3>{a.name}</h3>
                  <small className="lp-muted">{a.hint}</small>
                </article>))}
            </div>
            <div className="lp-types" data-reveal>
              <ul aria-label="Types de boutiques">{SHOP_TYPES.map((t) => <li key={t}>{t}</li>)}</ul>
              <p className="lp-fineprint">L'essayage IA prend en charge les hauts, les bas et les robes ou ensembles. Photos d'illustration (Pexels, Unsplash).</p>
            </div>
          </div>
        </section>

        {/* 4. PARTAGE SUR LES RÉSEAUX */}
        <section id="partage" className="lp-social" aria-labelledby="social-title">
          <div className="lp-wrap lp-social-grid">
            <div className="lp-social-copy">
              <span className="lp-kicker lp-kicker-light" data-reveal>Partage</span>
              <h2 id="social-title" data-reveal>Chaque essayage devient <em>une publication</em>.</h2>
              <p className="lp-lead" data-reveal>Du résultat au post en un clic : vos essayages et vos créations sont publiés, programmés et suivis depuis un seul espace.</p>
              <ul className="lp-social-points">
                {SOCIAL_POINTS.map(([icon, title, text], i) => (
                  <li key={title} data-reveal style={{ '--d': i }}><span className="lp-ico"><Icon name={icon} size={18} /></span><span><b>{title}</b><small>{text}</small></span></li>))}
              </ul>
              <div className="lp-networks" data-reveal>
                {[['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok']].map(([k, n]) => <span key={k}><BrandLogo name={k} size={22} />{n}</span>)}
              </div>
            </div>

            <div className="lp-feed" data-reveal aria-label="Exemple de publications préparées avec LOOKIA" role="img">
              <article className="lp-post lp-post-main">
                <header><span className="lp-avatar">M</span><span><b>maison.atlas</b><small>Casablanca</small></span><BrandLogo name="instagram" size={16} /></header>
                <img src={postImg} alt="" loading="lazy" style={{ objectPosition: '50% 55%' }} />
                <div className="lp-post-actions"><Icon name="heart" size={18} /><Icon name="chat" size={18} /><Icon name="send" size={18} /><Icon name="bookmark" size={18} /></div>
                <p><b>maison.atlas</b> Nouvelle collection disponible en boutique et en message privé ✨ <span>#nouvellecollection #mode #casablanca</span></p>
              </article>
              <article className="lp-post lp-post-story">
                <img src={storyImg} alt="" loading="lazy" style={{ objectPosition: '30% 50%' }} />
                <span className="lp-story-bar" aria-hidden="true"><i /><i /><i /></span>
                <span className="lp-story-tag"><BrandLogo name="tiktok" size={14} />Vidéo · 0:12</span>
              </article>
              <div className="lp-chip lp-chip-sched"><Icon name="calendar" size={15} /><span><b>Programmée</b><small>Vendredi 18:30 · heure du Maroc</small></span></div>
              <div className="lp-chip lp-chip-live"><span className="lp-chip-logos"><BrandLogo name="instagram" size={14} /><BrandLogo name="facebook" size={14} /></span><span><b>En ligne</b><small>Instagram et Facebook</small></span></div>
              <img className="lp-feed-phone" src={APP_SHOT('app-studio-post')} alt="" loading="lazy" />
            </div>
          </div>
        </section>

        {/* 5. SERVICES (SECONDAIRES) */}
        <section id="services" className="lp-section">
          <div className="lp-wrap">
            <div className="lp-head lp-head-split" data-reveal>
              <div><span className="lp-kicker">Et aussi</span><h2>Toute votre boutique, <em>au même endroit</em>.</h2></div>
              <p className="lp-sub">Les essayages partent de vos vrais produits : le stock, la caisse et les clients suivent dans la même application.</p>
            </div>
            <div className="lp-bento">
              {SERVICES.map((b, i) => (
                <article key={b.key} className={`lp-tile ${b.wide ? 'is-wide' : ''} ${b.accent ? 'is-accent' : ''}`} data-reveal style={{ '--d': i % 4 }}>
                  <span className="lp-ico"><Icon name={b.icon} size={18} /></span>
                  <h3>{b.title}</h3>
                  <p>{b.text}</p>
                  {b.shot && <div className="lp-tile-shot"><img src={APP_SHOT(b.shot)} alt={`Écran ${b.title} de LOOKIA`} loading="lazy" /></div>}
                </article>))}
            </div>
          </div>
        </section>

        {/* 6. VITRINE (si des boutiques l'ont activée) + CONFIANCE */}
        {showcase?.length > 0 && (
          <section id="vitrine" className="lp-section lp-section-tight">
            <div className="lp-wrap">
              <div className="lp-head" data-reveal><span className="lp-kicker">Vitrine</span><h2>Les dernières pièces <em>de nos boutiques</em>.</h2></div>
              <div className="lp-shelf">
                {showcase.map((p, i) => (
                  <article key={p.id} className="lp-product" data-reveal style={{ '--d': i % 4 }}>
                    <div className="lp-product-img"><img src={p.image_url} alt={p.name} loading="lazy" />{p.category && <span className="lp-product-cat">{p.category}</span>}</div>
                    <div className="lp-product-line"><strong>{p.name}</strong><span>{Number(p.price).toLocaleString('fr-FR')} {p.currency}</span></div>
                    <small className="lp-muted">{p.shop}</small>
                  </article>))}
              </div>
            </div>
          </section>
        )}

        <section className="lp-section lp-section-tight" aria-label="Confiance">
          <div className="lp-wrap">
            <ul className="lp-trust">
              {TRUST.map(([icon, title, text], i) => (
                <li key={title} data-reveal style={{ '--d': i }}><span className="lp-ico"><Icon name={icon} size={18} /></span><b>{title}</b><small>{text}</small></li>))}
            </ul>
          </div>
        </section>

        {/* 7. APPEL FINAL */}
        <section className="lp-section">
          <div className="lp-wrap">
            <div className="lp-final" data-reveal>
              <div className="lp-final-media">
                {results.length === 2
                  ? results.map((src) => <img key={src} src={src} alt="Résultat d'essayage généré par LOOKIA" loading="lazy" />)
                  : <>
                      <img src={PHOTO('product-robe-fluide-ete')} alt="Robe fluide en lin" loading="lazy" />
                      <img src={PHOTO('product-outfit-khaki-blazer-flatlay')} alt="Tenue homme : jean, chemise et veste" loading="lazy" />
                    </>}
              </div>
              <div className="lp-final-body">
                <span className="lp-kicker lp-kicker-light">Votre boutique, version digitale</span>
                <h2>Votre prochaine collection, <em>portée et publiée</em> dès aujourd'hui.</h2>
                <p>Créez votre boutique, ajoutez vos pièces et lancez votre premier essayage. Vous publiez sur vos réseaux dans la foulée.</p>
                <div className="lp-cta">
                  <Link to={startTo} className="lp-btn lp-btn-accent lp-btn-lg">{startLabel} <Icon name="arrow" size={17} /></Link>
                  {signupOpen && <Link to="/connexion" className="lp-btn lp-btn-glass lp-btn-lg">J'ai déjà un compte</Link>}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-grid">
          <div className="lp-footer-brand">
            <span className="lp-logo"><Logo /></span>
            <p>Essayage virtuel par IA, publication sur les réseaux sociaux et gestion de boutique pour les marques de mode.</p>
          </div>
          <nav aria-label="Produit"><strong>Produit</strong>{NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}</nav>
          <nav aria-label="Compte"><strong>Compte</strong><Link to="/connexion">Connexion</Link>{signupOpen && <Link to="/inscription">Inscription</Link>}<Link to="/mot-de-passe-oublie">Mot de passe oublié</Link></nav>
          <nav aria-label="Informations"><strong>Informations</strong><a href="/assets/photos/CREDITS.md" target="_blank" rel="noopener">Crédits photos</a></nav>
        </div>
        <div className="lp-wrap lp-footer-bottom"><span>© {YEAR} LOOKIA</span><span>Photographies : Pexels et Unsplash (licences libres)</span></div>
      </footer>
    </div>
  )
}
