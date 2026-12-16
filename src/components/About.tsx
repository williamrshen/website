import { contact } from '../data/contact'
import { profile } from '../data/profile'
import type { OpenDetail } from '../data/types'
import { Portrait } from './Portrait'
import styles from './About.module.css'

export function About({ onOpenDetail }: { onOpenDetail: OpenDetail }) {
  return (
    <section className={styles.hero} id="about" aria-labelledby="intro-heading" tabIndex={-1}>
      <Portrait />
      <div className={styles.intro}>
        <p className={styles.kicker}>WELCOME TO MY GARDEN /</p>
        <h1 id="intro-heading"><em>hello!</em> i'm william</h1>
        <p className={styles.bio}>{profile.bio}</p>
        <div className={styles.now} aria-labelledby="now-heading">
          <h2 className={styles.nowHeading} id="now-heading">now</h2>
          <ul className={styles.nowList}>
            {profile.now.map((group) => (
              <li key={group.heading} className={styles.nowGroup}>
                <span className={styles.nowTitle}>{group.heading}</span>
                <ul className={styles.nowItems}>
                  {group.items.map((item) => (
                    <li key={item.text}>
                      {'code' in item && item.code && <span className={styles.courseCode}>{item.code}</span>}
                      <span>{item.text}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.links}>
          <a className={styles.link} href={profile.resume.href} target="_blank" rel="noopener noreferrer">
            résumé <span aria-hidden="true">↗</span>
            <span className={styles.visuallyHidden}> (PDF, opens in a new tab)</span>
          </a>
          <button className={styles.link} onClick={() => onOpenDetail(contact)}>
            say hello <span aria-hidden="true">↗</span>
          </button>
        </div>
      </div>
    </section>
  )
}
