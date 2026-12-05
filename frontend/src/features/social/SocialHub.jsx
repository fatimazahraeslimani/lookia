import { useCallback, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import Icon from '../../components/ui/Icon'
import BrandLogo from '../../components/ui/BrandLogo'
import { useFetch } from '../../components/ui'
import Composer from './Composer'
import { NAMES, PLATFORMS, tabFor } from './social'
import './social.css'

/**
 * « Réseaux sociaux » : one place for Instagram, Facebook and TikTok.
 * Header: connected accounts (official logos) and the two main actions; tabs: Publications, Créer, Calendrier, Comptes.
 * The publication editor (Composer) lives here so every tab can open it and refresh after a save.
 */
export default function SocialHub() {
  const navigate = useNavigate()
  const [version, setVersion] = useState(0)
  const accounts = useFetch('/social/accounts', null, [version])
  const summary = useFetch('/publications/summary', null, [version]).data
  const [composer, setComposer] = useState(null)
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  const openComposer = useCallback((opts = {}) => setComposer(opts), [])

  const saved = (pub) => {
    setComposer(null)
    refresh()
    if (pub) navigate(`/reseaux-sociaux/publications?tab=${tabFor(pub.status)}`)
  }

  const list = accounts.data?.accounts || []
  const byPlatform = (p) => list.filter((a) => a.platform === p)

  return (
    <div className="hub">
      <header className="hub-head">
        <div className="hub-title">
          <span className="page-eyebrow">Réseaux sociaux</span>
          <h1>Instagram, Facebook et TikTok, au même endroit</h1>
          <p>Créez vos visuels, programmez et publiez sur vos trois réseaux, puis suivez ce qui est en ligne.</p>
        </div>
        <div className="hub-side">
          <ul className="hub-accounts" aria-label="Comptes connectés">
            {PLATFORMS.map((p) => {
              const accs = byPlatform(p)
              const ok = accs.some((a) => a.status === 'connected')
              const expired = accs.some((a) => a.status === 'expired')
              return (
                <li key={p}>
                  <Link to="/reseaux-sociaux/comptes" className={`hub-acc ${ok ? 'is-ok' : expired ? 'is-warn' : ''}`}
                    title={ok ? `${NAMES[p]} : ${accs.map((a) => a.account_name).join(', ')}` : `${NAMES[p]} : ${expired ? 'à reconnecter' : 'non connecté'}`}>
                    <BrandLogo name={p} size={22} />
                    <span><strong>{NAMES[p]}</strong><small>{!accounts.data ? '…' : ok ? (accs.find((a) => a.status === 'connected')?.account_name || 'Connecté') : expired ? 'À reconnecter' : 'Non connecté'}</small></span>
                    <i className="hub-dot" aria-hidden="true" />
                  </Link>
                </li>)
            })}
          </ul>
          <div className="row hub-actions">
            <Link className="btn btn-outline" to="/reseaux-sociaux/studio"><Icon name="studio" />Créer un visuel</Link>
            <button type="button" className="btn btn-primary" onClick={() => openComposer({})}><Icon name="plus" />Nouvelle publication</button>
          </div>
        </div>
      </header>

      <nav className="hub-tabs" aria-label="Réseaux sociaux">
        <NavLink to="/reseaux-sociaux/publications" className={({ isActive }) => (isActive ? 'is-active' : '')}>
          <Icon name="megaphone" />Publications{summary?.todo > 0 && <span className="badge-count" aria-label={`${summary.todo} à traiter`}>{summary.todo}</span>}
        </NavLink>
        <NavLink to="/reseaux-sociaux/studio" className={({ isActive }) => (isActive ? 'is-active' : '')}><Icon name="studio" />Créer</NavLink>
        <NavLink to="/reseaux-sociaux/calendrier" className={({ isActive }) => (isActive ? 'is-active' : '')}><Icon name="calendar" />Calendrier</NavLink>
        <NavLink to="/reseaux-sociaux/comptes" className={({ isActive }) => (isActive ? 'is-active' : '')}>
          <Icon name="link" />Comptes{list.some((a) => a.status === 'expired') && <span className="badge-count is-warn" aria-label="Un compte est à reconnecter">!</span>}
        </NavLink>
      </nav>

      <Outlet context={{ openComposer, version, refresh, summary, accounts: accounts.data, reloadAccounts: accounts.reload }} />

      {composer && <Composer {...composer} onClose={() => setComposer(null)} onSaved={saved} />}
    </div>
  )
}
