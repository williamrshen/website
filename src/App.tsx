import { lazy, Suspense, useEffect, useState } from 'react'
import { About } from './components/About'
import { CardSection } from './components/CardSection'
import { DetailDialog } from './components/DetailDialog'
import { Footer } from './components/Footer'
import { GardenExperience } from './components/GardenExperience'
import { HobbySection } from './components/HobbySection'
import { experience } from './data/experience'
import { projects } from './data/projects'
import type { Detail } from './data/types'
import { currentSeason, seasons, type Season } from './garden/seasons'
import styles from './App.module.css'

// Loaded only on viewports wide enough for margin scenes (136px+ on each side of the 1120px column).
const Scenery = lazy(() => import('./components/Scenery').then((module) => ({ default: module.Scenery })))
const SCENERY_QUERY = '(min-width: 1392px)'

const THEME_KEY = 'theme'
const SEASON_KEY = 'season'

function initialSeason(): Season {
  const fromUrl = new URLSearchParams(location.search).get('season')
  if (seasons.includes(fromUrl as Season)) return fromUrl as Season
  try {
    const saved = sessionStorage.getItem(SEASON_KEY)
    if (seasons.includes(saved as Season)) return saved as Season
  } catch { /* storage unavailable */ }
  return currentSeason(location.search, new Date())
}

function initialEvening() {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'evening') return true
    if (saved === 'daylight') return false
  } catch { /* storage unavailable */ }
  const hour = new Date().getHours()
  return hour < 8 || hour >= 18
}

function App() {
  const [evening, setEvening] = useState(initialEvening)
  const [season, setSeason] = useState<Season>(initialSeason)
  const [activeDetail, setActiveDetail] = useState<Detail | null>(null)
  const [hasMargins, setHasMargins] = useState(() => window.matchMedia(SCENERY_QUERY).matches)

  useEffect(() => {
    const query = window.matchMedia(SCENERY_QUERY)
    const onChange = () => setHasMargins(query.matches)
    onChange()
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = evening ? 'evening' : 'daylight'
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content', evening ? '#192a29' : '#f3f2e9',
    )
    return () => { delete document.documentElement.dataset.theme }
  }, [evening])

  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#about">Skip to introduction</a>
      <GardenExperience
        evening={evening}
        season={season}
        onToggleTheme={() => {
          const next = !evening
          setEvening(next)
          try { localStorage.setItem(THEME_KEY, next ? 'evening' : 'daylight') } catch { /* ignore */ }
        }}
        onOpenDetail={setActiveDetail}
        dialogOpen={activeDetail !== null}
      >
        <div className={styles.site}>
          {hasMargins && (
            <Suspense fallback={null}>
              <Scenery evening={evening} season={season} onOpenDetail={setActiveDetail} />
            </Suspense>
          )}
          <main>
            <About onOpenDetail={setActiveDetail} />
            <CardSection
              id="experience"
              title="where i've worked"
              meta="EXPERIENCE /"
              items={experience}
              itemNoun="roles"
              onOpenDetail={setActiveDetail}
              layout="panel"
            />
            <CardSection
              id="work"
              title="what i've grown"
              meta="PROJECTS /"
              items={projects}
              itemNoun="projects"
              onOpenDetail={setActiveDetail}
              layout="panel"
              mirrored
            />
            <HobbySection />
          </main>
          <Footer
            season={season}
            onSelectSeason={(next) => {
              setSeason(next)
              try { sessionStorage.setItem(SEASON_KEY, next) } catch { /* ignore */ }
            }}
          />
        </div>
      </GardenExperience>
      <div className={styles.grain} aria-hidden="true" />
      <DetailDialog detail={activeDetail} onClose={() => setActiveDetail(null)} />
    </div>
  )
}

export default App
