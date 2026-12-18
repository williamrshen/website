import { profile } from '../data/profile'
import { Logo } from './Logo'
import styles from './NotFound.module.css'

// Neighboring tile outlines fade out from the empty plot, like the garden grid.
const neighbors = [
  [-80, -40], [0, -80], [80, -40], [-160, 0], [160, 0], [-80, 40], [0, 80], [80, 40],
]

const tile = (dx: number, dy: number) => `M${120 + dx} ${60 + dy} ${200 + dx} ${100 + dy} ${120 + dx} ${140 + dy} ${40 + dx} ${100 + dy}Z`

const plotColors = {
  daylight: {
    grid: '#7b9757', gridOpacity: 0.35,
    left: '#8a9f68', right: '#9db07a', top: '#b3c391',
    soil: '#a08462', stem: '#698250', leafLeft: '#8eaa66', leafRight: '#779858',
  },
  evening: {
    grid: '#c3e091', gridOpacity: 0.3,
    left: '#54613f', right: '#606b4a', top: '#6d7758',
    soil: '#62503c', stem: '#4a5d38', leafLeft: '#647947', leafRight: '#546c3e',
  },
}

export function NotFound() {
  const evening = document.documentElement.dataset.theme === 'evening'
  const colors = evening ? plotColors.evening : plotColors.daylight

  return (
    <main className={styles.page}>
      <a className={styles.brand} href="/" aria-label={`${profile.name} home`}>
        <Logo />{evening ? profile.alias : profile.wordmark}<span className={styles.dot}>.</span>
      </a>
      <svg className={styles.plot} viewBox="-60 -40 360 240" aria-hidden="true">
        <defs>
          <radialGradient id="grid-fade">
            <stop offset="35%" stopColor="#fff" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="grid-mask"><rect x="-60" y="-40" width="360" height="240" fill="url(#grid-fade)" /></mask>
        </defs>
        <g mask="url(#grid-mask)" fill="none" stroke={colors.grid} strokeOpacity={colors.gridOpacity}>
          {neighbors.map(([dx, dy]) => <path key={`${dx},${dy}`} d={tile(dx, dy)} />)}
        </g>
        <path d="M40 100 120 140v12L40 112Z" fill={colors.left} />
        <path d="m120 140 80-40v12l-80 40Z" fill={colors.right} />
        <path d={tile(0, 0)} fill={colors.top} />
        <ellipse cx="120" cy="101" rx="13" ry="5" fill={colors.soil} opacity="0.75" />
        <path d="M120 100V74" stroke={colors.stem} strokeWidth="3" strokeLinecap="round" />
        <path d="M120 86c-12 0-19-6-20-15 11-1 19 5 20 15Z" fill={colors.leafLeft} />
        <path d="M120 79c2-11 10-17 21-16-1 10-9 16-21 16Z" fill={colors.leafRight} />
      </svg>
      <p className={styles.eyebrow}>404 · Page not found</p>
      <h1>Nothing's grown here yet.</h1>
      <p className={styles.copy}>This page may have moved, or it was never planted.</p>
      <a className={styles.home} href="/">Back to the garden <span aria-hidden="true">↗</span></a>
    </main>
  )
}
