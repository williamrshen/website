import type { RefObject } from 'react'
import { cubingSnapshot, getCubingView, type CubingSource } from '../data/cubing'
import type { Detail } from '../data/types'
import { ChartDropdown } from './ChartDropdown'
import { CubingControls, CubingExtras } from './CubingStats'
import { CubingProgression } from './CubingProgression'
import cubingStyles from './CubingStats.module.css'
import { DetailPanel } from './DetailPanel'

type Props = {
  baseDetail: Detail
  source: CubingSource
  eventId: string
  onSourceChange: (source: CubingSource) => void
  onEventChange: (eventId: string) => void
  id: string
  titleId: string
  panelRef: RefObject<HTMLDivElement | null>
  onClose: () => void
}

export function CubingPanel({
  baseDetail, source, eventId, onSourceChange, onEventChange, id, titleId, panelRef, onClose,
}: Props) {
  const view = getCubingView(source, eventId)
  return (
    <DetailPanel
      detail={{ ...baseDetail, stats: view.stats, note: view.note }}
      itemKey="speedcubing"
      id={id}
      titleId={titleId}
      panelRef={panelRef}
      onClose={onClose}
      contentClassName={cubingStyles.detail}
      beforeStats={(
        <CubingControls
          source={source}
          eventId={eventId}
          snapshot={cubingSnapshot}
          onSourceChange={onSourceChange}
          onEventChange={onEventChange}
          emptyMessage={view.emptyMessage}
          announcement={view.announcement}
        />
      )}
      afterStats={(
        <>
          <CubingExtras stats={view.extraStats} />
          <ChartDropdown label="PB progression">
            <CubingProgression
              key={`${source}-${eventId}`}
              histories={view.progression}
              metrics={view.progressionMetrics}
              updatedAt={view.updatedAt}
            />
          </ChartDropdown>
        </>
      )}
    />
  )
}
