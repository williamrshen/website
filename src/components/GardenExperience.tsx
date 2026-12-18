import type { ReactNode } from 'react'
import { contact } from '../data/contact'
import { profile } from '../data/profile'
import type { OpenDetail } from '../data/types'
import type { Season } from '../garden/seasons'
import { useGardenExperience } from '../hooks/useGardenExperience'
import { Logo } from './Logo'
import styles from './GardenExperience.module.css'

type Props = {
  evening: boolean
  season: Season
  dialogOpen: boolean
  onToggleTheme: () => void
  onOpenDetail: OpenDetail
  children?: ReactNode
}

export function GardenExperience({ evening, season, dialogOpen, onToggleTheme, onOpenDetail, children }: Props) {
  const { experience, garden, canvas, targets, label, brand, mode, navigation, hint, cursor } = useGardenExperience(evening, season, dialogOpen, {
    target: styles.target,
  })
  const themeLabel = evening ? 'switch to daytime' : 'switch to evening'

  return (
    <div className={styles.experience} ref={experience}>
      <header className={styles.header}>
        <a
          className={styles.brand}
          ref={brand}
          href="#garden"
          aria-label={`${profile.name} home`}
          onClick={(event) => {
            event.preventDefault()
            window.scrollTo({ top: 0 })
            if (location.hash) history.replaceState(history.state, '', location.pathname + location.search)
          }}
        >
          <Logo />{evening ? profile.alias : profile.wordmark}<span className={styles.brandDot}>.</span>
        </a>
        <button
          type="button"
          className={styles.mode}
          ref={mode}
          id="mode"
          aria-label={themeLabel}
          title={themeLabel}
          onClick={onToggleTheme}
        >
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="3" stroke="currentColor" />
            <path d="M10 1v3m0 12v3M1 10h3m12 0h3M4 4l2 2m8 8 2 2M4 16l2-2m8-8 2-2" stroke="currentColor" />
          </svg>
          <span>{evening ? 'evening' : 'daytime'}</span>
        </button>
        <nav className={styles.navigation} ref={navigation} aria-label="main navigation">
          <a href="#about">about</a>
          <a className={styles.workLink} href="#experience">work</a>
          <a href="#work">projects</a>
          <a className={styles.forFunLink} href="#hobbies">for fun</a>
          <button type="button" className={styles.contactLink} onClick={() => onOpenDetail(contact)}>contact</button>
        </nav>
      </header>
      <section className={styles.garden} ref={garden} id="garden" aria-label="Welcome to my little corner of the internet">
        <div className={styles.surface} data-garden-surface>
          <canvas
            className={styles.world}
            ref={canvas}
            id="world"
            role="img"
            aria-label="An interactive isometric garden with a large voxel oak tree, evergreens, a bench, a footbridge over a little creek, a bed of flowers and mushrooms with one plant for each project, and grass tiles. Move your pointer to illuminate the surrounding grid."
          />
          {/* Links for the oak, pines, and creek are added here by the hook, one per destination. */}
          <div className={styles.targets} ref={targets}>
            <span className={styles.label} ref={label} aria-hidden="true" />
          </div>
          <a className={styles.hint} ref={hint} href="#about" aria-label="Scroll to introduction">
            <span className={styles.down} aria-hidden="true">↓</span>
          </a>
          <div className={styles.edgeFade} aria-hidden="true" />
        </div>
      </section>
      {children}
      <div className={styles.cursor} ref={cursor} data-garden-cursor aria-hidden="true" />
    </div>
  )
}
