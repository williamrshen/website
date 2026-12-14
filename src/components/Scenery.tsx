import type { OpenDetail } from '../data/types'
import { useScenery } from '../hooks/useScenery'
import styles from './Scenery.module.css'

type Props = { evening: boolean; onOpenDetail: OpenDetail }

/** Decorative scenery down the page (see `src/data/scenery.ts`), laid over its parent. */
export function Scenery({ evening, onOpenDetail }: Props) {
  const { layer, openers } = useScenery(evening)
  return (
    <>
      <div className={styles.scenery} ref={layer} data-scenery aria-hidden="true" />
      {/* Pointer shortcuts only: what they open has its own labelled control on the page. */}
      {openers.map(({ id, label, detail, rect }) => (
        <button
          key={id}
          className={styles.opener}
          style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          data-label={label}
          data-scenery-opener={id}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onOpenDetail(detail)}
        />
      ))}
    </>
  )
}
