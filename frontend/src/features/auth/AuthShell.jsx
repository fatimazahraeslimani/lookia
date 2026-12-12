import Brand from '../../components/ui/Brand'
import Icon from '../../components/ui/Icon'
import Picture from '../../components/ui/Picture'
import ThemeToggle from '../../components/ui/ThemeToggle'

/* Images: see /assets/brand/CREDITS.md */
const PHOTOS = { login: ['auth-login', '50% 60%'], register: ['auth-register', '50% 60%'], password: ['auth-password', '50% 40%'], reset: ['auth-reset', '50% 30%'] }

const YEAR = new Date().getFullYear()

/**
 * Shared frame for login / sign-up / password pages: editorial photo panel with slow
 * floating shapes, and a form card that enters with a short staggered rise.
 */
export default function AuthShell({ title, subtitle, children, photo = 'login' }) {
  const [file, pos] = PHOTOS[photo] || PHOTOS.login
  return (
    <div className="auth">
      <aside className="auth-hero">
        <Picture className="auth-hero-img" name={file} sizes="50vw" position={pos} priority />
        <div className="auth-shapes" aria-hidden="true"><i /><i /><i /></div>
        <Brand className="auth-logo" />
        <div className="auth-enter">
          <p className="auth-title">Votre boutique, <em>portée, publiée, suivie.</em></p>
          <ul>
            <li><Icon name="sparkles" /> Vos pièces portées grâce à l'essayage IA</li>
            <li><Icon name="megaphone" /> Vos publications Instagram, Facebook et TikTok</li>
            <li><Icon name="receipt" /> Votre stock, votre caisse et vos clientes</li>
          </ul>
        </div>
        <small>© {YEAR} LOOKIA</small>
      </aside>
      <main className="auth-form">
        <ThemeToggle className="auth-theme" />
        <div className="card auth-enter">
          <Brand className="auth-mobile-brand" />
          <h1>{title}</h1>
          {subtitle && <p className="muted auth-sub">{subtitle}</p>}
          {children}
        </div>
      </main>
    </div>
  )
}
