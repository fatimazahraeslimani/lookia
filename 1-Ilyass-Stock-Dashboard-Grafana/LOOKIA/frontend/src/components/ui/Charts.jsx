import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Filler, Tooltip, Legend } from 'chart.js'
import { Bar, Doughnut, Line } from 'react-chartjs-2'
import { useTheme } from '../../context/ThemeContext'

/*
 * Charts (Chart.js). Thin marks (2px lines, rounded bar ends), recessive grid, axis/legend
 * text in text colours, one y-axis, hover tooltips, categorical colours in a fixed order.
 * Colours come from the design tokens (--chart-*, --text…) of the active theme, and every
 * chart re-renders when the theme changes (light / dark / system).
 */
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Filler, Tooltip, Legend)
ChartJS.defaults.font.family = 'Geist, system-ui, sans-serif'
ChartJS.defaults.font.size = 12

const css = (name, fallback) => {
  if (typeof window === 'undefined') return fallback
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}
const alpha = (hex, a) => {
  const h = hex.replace('#', '')
  if (h.length !== 6) return hex
  const n = parseInt(h, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

/** Palette of the active theme (recomputed on every render after a theme change). */
function usePalette() {
  const { theme } = useTheme()
  const p = {
    theme,
    c1: css('--chart-1', '#b5532f'), c2: css('--chart-2', '#2f5f9e'), c3: css('--chart-3', '#2e7a4e'),
    grid: css('--chart-grid', '#ece6db'), text: css('--muted', '#6b645a'), text2: css('--text-2', '#4a453e'),
    surface: css('--surface', '#ffffff'), tooltipBg: css('--toast-bg', '#1c1a17'), tooltipText: css('--toast-text', '#f5f0e8'),
  }
  // Extra categorical colours (doughnut): fixed order, never cycled
  p.series = [p.c1, p.c2, p.c3, css('--chart-4', '#c99a4b'), css('--chart-5', '#8a6fb3'), css('--chart-6', '#3f8f8a'), css('--chart-7', '#b5566e')]
  return p
}

const short = (d) => (d.length === 10 ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : d)
const month = (d) => (/^\d{4}-\d{2}$/.test(d) ? new Date(`${d}-01`).toLocaleDateString('fr-FR', { month: 'short' }) : d)

function baseOptions(p) {
  const tooltip = {
    backgroundColor: p.tooltipBg, titleColor: p.tooltipText, bodyColor: p.tooltipText, padding: 10, cornerRadius: 8,
    displayColors: true, boxPadding: 4, titleFont: { weight: '600' },
  }
  return {
    tooltip,
    legend: { display: true, position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 16, color: p.text2 } },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false }, // hovering anywhere in a column shows its values
      plugins: { legend: { display: false }, tooltip },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 16, color: p.text } },
        y: { beginAtZero: true, grid: { color: p.grid }, border: { display: false }, ticks: { padding: 8, maxTicksLimit: 5, color: p.text } },
      },
    },
  }
}

export function SalesLine({ series, currency, small = false }) {
  const p = usePalette()
  const { options, tooltip } = baseOptions(p)
  return <div className={`chart-box ${small ? 'chart-box-sm' : ''}`}><Line key={p.theme}
    options={{ ...options, plugins: { ...options.plugins, tooltip: { ...tooltip, displayColors: false, callbacks: { label: (c) => `${c.parsed.y.toLocaleString('fr-FR')} ${currency}` } } } }}
    data={{ labels: series.labels.map(short), datasets: [{
      data: series.values, borderColor: p.c1, borderWidth: 2, backgroundColor: alpha(p.c1, 0.12), fill: true,
      cubicInterpolationMode: 'monotone', // smooth but never overshoots below zero
      pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: p.surface, pointHoverBackgroundColor: p.c1,
    }] }} /></div>
}

export function MarketingBars({ series, small = false }) {
  const p = usePalette()
  const { options, legend } = baseOptions(p)
  const bar = { borderRadius: 4, borderSkipped: 'start', maxBarThickness: 18, borderWidth: 0 }
  return <div className={`chart-box ${small ? 'chart-box-sm' : ''}`}><Bar key={p.theme} options={{ ...options, plugins: { ...options.plugins, legend } }}
    data={{ labels: series.labels.map(month), datasets: [
      { label: 'Publications', data: series.pubs, backgroundColor: p.c1, ...bar },
      { label: 'J\'aime', data: series.likes, backgroundColor: p.c2, ...bar },
      { label: 'Vues', data: series.views, backgroundColor: p.c3, ...bar },
    ] }} /></div>
}

export function CategoryDoughnut({ rows }) {
  const p = usePalette()
  const { legend, tooltip } = baseOptions(p)
  return <div className="chart-box"><Doughnut key={p.theme} options={{ responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend, tooltip } }}
    data={{ labels: rows.map((r) => r.name), datasets: [{ data: rows.map((r) => Number(r.value || 0)), backgroundColor: p.series, borderColor: p.surface, borderWidth: 2, hoverOffset: 4 }] }} /></div>
}
