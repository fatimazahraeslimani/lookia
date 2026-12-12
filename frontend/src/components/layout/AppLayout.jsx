import { Fragment, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { indicatorStyle, phoneBar, visibleMenu } from './menu'
import { watchTables } from './stackTables'
import useReveal from '../../hooks/useReveal'
import { useAuth } from '../../context/AuthContext'
import api from '../../api/client'
import Brand from '../ui/Brand'
import Icon from '../ui/Icon'
import { Skeleton } from '../ui'
import ThemeToggle from '../ui/ThemeToggle'

function Avatar({ user, size = 40 }) {
  return user?.avatar_url
    ? <img className="avatar" src={user.avatar_url} alt="" style={{ width: size, height: size, objectFit: 'cover' }} />
    : <span className="avatar" style={{ width: size, height: size }}>{(user?.name || '?').slice(0, 1).toUpperCase()}</span>
}

export default function Layout() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [socialTodo, setSocialTodo] = useState(0)
  const [q, setQ] = useState('')
  const contentRef = useRef(null)
  const burgerRef = useRef(null)
  const closeRef = useRef(null)
  const isStaff = user.role !== 'admin'

  useEffect(() => { setMenuOpen(false) }, [pathname])

  // Drawer: Escape closes it, page scroll is locked, focus moves into it and back to the burger
  useEffect(() => {
    if (!menuOpen) return undefined
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    document.body.classList.add('no-scroll')
    closeRef.current?.focus()
    const burger = burgerRef.current
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('no-scroll')
      burger?.focus()
    }
  }, [menuOpen])

  // A drawer left open while resizing to desktop must not keep the scroll lock
  useEffect(() => {
    const m = window.matchMedia('(min-width: 961px)')
    const on = (e) => e.matches && setMenuOpen(false)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])

  useEffect(() => watchTables(contentRef.current), [])
  useReveal(contentRef)

  // Sliding active indicator: measured from the active link, re-measured on route and size changes
  const navRef = useRef(null)
  const indicatorRef = useRef(null)
  useLayoutEffect(() => {
    const nav = navRef.current
    const ind = indicatorRef.current
    if (!nav || !ind) return undefined
    const raf = { id: 0 }
    const place = () => {
      const box = indicatorStyle(nav.querySelector('.nav-link.is-active'))
      nav.classList.toggle('has-indicator', !!box)
      if (!box) return
      ind.style.setProperty('--y', `${box.y}px`)
      ind.style.setProperty('--h', `${box.h}px`)
      // First placement without sliding from the top, then animate every move
      if (!ind.classList.contains('is-ready')) raf.id = requestAnimationFrame(() => ind.classList.add('is-ready'))
    }
    place()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null
    ro?.observe(nav)
    return () => { cancelAnimationFrame(raf.id); ro?.disconnect() }
  }, [pathname, unread])

  useEffect(() => {
    if (!isStaff) return undefined
    const load = () => api.get('/notifications', { params: { unread: 1 } }).then((r) => setUnread(r.data.unread)).catch(() => {})
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [isStaff, pathname])

  // Publications à traiter (échec, à publier soi-même, compte à reconnecter) : compteur de l'entrée Réseaux sociaux
  useEffect(() => {
    if (user.role !== 'merchant') return undefined
    const load = () => api.get('/publications/summary').then((r) => setSocialTodo(r.data.todo || 0)).catch(() => {})
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [user.role, pathname])

  const items = visibleMenu(user.role)
  // Section heading printed once, above the first visible entry of each section
  const seen = new Set()
  const heading = (it) => {
    if (!it.section || seen.has(it.section)) return null
    seen.add(it.section)
    return it.section === 'Compte' ? <hr className="nav-sep" /> : <div className="nav-label">{it.section}</div>
  }

  const bar = phoneBar[user.role]

  return (
    <div className={`app ${menuOpen ? 'menu-open' : ''} ${bar ? 'has-bar' : ''}`}>
      <a href="#contenu" className="skip-link">Aller au contenu</a>
      <aside id="app-menu" className="sidebar" aria-label="Menu principal">
        <div className="sidebar-head">
          <Brand />
          <button ref={closeRef} type="button" className="icon-btn sidebar-close" onClick={() => setMenuOpen(false)} aria-label="Fermer le menu"><Icon name="x" /></button>
        </div>
        {isStaff && (
          <form className="search sidebar-search" role="search" onSubmit={(e) => { e.preventDefault(); setMenuOpen(false); navigate(`/produits?q=${encodeURIComponent(q)}`) }}>
            <Icon name="search" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un produit…" aria-label="Rechercher un produit" />
          </form>
        )}
        <nav className="nav" ref={navRef} aria-label="Navigation de l'application">
          <span className="nav-indicator" ref={indicatorRef} aria-hidden="true" />
          {items.map((it) => (
            <Fragment key={it.key}>
              {heading(it)}
              <NavLink to={it.path} end={it.path === '/' || it.path === '/admin'} className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}>
                <Icon name={it.icon} /><span>{it.label}</span>
                {it.key === 'notifications' && unread > 0 && <span className="badge-count">{unread}</span>}
                {it.key === 'social' && socialTodo > 0 && <span className="badge-count" title="Publications à traiter">{socialTodo}</span>}
                {it.badge && <span className="nav-badge">{it.badge}</span>}
              </NavLink>
            </Fragment>))}
        </nav>
        <div className="sidebar-theme"><span>Thème</span><ThemeToggle /></div>
        <div className="sidebar-user">
          <Avatar user={user} size={34} />
          <div className="sidebar-user-text"><strong>{user.name}</strong><small>{user.role_label}{user.shop ? ` · ${user.shop}` : ''}</small></div>
          <button className="btn-logout" onClick={logout} title="Se déconnecter" aria-label="Se déconnecter"><Icon name="logout" /></button>
        </div>
      </aside>
      <button type="button" className="sidebar-overlay" onClick={() => setMenuOpen(false)} aria-label="Fermer le menu" tabIndex={-1} />
      <div className="main">
        <header className="topbar">
          <button ref={burgerRef} type="button" className="icon-btn burger" onClick={() => setMenuOpen(true)}
            aria-label="Ouvrir le menu" aria-controls="app-menu" aria-expanded={menuOpen}><Icon name="menu" /></button>
          <Brand tagline={false} className="topbar-brand" />
          {isStaff && (
            <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); navigate(`/produits?q=${encodeURIComponent(q)}`) }}>
              <Icon name="search" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un produit (nom ou référence)…" aria-label="Rechercher un produit" />
            </form>
          )}
          <div className="topbar-actions">
            <ThemeToggle className="topbar-theme" />
            {isStaff && <Link to="/notifications" className="icon-btn" aria-label={unread ? `Notifications, ${unread} non lue(s)` : 'Notifications'}><Icon name="bell" />{unread > 0 && <span className="dot-unread" aria-hidden="true" />}</Link>}
            <Link to="/profil" aria-label="Profil" className="topbar-avatar"><Avatar user={user} size={38} /></Link>
          </div>
        </header>
        <main id="contenu" className="content" ref={contentRef} tabIndex={-1}><Suspense fallback={<Skeleton />}><Outlet /></Suspense></main>
      </div>
      {bar && (
        <nav className="phone-bar" aria-label="Accès rapide">
          {bar.map((it) => (
            <NavLink key={it.path} to={it.path} end={it.path === '/'} className={({ isActive }) => `${isActive && !it.main ? 'is-active' : ''} ${it.main ? 'is-main' : ''}`}>
              <span><Icon name={it.icon} size={21} />{it.path === '/notifications' && unread > 0 && <i className="dot-unread" />}</span>{it.label}
            </NavLink>))}
          <button type="button" onClick={() => setMenuOpen(true)} aria-controls="app-menu" aria-expanded={menuOpen}>
            <span><Icon name="menu" size={21} />{socialTodo > 0 && <i className="dot-unread" />}</span>Menu</button>
        </nav>)}
    </div>
  )
}
