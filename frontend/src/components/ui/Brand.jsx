import { Link } from 'react-router-dom'

/**
 * LOOKIA logo (the only one): an arch with the « L » and the wordmark. Used by the app, the login pages
 * and the homepage. It takes the text colour around it, so it works on light, dark and photo backgrounds.
 */
export default function Brand({ to = '/', onClick, tagline = true, className = '' }) {
  return (
    <Link to={to} className={`brand ${className}`} onClick={onClick} aria-label="LOOKIA, accueil">
      <svg className="brand-mark" viewBox="0 0 32 36" width="30" height="34" aria-hidden="true">
        <path d="M0 16a16 16 0 0 1 32 0v15a5 5 0 0 1-5 5H5a5 5 0 0 1-5-5Z" fill="currentColor" />
        <path d="M12 10.5v15h9.5" fill="none" stroke="var(--brand-cut, var(--bg))" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="brand-text"><strong>LOOKIA</strong>{tagline && <small>Pour les boutiques de mode</small>}</span>
    </Link>
  )
}
