/**
 * Drawing primitives shared by every garden canvas: the hero garden (`scene.ts`) and the scenery
 * along the page (`scenery.ts`). They paint world geometry onto a 2D context through a projection,
 * so both canvases look the same at any scale.
 */
import type { Project } from './outline.ts'
import type { Faces, Geometry, Island, Paint, Palette, PineLayer, Point, Tile } from './types.ts'

/** Where to draw: a context, the projection from world to its CSS pixels, and one tile's screen size. */
export type Surface = { context: CanvasRenderingContext2D; project: Project; unit: number }

const allFaces: Faces = { top: true, left: true, right: true }

/** Mixes two #rrggbb colors; `amount` 0 keeps `from`, 1 gives `to`. */
export function mix(from: string, to: string, amount: number) {
  const a = parseInt(from.slice(1, 7), 16), b = parseInt(to.slice(1, 7), 16)
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - amount) + ((b >> shift) & 255) * amount)
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`
}

export function shade(hex: string, factor = 1) {
  const color = parseInt(hex.slice(1), 16)
  const channel = (value: number) => Math.min(255, value * factor) | 0
  return `rgb(${channel(color >> 16)},${channel((color >> 8) & 255)},${channel(color & 255)})`
}

export function polygon(context: CanvasRenderingContext2D, points: Point[], fill?: string, stroke?: string) {
  context.beginPath()
  points.forEach((point, index) => {
    if (index) context.lineTo(point.x, point.y)
    else context.moveTo(point.x, point.y)
  })
  context.closePath()
  if (fill) { context.fillStyle = fill; context.fill() }
  if (stroke) { context.strokeStyle = stroke; context.lineWidth = 0.65; context.stroke() }
}

export function paintColor(paint: Paint, palette: Palette) {
  if (typeof paint === 'string') return palette.colors[paint]
  const swatch = palette.swatches[paint.swatch]
  return swatch[paint.index % swatch.length]
}

/** The light a paint gives off in this palette, if any. */
export function glowOf(paint: Paint, palette: Palette) {
  return typeof paint === 'string' ? palette.glow?.[paint] : undefined
}

/** A soft halo of light: `halo` at `center`, fading out over `radius` pixels. */
export function drawHalo({ context }: Surface, center: Point, radius: number, halo: string) {
  if (radius <= 0) return
  const gradient = context.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius)
  gradient.addColorStop(0, halo)
  gradient.addColorStop(1, `${halo.slice(0, 7)}00`)
  context.fillStyle = gradient
  context.fillRect(center.x - radius, center.y - radius, radius * 2, radius * 2)
}

export function drawBox(
  { context, project }: Surface,
  x: number, y: number, z: number,
  width: number, depth: number, height: number,
  paint: Paint, palette: Palette, faces = allFaces,
) {
  const a = project(x, y, z + height)
  const b = project(x + width, y, z + height)
  const c = project(x + width, y + depth, z + height)
  const d = project(x, y + depth, z + height)
  const b0 = project(x + width, y, z)
  const c0 = project(x + width, y + depth, z)
  const d0 = project(x, y + depth, z)
  // Lights keep their full brightness and shed snow.
  const glowing = Boolean(glowOf(paint, palette))
  const color = paintColor(paint, palette), dim = glowing ? 1 : palette.light.box
  if (faces.left) polygon(context, [d, c, c0, d0], shade(color, 0.73 * dim))
  if (faces.right) polygon(context, [b, c, c0, b0], shade(color, 0.88 * dim))
  // Snow covers top faces; water only frosts over.
  const snow = palette.snow && !glowing && mix(color, palette.snow.color, palette.snow.cover * (paint === 'water' || paint === 'waterLight' ? 0.35 : 1))
  if (faces.top) polygon(context, [a, b, c, d], shade(snow || color, 1.09 * dim))
}

/** Draws a shaded 3-face isometric voxel in a literal #rrggbb color (no snow cap). */
export function drawVoxel(
  { context, project }: Surface,
  x: number, y: number, z: number,
  width: number, depth: number, height: number,
  color: string, dim = 1,
) {
  const a = project(x, y, z + height)
  const b = project(x + width, y, z + height)
  const c = project(x + width, y + depth, z + height)
  const d = project(x, y + depth, z + height)
  const b0 = project(x + width, y, z)
  const c0 = project(x + width, y + depth, z)
  const d0 = project(x, y + depth, z)
  polygon(context, [d, c, c0, d0], shade(color, 0.73 * dim))
  polygon(context, [b, c, c0, b0], shade(color, 0.88 * dim))
  polygon(context, [a, b, c, d], shade(color, 1.09 * dim))
}

export function drawPine({ context, project }: Surface, layer: PineLayer, palette: Palette) {
  const { x, y, z, radius, height, tip: lean, tier } = layer
  const a = project(x - radius, y - radius, z)
  const b = project(x + radius, y - radius, z)
  const c = project(x + radius, y + radius, z)
  const d = project(x - radius, y + radius, z)
  const tip = project(x + lean.x, y + lean.y, z + height)
  const dim = palette.light.pine, snow = palette.snow
  // Sloped faces hold less snow than flat tops, so pines are frosted evenly rather than capped.
  const greens = palette.swatches.pine.map((color) => snow ? mix(color, snow.color, snow.cover * 0.35) : color)
  const lit = shade(greens[tier % greens.length], dim), shadowed = shade(greens[(tier + 1) % greens.length], 0.84 * dim)
  // The back faces only peek out above the front ones, so they continue the front halves' colors.
  polygon(context, [a, b, tip], lit)
  polygon(context, [b, c, tip], lit)
  polygon(context, [c, d, tip], shadowed)
  polygon(context, [d, a, tip], shadowed)
}

export function drawGeometry(surface: Surface, item: Geometry, palette: Palette) {
  if (item.kind === 'pine') drawPine(surface, item, palette)
  else drawBox(surface, item.x, item.y, item.z, item.width, item.depth, item.height, item.paint, palette, item.faces)
}

/** One ground tile: grass (with an occasional tuft) if it has any, then its grid cell; `light` brightens it. */
export function drawTile(surface: Surface, tile: Tile, palette: Palette, light = 0) {
  const { context, project } = surface, ground = palette.ground
  const alpha = Math.max(tile.gridFade * 0.85, light * 0.9)
  if (alpha < 0.008 && !tile.grass) return
  if (tile.grass) {
    drawBox(surface, tile.x + 0.045, tile.y + 0.045, -0.15, 0.91, 0.91, 0.145, tile.variation > 0.65 ? 'grassLight' : 'grass', palette)
    if (tile.variation > 0.8) {
      context.globalAlpha = tile.fade * 0.55
      drawBox(surface, tile.x + 0.14, tile.y + 0.14, 0.001, 0.15, 0.18, 0.04, 'grassTuft', palette)
    }
  }
  context.globalAlpha = 1
  const fill = `rgba(${ground.fill},${tile.gridFade * ground.fillGrid + light * ground.fillLight})`
  const stroke = `rgba(${ground.stroke},${alpha * ground.strokeAlpha})`
  polygon(context, [
    project(tile.x, tile.y), project(tile.x + 1, tile.y),
    project(tile.x + 1, tile.y + 1), project(tile.x, tile.y + 1),
  ], fill, stroke)
}

/** The soft shadow under an island. */
export function drawIslandShadow({ context, project, unit }: Surface, island: Island, palette: Palette) {
  const point = project(island.x, island.y), radius = island.radius * unit * 0.72
  context.save()
  context.translate(point.x + unit * 0.5, point.y + unit * 0.15)
  context.scale(1, 0.48)
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius)
  gradient.addColorStop(0, palette.shadow.center)
  gradient.addColorStop(1, palette.shadow.edge)
  context.fillStyle = gradient
  context.beginPath()
  context.arc(0, 0, radius, 0, Math.PI * 2)
  context.fill()
  context.restore()
}
