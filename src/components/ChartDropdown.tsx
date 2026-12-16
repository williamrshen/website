import { useId, useState, type ReactNode } from 'react'
import styles from './ChartDropdown.module.css'

type Props = {
  label: string
  children: ReactNode
}

export function ChartDropdown({ label, children }: Props) {
  const [open, setOpen] = useState(false)
  const contentId = useId()

  return (
    <div className={styles.dropdown}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{label}</span>
        <span className={styles.chevron} aria-hidden="true">↓</span>
      </button>
      {open && (
        <div id={contentId} className={styles.body}>
          {children}
        </div>
      )}
    </div>
  )
}
