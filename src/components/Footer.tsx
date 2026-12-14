import { seasons, type Season } from '../garden/seasons'
import styles from './Footer.module.css'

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
          <span className={styles.seasonLabel} aria-hidden="true">season /</span>
          {seasons.map((option) => (
            <button
              key={option}
              type="button"
              className={styles.season}
              aria-pressed={season === option}
              onClick={() => onSelectSeason(option)}
            >
              {option}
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
