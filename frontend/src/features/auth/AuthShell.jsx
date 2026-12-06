import { Link } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import ThemeToggle from '../../components/ui/ThemeToggle'

/* Licensed photographs (Pexels License): see /assets/photos/CREDITS.md */
const PHOTOS = {
  login: ['auth-login-ruelle-fes', '50% 72%'],
  register: ['auth-register-ruelle-marrakech', '50% 70%'],
  password: ['auth-password-caftan-blanc', '50% 40%'],
  reset: ['auth-reset-portrait-rouge', '50% 30%'],
}

/**
 * Shared frame for login / sign-up / password pages: editorial photo panel with slow
 * floating shapes, and a form card that enters with a short staggered rise.
 */
export default function AuthShell({ title, subtitle, children, photo = 'login' }) {
  const [file, pos] = PHOTOS[photo] || PHOTOS.login
  return (
    <div className="auth">
      <aside className="auth-hero">
        <img className="auth-hero-img" src={`/assets/photos/${file}.jpg`} alt="" style={{ objectPosition: pos }} fetchPriority="high" />
        <div className="auth-shapes" aria-hidden="true"><i /><i /><i /></div>
        <Link to="/" className="auth-logo"><span className="brand-logo">L</span>LOOKIA</Link>
        <div className="auth-enter">
          <h1>Votre boutique, <em>plus intelligente.</em></h1>
          <p>Stock, ventes, essayage virtuel par IA et réseaux sociaux réunis dans une seule plateforme.</p>
          <ul>
            <li><Icon name="box" /> Produits, stocks et alertes de rupture</li>
            <li><Icon name="cart" /> Ventes, achats, clients et fournisseurs</li>
            <li><Icon name="sparkles" /> Essayage virtuel et visuels Instagram par IA</li>
            <li><Icon name="megaphone" /> Publication Instagram, Facebook et TikTok</li>
          </ul>
        </div>
        <small>© {new Date().getFullYear()} LOOKIA · Smart Store · <span className="auth-credit">Photo : Pexels</span></small>
      </aside>
      <main className="auth-form">
        <ThemeToggle className="auth-theme" />
        <div className="card auth-enter">
          <Link to="/" className="brand auth-mobile-brand" style={{ padding: 0 }}><span className="brand-logo" aria-hidden="true">L</span><span className="brand-text"><strong>LOOKIA</strong><small>Smart Store</small></span></Link>
          <h2>{title}</h2>
          {subtitle && <p className="muted" style={{ margin: '8px 0 24px' }}>{subtitle}</p>}
          {children}
        </div>
      </main>
    </div>
  )
}
