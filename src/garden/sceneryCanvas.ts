import { drawGeometry, drawHalo, drawIslandShadow, drawTile, glowOf, type Surface } from './draw.ts'
import type { Scenery, SceneryCanvas } from './scenery.ts'
import type { Geometry, Palette } from './types.ts'

type Bounds = { left: number; top: number; right: number; bottom: number }

/** Screen bounds of each piece of geometry, computed once per scenery. */
const geometryBounds = new WeakMap<Scenery, Bounds[]>()

function boundsOf(scenery: Scenery): Bounds[] {
  let bounds = geometryBounds.get(scenery)
  if (!bounds) {
    bounds = scenery.geometry.map((item: Geometry) => {
      const corners = item.kind === 'pine'
        ? [[item.x - item.radius, item.y - item.radius, item.z], [item.x + item.radius, item.y + item.radius, item.z],
          [item.x + item.radius, item.y - item.radius, item.z], [item.x - item.radius, item.y + item.radius, item.z],
          [item.x, item.y, item.z + item.height]]
        : [item.x, item.x + item.width].flatMap((x) => [item.y, item.y + item.depth].flatMap((y) => [[x, y, item.z], [x, y, item.z + item.height]]))
      const points = corners.map(([x, y, z]) => scenery.project(x, y, z))
      const xs = points.map((point) => point.x), ys = points.map((point) => point.y)
      return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
    })
    geometryBounds.set(scenery, bounds)
  }
  return bounds
}

const overlaps = (a: Bounds, rect: SceneryCanvas) =>
  a.right >= rect.left && a.left <= rect.left + rect.width && a.bottom >= rect.top && a.top <= rect.top + rect.height

/**
 * Draws the part of the scenery inside `rect` (container pixels) onto a canvas sized to it: the
 * ground, island shadows, every object back to front, then the light from any that glow. Each
 * canvas draws everything that reaches into it, so neighboring canvases join seamlessly.
 */
export function drawScenery(canvas: HTMLCanvasElement, scenery: Scenery, rect: SceneryCanvas, palette: Palette, dpr: number) {
  const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, width, height)
  context.setTransform(dpr, 0, 0, dpr, -rect.left * dpr, -rect.top * dpr)
  const surface: Surface = { context, project: scenery.project, unit: scenery.unit }
  const { unit } = scenery
  for (const tile of scenery.tiles) {
    const center = scenery.project(tile.x + 0.5, tile.y + 0.5)
    if (overlaps({ left: center.x - unit, right: center.x + unit, top: center.y - unit * 0.5, bottom: center.y + unit * 0.7 }, rect)) {
      drawTile(surface, tile, palette)
    }
  }
  for (const island of scenery.islands) {
    const center = scenery.project(island.x, island.y), reach = island.radius * unit
    if (overlaps({ left: center.x - reach, right: center.x + reach * 1.5, top: center.y - reach, bottom: center.y + reach }, rect)) {
      drawIslandShadow(surface, island, palette)
    }
  }
  const bounds = boundsOf(scenery)
  scenery.geometry.forEach((item, index) => { if (overlaps(bounds[index], rect)) drawGeometry(surface, item, palette) })
  for (const item of scenery.geometry) {
    const glow = item.kind === 'box' ? glowOf(item.paint, palette) : undefined
    if (!glow || item.kind !== 'box') continue
    // The light stops short of the content column, where there's no canvas to carry it on.
    const center = scenery.project(item.x + item.width / 2, item.y + item.depth / 2, item.z + item.height / 2)
    const radius = Math.min(glow.reach * unit, center.x < scenery.content.left ? scenery.content.left - center.x : center.x - scenery.content.right)
    if (overlaps({ left: center.x - radius, right: center.x + radius, top: center.y - radius, bottom: center.y + radius }, rect)) drawHalo(surface, center, radius, glow.halo)
  }
  context.globalAlpha = 1
}
