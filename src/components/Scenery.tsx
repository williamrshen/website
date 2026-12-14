import type { MouseEvent } from 'react'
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
      {openers.map((opener) => {
        const shared = {
          className: styles.opener,
          style: { left: opener.rect.left, top: opener.rect.top, width: opener.rect.width, height: opener.rect.height },
          tabIndex: -1,
          'aria-hidden': true as const,
          'data-label': opener.label,
          'data-align': opener.align,
          'data-scenery-opener': opener.id,
          onMouseDown: (event: MouseEvent) => event.preventDefault(),
        }
        return opener.detail
          ? <button key={opener.id} {...shared} type="button" onClick={() => onOpenDetail(opener.detail)} />
          : <a key={opener.id} {...shared} href={opener.href} />
      })}
    </>
  )
}
