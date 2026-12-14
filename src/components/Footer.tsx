import type { ReactNode } from 'react'
import { seasons, type Season } from '../garden/seasons'
import styles from './Footer.module.css'

const seasonIcons: Record<Season, ReactNode> = {
  // Five-petal blossom
  spring: (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="2.1" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M10 7.8C8.3 5.4 8.6 3 10 3s1.7 2.4 0 4.8m2.1 1.5c1.8-2.3 4.2-2.7 4.7-1.4s-1.5 2.5-4.7 1.4m-1 2.7c2.7 1 3.8 3.2 2.7 4.1s-2.8-.6-2.7-4.1m-2.2 0c.1 3.5-1.6 5-2.7 4.1s0-3.1 2.7-4.1m-1-2.7C4.7 10.4 2.7 9.2 3.2 7.9s2.9-.9 4.7 1.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  // Sun (matches the daytime/evening toggle in the header)
  summer: (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="3.2" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M10 2v2.4m0 11.2V18M2 10h2.4m11.2 0H18M4.3 4.3l1.7 1.7m8 8 1.7 1.7M4.3 15.7 6 14m8-8 1.7-1.7"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  ),
  // Autumn leaf with stem and veins
  autumn: (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.5 15.5C4.5 9 8.5 4.2 15.8 4.2c0 7.3-4.8 11.3-11.3 11.3Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M3.5 16.5 13 7M8.8 11.2V8.4m2.2.6h2.6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  ),
  // Six-point snowflake
  winter: (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 2.2v15.6M3.2 6.1l13.6 7.8m0-7.8L3.2 13.9M8 4l2 1.8L12 4m-4 12 2-1.8 2 1.8M4 8.7l2.2.2-.7 2.1m10.5-2.3-2.2.2.7 2.1M5.5 13l.7-2.1-2.2-.2m10.5 2.3-.7-2.1 2.2-.2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
}

type Props = {
  season: Season
  onSelectSeason: (season: Season) => void
}

export function Footer({ season, onSelectSeason }: Props) {
  return (
    <footer className={styles.footer}>
      <div className={styles.left}>
        <p className={styles.motto}>
          <svg viewBox="0 0 12 16" aria-hidden="true"><path d="M6 1v14M2 5h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          soli deo gloria
        </p>
        <div className={styles.seasons} role="group" aria-label="Garden season">
          {seasons.map((option) => (
            <button
              key={option}
              type="button"
              className={styles.season}
              data-season={option}
              aria-label={option}
              title={option}
              aria-pressed={season === option}
              onClick={() => onSelectSeason(option)}
            >
              {seasonIcons[option]}
            </button>
          ))}
        </div>
      </div>
      <figure className={styles.verse}>
        <blockquote>
          <p>
            But he said to me, <em>“My grace is sufficient for you, for my power is made perfect in weakness.”</em>{' '}
            Therefore I will boast all the more gladly about my weaknesses, so that Christ’s power may rest on me.
          </p>
        </blockquote>
        <figcaption>2 Corinthians 12:9</figcaption>
      </figure>
    </footer>
  )
}
