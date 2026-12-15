import { useLayoutEffect, useRef, useState } from 'react'
import { gardenPalettes, gardenSeasons } from '../data/garden'
import { scenery as config } from '../data/scenery'
import { buildScenery, type Scenery, type SceneryCanvas, type SceneryFrame, type SceneryOpener } from '../garden/scenery'
import { compositeScenery, drawScenery, hasSceneryEffects } from '../garden/sceneryCanvas'
import type { Season } from '../garden/seasons'

type Piece = {
  canvas: HTMLCanvasElement
  cache: HTMLCanvasElement | null
  rect: SceneryCanvas
  visible: boolean
  stale: boolean
  animated: boolean
}

/**
 * Lays the scenery over the element's parent and keeps it fitted: it re-measures the blocks when
 * the page resizes or a block grows (cards expanding, a panel opening), and redraws on a theme or
 * season change. Canvases are only drawn while on (or near) the screen; ones with live effects
 * cache their static scene and animate only while visible, pausing in background tabs and freezing
 * at t = 0 with reduced motion. Returns the layer and the clickable objects, placed in the
 * parent's pixels.
 */
export function useScenery(evening: boolean, season: Season) {
  const layer = useRef<HTMLDivElement>(null)
  const [openers, setOpeners] = useState<SceneryOpener[]>([])
  const controller = useRef<{ setEvening(value: boolean): void; setSeason(value: Season): void } | null>(null)
  const initial = useRef({ evening, season })

  useLayoutEffect(() => {
    const root = layer.current, container = root?.parentElement
    if (!root || !container) return
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let activeSeason = gardenSeasons[initial.current.season]
    let night = initial.current.evening, scenery: Scenery | null = null, key = ''
    let layoutFrame = 0, animFrame = 0
    const pieces: Piece[] = []
    const palette = () => gardenPalettes[night ? activeSeason.evening : activeSeason.daylight]
    const currentSeconds = () => (motionQuery.matches ? 0 : performance.now() / 1000)

    const draw = (piece: Piece, seconds = currentSeconds()) => {
      if (!scenery || !piece.visible) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const activePalette = palette()
      if (piece.stale) {
        piece.stale = false
        if (piece.animated) {
          piece.cache ??= document.createElement('canvas')
          drawScenery(piece.cache, scenery, piece.rect, activePalette, dpr)
          compositeScenery(piece.canvas, piece.cache, scenery, piece.rect, activePalette, dpr, seconds)
        } else {
          piece.cache = null
          drawScenery(piece.canvas, scenery, piece.rect, activePalette, dpr)
        }
      } else if (piece.animated && piece.cache) {
        compositeScenery(piece.canvas, piece.cache, scenery, piece.rect, activePalette, dpr, seconds)
      }
    }

    const shouldAnimate = () =>
      !document.hidden && !motionQuery.matches && Boolean(scenery) && pieces.some((piece) => piece.visible && piece.animated)

    const animate = (time: number) => {
      animFrame = 0
      if (!shouldAnimate()) return
      const seconds = time / 1000
      for (const piece of pieces) if (piece.visible && piece.animated) draw(piece, seconds)
      animFrame = requestAnimationFrame(animate)
    }

    const syncAnimation = () => {
      if (!shouldAnimate()) {
        cancelAnimationFrame(animFrame)
        animFrame = 0
      } else if (!animFrame) {
        animFrame = requestAnimationFrame(animate)
      }
    }

    const visibility = new IntersectionObserver((entries) => {
      const seconds = currentSeconds()
      for (const entry of entries) {
        const piece = pieces.find((candidate) => candidate.canvas === entry.target)
        if (!piece) continue
        piece.visible = entry.isIntersecting
        if (piece.visible) draw(piece, seconds)
      }
      syncAnimation()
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
      layoutFrame = 0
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
      const seconds = currentSeconds()
      scenery.canvases.forEach((rect, index) => {
        let piece = pieces[index]
        if (!piece) {
          const canvas = document.createElement('canvas')
          root.append(canvas)
          piece = pieces[index] = { canvas, cache: null, rect, visible: false, stale: true, animated: false }
          visibility.observe(canvas)
        }
        piece.rect = rect
        piece.animated = hasSceneryEffects(scenery!, rect)
        piece.stale = true
        Object.assign(piece.canvas.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` })
        draw(piece, seconds)
      })
      syncAnimation()
    }
    const schedule = () => { if (!layoutFrame) layoutFrame = requestAnimationFrame(layout) }
    const onVisibility = () => syncAnimation()
    const onMotionChange = () => {
      syncAnimation()
      if (motionQuery.matches && !document.hidden) {
        for (const piece of pieces) if (piece.visible && piece.animated) draw(piece, 0)
      }
    }

    // The container catches resizes; the blocks catch content growing inside them.
    const resizes = new ResizeObserver(schedule)
    resizes.observe(container)
    for (const { element } of blocks()) resizes.observe(element)
    document.addEventListener('visibilitychange', onVisibility)
    motionQuery.addEventListener('change', onMotionChange)
    controller.current = {
      setEvening(value) {
        night = value
        const seconds = currentSeconds()
        for (const piece of pieces) { piece.stale = true; draw(piece, seconds) }
      },
      setSeason(value) {
        activeSeason = gardenSeasons[value]
        const seconds = currentSeconds()
        for (const piece of pieces) { piece.stale = true; draw(piece, seconds) }
      },
    }
    layout()

    return () => {
      cancelAnimationFrame(layoutFrame)
      cancelAnimationFrame(animFrame)
      resizes.disconnect()
      visibility.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery.removeEventListener('change', onMotionChange)
      for (const piece of pieces) piece.canvas.remove()
      controller.current = null
    }
  }, [])

  useLayoutEffect(() => { controller.current?.setEvening(evening) }, [evening])
  useLayoutEffect(() => { controller.current?.setSeason(season) }, [season])

  return { layer, openers }
}
