import { useLayoutEffect, useRef, useState } from 'react'
import { gardenPalettes, gardenSeasons } from '../data/garden'
import { scenery as config } from '../data/scenery'
import { buildScenery, type Scenery, type SceneryCanvas, type SceneryFrame, type SceneryOpener } from '../garden/scenery'
import { drawScenery } from '../garden/sceneryCanvas'
import { currentSeason } from '../garden/seasons'

type Piece = { canvas: HTMLCanvasElement; rect: SceneryCanvas; visible: boolean; stale: boolean }

/**
 * Lays the scenery over the element's parent and keeps it fitted: it re-measures the blocks when
 * the page resizes or a block grows (cards expanding, a panel opening), and redraws on a theme
 * change. Canvases are only drawn while on (or near) the screen. Returns the layer and the
 * clickable objects, placed in the parent's pixels.
 */
export function useScenery(evening: boolean) {
  const layer = useRef<HTMLDivElement>(null)
  const [openers, setOpeners] = useState<SceneryOpener[]>([])
  const controller = useRef<{ setEvening(value: boolean): void } | null>(null)

  useLayoutEffect(() => {
    const root = layer.current, container = root?.parentElement
    if (!root || !container) return
    const season = gardenSeasons[currentSeason(location.search, new Date())]
    let night = false, scenery: Scenery | null = null, key = '', frame = 0
    const pieces: Piece[] = []
    const palette = () => gardenPalettes[night ? season.evening : season.daylight]

    const draw = (piece: Piece) => {
      if (!scenery || !piece.visible || !piece.stale) return
      piece.stale = false
      drawScenery(piece.canvas, scenery, piece.rect, palette(), Math.min(window.devicePixelRatio || 1, 2))
    }
    const visibility = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const piece = pieces.find((candidate) => candidate.canvas === entry.target)
        if (!piece) continue
        piece.visible = entry.isIntersecting
        draw(piece)
      }
    }, { rootMargin: '50% 0px' })

    const blocks = () => Object.keys(config.blocks).flatMap((id) => {
      const element = id === 'footer' ? container.querySelector('footer') : document.getElementById(id)
      return element && container.contains(element) ? [{ id, element }] : []
    })
    const measure = (): SceneryFrame | null => {
      const found = blocks()
      if (!found.length) return null
      const box = container.getBoundingClientRect(), column = found[0].element.getBoundingClientRect()
      return {
        width: box.width,
        content: { left: column.left - box.left, right: column.right - box.left },
        blocks: found.map(({ id, element }) => {
          const rect = element.getBoundingClientRect()
          return { id, top: rect.top - box.top, height: rect.height }
        }),
      }
    }
    const layout = () => {
      frame = 0
      const measured = measure(), next = JSON.stringify(measured)
      if (!measured || next === key) return
      key = next
      scenery = buildScenery(config, measured)
      setOpeners(scenery.openers)
      while (pieces.length > scenery.canvases.length) {
        const piece = pieces.pop()!
        visibility.unobserve(piece.canvas)
        piece.canvas.remove()
      }
      scenery.canvases.forEach((rect, index) => {
        let piece = pieces[index]
        if (!piece) {
          const canvas = document.createElement('canvas')
          root.append(canvas)
          piece = pieces[index] = { canvas, rect, visible: false, stale: true }
          visibility.observe(canvas)
        }
        piece.rect = rect
        piece.stale = true
        Object.assign(piece.canvas.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` })
        draw(piece)
      })
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(layout) }

    // The container catches resizes; the blocks catch content growing inside them.
    const resizes = new ResizeObserver(schedule)
    resizes.observe(container)
    for (const { element } of blocks()) resizes.observe(element)
    controller.current = {
      setEvening(value) {
        night = value
        for (const piece of pieces) { piece.stale = true; draw(piece) }
      },
    }
    layout()

    return () => {
      cancelAnimationFrame(frame)
      resizes.disconnect()
      visibility.disconnect()
      for (const piece of pieces) piece.canvas.remove()
      controller.current = null
    }
  }, [])

  useLayoutEffect(() => { controller.current?.setEvening(evening) }, [evening])

  return { layer, openers }
}
