/*
 * Dates des publications dans le fuseau de la boutique (Africa/Casablanca par défaut), quel que soit
 * le fuseau de l'appareil : une boutique de Casablanca qui programme depuis l'étranger publie à l'heure du Maroc.
 * Le serveur reçoit et renvoie des dates UTC (ISO 8601).
 */

export const DEFAULT_TZ = 'Africa/Casablanca'

const partsOf = (date, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]))
  return { ...p, hour: p.hour === 24 ? 0 : p.hour }
}

/** Décalage (ms) du fuseau à cet instant : heure locale du fuseau − UTC. */
function offsetMs(date, tz) {
  const p = partsOf(date, tz)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

const pad = (n) => String(n).padStart(2, '0')

/** Date UTC → valeur d'un champ datetime-local dans le fuseau (« 2026-11-07T10:00 »). */
export function toZonedInput(iso, tz = DEFAULT_TZ) {
  if (!iso) return ''
  const p = partsOf(new Date(iso), tz)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

/** Valeur datetime-local saisie dans le fuseau → ISO UTC (changements d'heure compris). */
export function zonedToUtc(local, tz = DEFAULT_TZ) {
  if (!local) return null
  const [d, t = '00:00'] = local.split('T')
  const [y, m, day] = d.split('-').map(Number)
  const [h, min] = t.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, day, h, min)
  let utc = guess - offsetMs(new Date(guess), tz)
  utc = guess - offsetMs(new Date(utc), tz) // second passage : instant exact autour d'un changement d'heure
  return new Date(utc).toISOString()
}

/** Jour (AAAA-MM-JJ) d'une date dans le fuseau : regroupement du calendrier. */
export function dayKey(iso, tz = DEFAULT_TZ) {
  return toZonedInput(iso, tz).slice(0, 10)
}

export function formatInTz(iso, tz = DEFAULT_TZ, opts = { dateStyle: 'medium', timeStyle: 'short' }) {
  return iso ? new Intl.DateTimeFormat('fr-FR', { timeZone: tz, ...opts }).format(new Date(iso)) : ''
}

export const timeInTz = (iso, tz = DEFAULT_TZ) => formatInTz(iso, tz, { hour: '2-digit', minute: '2-digit' })

export const tzLabel = (tz = DEFAULT_TZ) => (tz === 'Africa/Casablanca' ? 'heure du Maroc' : `fuseau ${tz.split('/').pop().replace(/_/g, ' ')}`)

/** Premier horaire programmable : dans 5 minutes. */
export const minScheduleInput = (tz = DEFAULT_TZ, now = Date.now()) => toZonedInput(new Date(now + 5 * 60000).toISOString(), tz)
