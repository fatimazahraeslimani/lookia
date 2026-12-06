import { useTheme } from '../../context/ThemeContext'
import Icon from './Icon'

const OPTIONS = [
  ['light', 'sun', 'Thème clair'],
  ['dark', 'moon', 'Thème sombre'],
  ['system', 'monitor', 'Thème système'],
]

/** Light / Dark / System switch (segmented control). */
export default function ThemeToggle({ className = '' }) {
  const { pref, setPref } = useTheme()
  return (
    <div className={`seg seg-icons ${className}`} role="radiogroup" aria-label="Thème">
      {OPTIONS.map(([k, icon, label]) => (
        <button key={k} type="button" role="radio" aria-checked={pref === k} aria-label={label} title={label}
          className={pref === k ? 'is-active' : ''} onClick={() => setPref(k)}>
          <Icon name={icon} size={16} />
        </button>
      ))}
    </div>
  )
}
