import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Brand from '../../components/ui/Brand'
import ThemeToggle from '../../components/ui/ThemeToggle'
import { LEGAL } from './legalTexts'
import './landing.css'

/** Public pages /confidentialite and /conditions (texts in legalTexts.js). */
export default function Legal({ page }) {
  const { title, updated, intro, sections } = LEGAL[page]
  const { hash } = useLocation()
  useEffect(() => { document.title = `${title} · LOOKIA` }, [title])
  useEffect(() => {
    const el = hash && document.getElementById(hash.slice(1))
    if (el) el.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [page, hash])

  return (
    <div className="lp">
      <header className="lp-nav is-solid"><div className="lp-wrap"><Brand tagline={false} /><div className="lp-nav-actions"><ThemeToggle /></div></div></header>
      <main className="lp-wrap legal">
        <h1>{title}</h1>
        <p className="muted">Mise à jour : {updated}</p>
        <p className="lead">{intro}</p>
        {sections.map(([heading, paragraphs, list, id]) => (
          <section key={heading} id={id || undefined}>
            <h2>{heading}</h2>
            {paragraphs.map((t) => <p key={t}>{t}</p>)}
            {list && <ul>{list.map((t) => <li key={t}>{t}</li>)}</ul>}
          </section>))}
      </main>
      <footer className="lp-footer"><div className="lp-wrap"><nav aria-label="Pied de page">
        <Link to="/">Accueil</Link><Link to="/confidentialite">Confidentialité</Link><Link to="/conditions">Conditions</Link>
      </nav></div></footer>
    </div>
  )
}
