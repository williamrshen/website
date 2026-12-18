import { useEffect, useRef, useState } from 'react'
import mcsrIcon from '../assets/hobbies/mcsr.svg'
import speedcubingIcon from '../assets/hobbies/speedcubing.svg'
import tableTennisIcon from '../assets/hobbies/table-tennis.svg'
import tetrisIcon from '../assets/hobbies/tetris.svg'
import { hobbies, hobbySnapshotDate } from '../data/hobbies'
import type { Detail, Hobby } from '../data/types'
import { clearSectionHash, useDetailPanel, useHashPanel } from '../hooks/useDetailPanel'
import type { CubingSource } from '../data/cubing'
import { DetailPanel } from './DetailPanel'
import split from './DetailPanel.module.css'
import styles from './HobbySection.module.css'

type CubingBundle = {
  CubingPanel: typeof import('./CubingPanel').CubingPanel
  cubingTileMeta: typeof import('../data/cubing').cubingTileMeta
  featuredCubingEvent: string
}
let cubingPromise: Promise<CubingBundle> | null = null
const loadCubing = () => (cubingPromise ??= Promise.all([import('./CubingPanel'), import('../data/cubing')]).then(
  ([{ CubingPanel }, { cubingTileMeta, featuredCubingEvent }]) => ({ CubingPanel, cubingTileMeta, featuredCubingEvent }),
).catch((error) => {
  cubingPromise = null
  throw error
}))

const icons: Record<string, string> = {
  tetris: tetrisIcon,
  mcsr: mcsrIcon,
  'table-tennis': tableTennisIcon,
  speedcubing: speedcubingIcon,
}

const toDetail = (hobby: Hobby): Detail => ({
  kicker: `HOBBY · ${hobby.eyebrow.toUpperCase()}`,
  title: hobby.title,
  description: hobby.blurb,
  stats: hobby.stats,
  history: hobby.history,
  link: hobby.link,
  note: hobby.note ?? `Last updated ${hobbySnapshotDate}`,
})

export function HobbySection() {
  const sectionRef = useRef<HTMLElement>(null)
  const [cubing, setCubing] = useState<CubingBundle | null>(null)
  const [cubingError, setCubingError] = useState(false)
  const [cubingAttempt, setCubingAttempt] = useState(0)
  const [cubingSource, setCubingSource] = useState<CubingSource>('official')
  const [cubingEvent, setCubingEvent] = useState('333')
  const items = hobbies.map((hobby) => hobby.id === 'speedcubing' && cubing
    ? { ...hobby, ...cubing.cubingTileMeta(cubingSource) }
    : hobby)
  // Tiles shrink to just their header in the side list; `hobby-tile` crops (rather than
  // squashes) their snapshots during the morph. See index.css.
  const panel = useDetailPanel(items, 'hobby', {
    transitionClass: 'hobby-tile',
    onClose: () => clearSectionHash('hobbies'),
  })
  useHashPanel('hobbies', items, panel.open)
  const { selected, split: isSplit, itemsRef, panelRef } = panel
  const isCubing = selected?.id === 'speedcubing'

  // The cubing snapshot and progression charts live in their own chunk; fetch it once the
  // section nears the screen (or right away if Speedcubing is opened directly).
  useEffect(() => {
    if (cubing) return
    let active = true
    const fetchNow = () => {
      setCubingError(false)
      void loadCubing().then((module) => {
        if (!active) return
        setCubing(module)
        setCubingEvent((current) => current || module.featuredCubingEvent)
      }).catch(() => {
        if (active) setCubingError(true)
      })
    }
    if (isCubing || cubingAttempt > 0) { fetchNow(); return () => { active = false } }
    const element = sectionRef.current
    if (!element) return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      fetchNow()
    }, { rootMargin: '80% 0px' })
    observer.observe(element)
    return () => { active = false; observer.disconnect() }
  }, [cubing, isCubing, cubingAttempt])

  return (
    <section className={styles.section} ref={sectionRef} id="hobbies" aria-labelledby="hobbies-heading">
      <div className={styles.heading}>
        <h2 id="hobbies-heading">when i've time</h2>
        <span>HOBBIES /</span>
      </div>
      <div className={isSplit ? `${split.split} ${styles.split}` : undefined} {...panel.containerProps}>
        <div className={split.items} ref={itemsRef}>
          <ul className={styles.grid}>
            {items.map((hobby, index) => {
              const [featured] = hobby.stats
              return (
                <li key={hobby.id}>
                  <button {...panel.cardProps(hobby.id)} type="button" className={styles.tile}>
                    <span className={styles.top}>
                      <span className={styles.icon} data-tone={index % 3}><img src={icons[hobby.id]} alt="" /></span>
                      <span>
                        <span className={styles.eyebrow}>{hobby.eyebrow}</span>
                        <span className={styles.title}>{hobby.title}</span>
                      </span>
                    </span>
                    <span className={styles.stat}>
                      <span className={styles.value}>{featured.value}</span>
                      <span className={styles.label}>{featured.label}</span>
                    </span>
                    <span className={styles.more}>View stats <span aria-hidden="true">→</span></span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
        {selected && (isCubing ? (
          cubing ? (
            <cubing.CubingPanel
              baseDetail={toDetail(selected)}
              source={cubingSource}
              eventId={cubingEvent}
              onSourceChange={setCubingSource}
              onEventChange={setCubingEvent}
              id={panel.panelId}
              titleId={panel.panelTitleId}
              panelRef={panelRef}
              onClose={panel.close}
            />
          ) : (
            <DetailPanel
              detail={{
                ...toDetail(selected),
                stats: undefined,
                note: cubingError ? 'Couldn’t load speedcubing stats.' : 'Loading speedcubing stats…',
              }}
              itemKey="speedcubing-loading"
              id={panel.panelId}
              titleId={panel.panelTitleId}
              panelRef={panelRef}
              onClose={panel.close}
              beforeStats={cubingError ? (
                <button
                  type="button"
                  className={styles.retry}
                  onClick={() => setCubingAttempt((attempt) => attempt + 1)}
                >
                  Retry loading stats
                </button>
              ) : undefined}
            />
          )
        ) : (
          <DetailPanel
            detail={toDetail(selected)}
            itemKey={selected.id}
            id={panel.panelId}
            titleId={panel.panelTitleId}
            panelRef={panelRef}
            onClose={panel.close}
          />
        ))}
      </div>
    </section>
  )
}
