import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import Icon from '../../components/ui/Icon'
import BrandLogo from '../../components/ui/BrandLogo'
import { ErrorState, Modal, useFetch } from '../../components/ui'
import { NAMES, STATUS_LABEL, tabFor } from './social'
import { DEFAULT_TZ, dayKey, timeInTz, toZonedInput, tzLabel } from './time'
import { useHub } from './hub'

const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const EDITABLE = ['draft', 'scheduled', 'failed', 'partial', 'manual_required']
const LEGEND = ['scheduled', 'published', 'partial', 'failed', 'manual_required']

function Event({ p, tz, onOpen }) {
  const at = p.published_at || p.scheduled_at
  return (
    <button type="button" className={`cal-ev st-${p.status}`} onClick={() => onOpen(p)}
      aria-label={`${STATUS_LABEL[p.status]?.[1] || p.status} à ${timeInTz(at, tz)} sur ${p.platforms.map((x) => NAMES[x]).join(', ')} : ${p.caption || 'sans texte'}`}>
      <span className="cal-time">{timeInTz(at, tz)}</span>
      <span className="cal-logos">{p.platforms.map((x) => <BrandLogo key={x} name={x} size={12} />)}</span>
      <span className="cal-cap">{p.caption || (p.content_type === 'story' ? 'Story' : 'Sans texte')}</span>
    </button>)
}

/** Calendrier mensuel (fuseau de la boutique) : programmées et publiées, création en un clic sur un jour, vue liste sur téléphone. */
export default function Calendar() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const tz = user?.timezone || DEFAULT_TZ
  const { openComposer, version } = useHub()
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const start = new Date(month); start.setDate(1 - ((month.getDay() + 6) % 7))
  const end = new Date(start); end.setDate(start.getDate() + 42)
  const { data, loading, error, reload } = useFetch('/publications', { from: iso(start), to: iso(end), per_page: 200 }, [version])
  const drafts = useFetch('/publications', { tab: 'drafts', per_page: 8 }, [version]).data

  const byDay = useMemo(() => {
    const m = {}
    ;(data?.data || []).forEach((p) => { const d = p.published_at || p.scheduled_at; if (d) (m[dayKey(d, tz)] ||= []).push(p) })
    Object.values(m).forEach((list) => list.sort((a, b) => new Date(a.published_at || a.scheduled_at) - new Date(b.published_at || b.scheduled_at)))
    return m
  }, [data, tz])

  const [day, setDay] = useState(null) // day opened from « +2 autres »
  const longDay = (k) => new Date(`${k}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  const [today] = useState(() => toZonedInput(new Date().toISOString(), tz).slice(0, 10))
  const shift = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const open = (p) => (EDITABLE.includes(p.status) ? openComposer({ publication: p }) : navigate(`/reseaux-sociaux/publications?tab=${tabFor(p.status)}`))
  const create = (day) => openComposer({ preset: { when: 'schedule', scheduled_local: `${day}T10:00` } })
  const monthDays = cells.filter((d) => d.getMonth() === month.getMonth()).map(iso).filter((k) => byDay[k])

  return (
    <section className="hub-page">
      <div className="cal-toolbar">
        <div className="row">
          <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Mois précédent"><Icon name="left" /></button>
          <h2 className="cal-month">{month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h2>
          <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="Mois suivant"><Icon name="right" /></button>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setMonth(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })}>Aujourd'hui</button>
        </div>
        <ul className="cal-legend" aria-label="Légende">
          {LEGEND.map((s) => <li key={s}><i className={`st-${s}`} />{STATUS_LABEL[s][1]}</li>)}
        </ul>
      </div>
      <p className="muted small" style={{ marginBottom: 10 }}>Heures affichées en {tzLabel(tz)}. Cliquez sur un jour pour y programmer une publication.</p>

      {error && !data ? <ErrorState error={error} onRetry={reload} /> : (
        <div className="cal-layout">
          <div className={`cal-wrap ${loading ? 'is-loading' : ''}`}>
            <div className="cal" role="grid" aria-label="Calendrier des publications">
              {DAYS.map((d) => <div key={d} className="cal-h" role="columnheader">{d}</div>)}
              {cells.map((d) => {
                const k = iso(d)
                const past = k < today
                return (
                  <div key={k} role="gridcell" className={`cal-d ${d.getMonth() !== month.getMonth() ? 'out' : ''} ${k === today ? 'today' : ''} ${past ? 'past' : ''}`}>
                    <div className="cal-dhead">
                      <span className="cal-n">{d.getDate()}</span>
                      {!past && <button type="button" className="cal-add" onClick={() => create(k)} aria-label={`Programmer une publication le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}><Icon name="plus" size={13} /></button>}
                    </div>
                    {(byDay[k] || []).slice(0, 3).map((p) => <Event key={p.id} p={p} tz={tz} onOpen={open} />)}
                    {(byDay[k] || []).length > 3 && <button type="button" className="cal-more" onClick={() => setDay(k)}>+{byDay[k].length - 3} autre{byDay[k].length > 4 ? 's' : ''}</button>}
                  </div>)
              })}
            </div>

            {/* Téléphone : liste des jours du mois qui ont des publications */}
            <div className="cal-agenda">
              {!monthDays.length ? <p className="muted">Aucune publication ce mois-ci.</p> : monthDays.map((k) => (
                <div key={k} className="cal-agenda-day">
                  <h3>{longDay(k)}</h3>
                  {byDay[k].map((p) => <Event key={p.id} p={p} tz={tz} onOpen={open} />)}
                </div>))}
              <button type="button" className="btn btn-outline" onClick={() => create(today)}><Icon name="calendarplus" />Programmer une publication</button>
            </div>
          </div>

          <aside className="card cal-side">
            <h3>Brouillons sans date</h3>
            {!drafts ? <p className="muted small">Chargement…</p> : !drafts.data.length ? <p className="muted small">Aucun brouillon.</p> : (
              <ul className="cal-drafts">
                {drafts.data.filter((p) => !p.scheduled_at).map((p) => (
                  <li key={p.id}><button type="button" onClick={() => openComposer({ publication: p, preset: {} })}>
                    {p.cover_url || p.image_url ? <img src={p.cover_url || p.image_url} alt="" /> : <span className="thumb"><Icon name="image" /></span>}
                    <span><span className="cal-logos">{p.platforms.map((x) => <BrandLogo key={x} name={x} size={12} />)}</span><small>{p.caption || 'Sans texte'}</small></span>
                  </button></li>))}
              </ul>)}
          </aside>
        </div>
      )}
      {day && <Modal title={`Publications du ${longDay(day)}`} onClose={() => setDay(null)}
        footer={day >= today && <button type="button" className="btn btn-primary" onClick={() => { setDay(null); create(day) }}><Icon name="plus" />Programmer ce jour</button>}>
        <div className="cal-day-list">{(byDay[day] || []).map((p) => <Event key={p.id} p={p} tz={tz} onOpen={(x) => { setDay(null); open(x) }} />)}</div>
      </Modal>}
    </section>
  )
}
