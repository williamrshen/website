/**
 * Scenery along the page below the hero garden: a small scene beside some blocks of content, in
 * either margin, each on its own patch of grass.
 *
 * Everything lives in one isometric world laid over the page, so pieces drawn by different
 * canvases line up. Page pixel (px, py), relative to the scenery's container, is world point
 * (x, y) with x − y = (px − width / 2) / unit and x + y = 2 py / unit. Each scene is anchored to its
 * block, so it stays put beside it as blocks grow or shrink.
 * Pure and deterministic; the canvases are drawn by `useScenery`.
 */
import type { Detail } from '../data/types.ts'
import { cycleRandom } from './live.ts'
import { placeObjects } from './objects.ts'
import { seedFromId } from './random.ts'
import type { SceneryEffect } from './sceneryLive.ts'
import type { Box, GardenObject, Geometry, Island, Point, Tile } from './types.ts'

/** Where the content sits, in CSS pixels relative to the scenery's container. */
export type SceneryFrame = {
  width: number
  /** The content column's edges. */
  content: { left: number; right: number }
  /** The decorated blocks of the page, top to bottom. */
  blocks: { id: string; top: number; height: number }[]
}

/** Something a scene object does when clicked, and what its hover label says. */
export type SceneryOpens = { label: string } & ({ detail: Detail; href?: never } | { href: string; detail?: never })

/** An object in a scene, positioned in tiles relative to the scene's anchor. */
type SceneObject = { [K in GardenObject['type']]: Omit<Extract<GardenObject, { type: K }>, 'island'> }[GardenObject['type']] & { opens?: SceneryOpens }

/**
 * A little scene beside a block, on its own patch of grass. Its anchor is `down` tiles below the
 * block's top and `out` tiles out from the content column, toward the page edge (one tile is one
 * `unit` of screen width or height). Islands and objects are placed in world tiles relative to it.
 */
export type SceneryScene = {
  down: number
  out: number
  /** Makes the whole scene clickable (when individual objects don't each open something different). */
  opens?: SceneryOpens
  islands: (Point & { radius: number })[]
  objects: SceneObject[]
}

export type SceneryBlock = { left?: SceneryScene; right?: SceneryScene }

export type SceneryConfig = {
  /** Margins narrower than this (CSS pixels) get no scenery. */
  minMargin: number
  /** How many tiles fit across a margin, which sets the tile size within `unit`'s bounds. */
  marginTiles: number
  unit: { min: number; max: number }
  blocks: Record<string, SceneryBlock>
}

export type SceneryCanvas = { left: number; top: number; width: number; height: number }

/** A clickable object: what it opens, its screen bounds in container pixels, and label alignment. */
export type SceneryOpener = SceneryOpens & { id: string; rect: SceneryCanvas; align: 'left' | 'center' | 'right' }

export type Scenery = {
  /** Screen size of one tile step, in CSS pixels. */
  unit: number
  /** Container pixels of world point (x, y, z). */
  project(x: number, y: number, z?: number): Point
  /** The content column's edges, which nothing is drawn across. */
  content: { left: number; right: number }
  /** Rectangles to draw, in container pixels: the margins beside each block, where there's something. */
  canvases: SceneryCanvas[]
  tiles: Tile[]
  islands: Island[]
  /** Sorted back to front. */
  geometry: Geometry[]
  /** Live ambient effects attached to scene objects (smoke, bees, pond, portal, ping-pong, oak leaf). */
  effects: SceneryEffect[]
  openers: SceneryOpener[]
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
/** How far beyond the grass the grid shows, in tiles, and how strongly. */
const gridReach = 1.7, gridStrength = 0.36

const empty = (unit: number, content: Scenery['content']): Scenery => ({ unit, content, project: () => ({ x: 0, y: 0 }), canvases: [], tiles: [], islands: [], geometry: [], effects: [], openers: [] })

export function buildScenery(config: SceneryConfig, frame: SceneryFrame): Scenery {
  const { content, blocks } = frame
  const margin = Math.min(content.left, frame.width - content.right)
  const unit = clamp(margin / config.marginTiles, config.unit.min, config.unit.max)
  if (margin < config.minMargin || !blocks.length) return empty(unit, content)
  const center = frame.width / 2

  /** World point at container pixel (px, py). */
  const world = (px: number, py: number): Point => {
    const a = (px - center) / unit, b = (2 * py) / unit
    return { x: (a + b) / 2, y: (b - a) / 2 }
  }
  const project = (x: number, y: number, z = 0): Point => ({
    x: center + (x - y) * unit,
    y: (x + y) * unit * 0.5 - z * unit * 1.05,
  })

  const geometry: Geometry[] = [], islands: Island[] = [], openers: SceneryOpener[] = [], effects: SceneryEffect[] = []
  const first = blocks[0], last = blocks[blocks.length - 1]
  const scenePy = (block: SceneryFrame['blocks'][number], scene: SceneryScene) => block.top + scene.down * unit
  const alignOf = (rect: SceneryCanvas): SceneryOpener['align'] => {
    const mid = rect.left + rect.width / 2
    if (mid < 60) return 'left'
    if (mid > frame.width - 60) return 'right'
    return 'center'
  }

  // Scenes beside the blocks.
  for (const block of blocks) {
    for (const side of ['left', 'right'] as const) {
      const scene = config.blocks[block.id]?.[side]
      if (!scene) continue
      const edge = side === 'left' ? content.left - scene.out * unit : content.right + scene.out * unit
      const anchor = world(edge, scenePy(block, scene)), prefix = `${block.id}-${side}`
      const own = scene.islands.map((island, index) => ({ id: `${prefix}-${index}`, x: anchor.x + island.x, y: anchor.y + island.y, radius: island.radius }))
      islands.push(...own)
      const objects: GardenObject[] = [], opening: (SceneryOpens & { id: string })[] = []
      for (const { opens, ...object } of scene.objects) {
        const id = `${prefix}-${object.id}`
        objects.push({ ...object, id, x: anchor.x + (object.x ?? 0), y: anchor.y + (object.y ?? 0) } as GardenObject)
        if (opens) opening.push({ ...opens, id })
      }
      const placed = placeObjects(objects, own).geometry
      if (scene.opens && placed.length) {
        const rect = screenBounds(placed)
        openers.push({ ...scene.opens, id: prefix, rect, align: alignOf(rect) })
      }
      for (const opener of opening) {
        const rect = screenBounds(placed.filter((item) => item.owner === opener.id))
        openers.push({ ...opener, rect, align: alignOf(rect) })
      }
      const live = collectSceneEffects(objects, placed)
      effects.push(...live.effects)
      geometry.push(...(live.replaced.size ? placed.filter((item) => !live.replaced.has(item)) : placed))
    }
  }

  geometry.sort((a, b) => a.order - b.order)
  // The margins beside each block that have something in them. Every scene has ground under it,
  // and the ground reaches past its objects, so a margin without ground tiles has nothing to draw.
  const tiles = ground(), canvases: SceneryCanvas[] = []
  for (const block of blocks) {
    for (const rect of [
      { left: 0, top: block.top, width: content.left, height: block.height },
      { left: content.right, top: block.top, width: frame.width - content.right, height: block.height },
    ]) {
      const reaches = tiles.some((tile) => {
        const point = project(tile.x + 0.5, tile.y + 0.5)
        return point.x > rect.left - unit && point.x < rect.left + rect.width + unit && point.y > rect.top - unit && point.y < rect.top + rect.height + unit
      })
      if (reaches) canvases.push(rect)
    }
  }
  return { unit, project, content, canvases, tiles, islands, geometry, effects, openers }

  /** Container-pixel bounds of some geometry, a little padded. */
  function screenBounds(items: Geometry[]): SceneryCanvas {
    const points = items.flatMap((item) => item.kind === 'pine'
      ? [project(item.x - item.radius, item.y + item.radius, item.z), project(item.x + item.radius, item.y - item.radius, item.z), project(item.x, item.y, item.z + item.height), project(item.x + item.radius, item.y + item.radius, item.z)]
      : [project(item.x, item.y + item.depth, item.z), project(item.x + item.width, item.y, item.z), project(item.x, item.y, item.z + item.height), project(item.x + item.width, item.y + item.depth, item.z)])
    const pad = unit * 0.2
    const left = Math.min(...points.map((point) => point.x)) - pad, top = Math.min(...points.map((point) => point.y)) - pad
    return { left, top, width: Math.max(...points.map((point) => point.x)) + pad - left, height: Math.max(...points.map((point) => point.y)) + pad - top }
  }

  /** Grass under the scenes, and a faint grid fading out around it, in the margins only. */
  function ground(): Tile[] {
    const tiles: Tile[] = [], top = first.top, bottom = last.top + last.height
    // Tile (x, y) has its center at a = x − y across the screen and b = x + y + 1 down it, so walk
    // the rows of b and, in each, the a of whole tiles inside the margins (a has the parity of x + y).
    const columns = [
      [Math.floor(-center / unit) - 1, Math.floor((content.left - unit - center) / unit)],
      [Math.ceil((content.right + unit - center) / unit), Math.ceil((frame.width - center) / unit) + 1],
    ]
    const reachOf = (island: Island) => (island.radius + gridReach) * Math.SQRT2
    for (let row = Math.floor((2 * top) / unit) - 2; row <= Math.ceil((2 * bottom) / unit) + 1; row++) {
      const b = row + 1, near = islands.filter((island) => Math.abs(island.x + island.y - b) <= reachOf(island))
      for (const [from, to] of columns) {
        for (let a = from + ((from - row) % 2 !== 0 ? 1 : 0); a <= to; a += 2) {
          const x = (a + row) / 2, y = (row - a) / 2
          // Closeness to grass: 1 at an island's center, 0 at its edge, negative outside.
          let reach = -Infinity, size = 1
          for (const island of near) {
            const closeness = 1 - Math.hypot(x + 0.5 - island.x, y + 0.5 - island.y) / island.radius
            if (closeness > reach) { reach = closeness; size = island.radius }
          }
          const grass = reach > 0
          // Outside the grass, the grid fades out over `gridReach` tiles.
          const beyond = grass ? 0 : -reach * size
          const gridFade = gridStrength * Math.max(0, 1 - beyond / gridReach) ** 1.8
          if (!grass && gridFade < 0.01) continue
          tiles.push({ x, y, fade: grass ? Math.min(1, reach * 2) : 0, gridFade, variation: cycleRandom(0x5ce7e, x, y), grass })
        }
      }
    }
    return tiles
  }
}

/** Extracts live ambient effects from one scene's objects and their placed geometry. */
function collectSceneEffects(objects: GardenObject[], placed: Geometry[]): { effects: SceneryEffect[]; replaced: Set<Geometry> } {
  const effects: SceneryEffect[] = []
  const replaced = new Set<Geometry>()
  const boxesOf = (owner: string) => placed.filter((item): item is Box => item.kind === 'box' && item.owner === owner)

  for (const object of objects) {
    const seed = seedFromId(object.id)
    if (object.type === 'house') {
      const boxes = boxesOf(object.id)
      if (object.chimney) {
        const chimney = boxes.find((box) => box.paint === 'chimney')
        if (chimney) {
          effects.push({
            kind: 'smoke',
            x: chimney.x + chimney.width / 2,
            y: chimney.y + chimney.depth / 2,
            z: chimney.z + chimney.height,
            seed,
          })
        }
      }
      if (object.weathervane) {
        const rods = boxes.filter((box) => box.paint === 'lampPost')
        const rod = rods.reduce<Box | null>((best, box) => (!best || box.z + box.height > best.z + best.height ? box : best), null)
        if (rod) {
          effects.push({
            kind: 'weathervane',
            x: rod.x + rod.width / 2,
            y: rod.y + rod.depth / 2,
            z: rod.z + rod.height,
            seed,
          })
        }
      }
    } else if (object.type === 'planter') {
      const boxes = boxesOf(object.id)
      const soil = boxes.find((box) => box.paint === 'soil') ?? boxes[0]
      if (!soil) continue
      const specimens = objects.filter((candidate) => candidate.type === 'specimen')
      const targets = specimens.flatMap((specimen) => {
        const parts = boxesOf(specimen.id)
        if (!parts.length) return []
        const top = Math.max(...parts.map((part) => part.z + part.height))
        return [{ x: specimen.x ?? 0, y: specimen.y ?? 0, z: top }]
      })
      if (!targets.length) {
        const cx = soil.x + soil.width / 2, cy = soil.y + soil.depth / 2, top = soil.z + soil.height + 0.35
        targets.push({ x: cx, y: cy, z: top })
      }
      effects.push({
        kind: 'bees',
        x: soil.x + soil.width / 2,
        y: soil.y + soil.depth / 2,
        z: soil.z + soil.height,
        targets,
        seed,
      })
    } else if (object.type === 'pond') {
      effects.push({
        kind: 'pond',
        x: object.x ?? 0,
        y: object.y ?? 0,
        z: 0.025,
        radius: object.radius,
        seed,
      })
    } else if (object.type === 'portal') {
      const opening = boxesOf(object.id).filter((box) => box.paint === 'portal' || box.paint === 'portalLight')
      if (!opening.length) continue
      const minX = Math.min(...opening.map((box) => box.x))
      const minY = Math.min(...opening.map((box) => box.y))
      const minZ = Math.min(...opening.map((box) => box.z))
      const maxX = Math.max(...opening.map((box) => box.x + box.width))
      const maxY = Math.max(...opening.map((box) => box.y + box.depth))
      const maxZ = Math.max(...opening.map((box) => box.z + box.height))
      effects.push({
        kind: 'portal',
        x: minX, y: minY, z: minZ,
        width: maxX - minX, depth: maxY - minY, height: maxZ - minZ,
        seed,
      })
    } else if (object.type === 'pingpong') {
      const boxes = boxesOf(object.id)
      const table = boxes.find((box) => box.paint === 'table')
      if (!table) continue
      const tableTop = table.z + table.height
      const tableCenterX = table.x + table.width / 2
      const tableCenterY = table.y + table.depth / 2
      const ball = boxes.find((box) => box.paint === 'tableLine' && box.z > tableTop + 0.05)
      if (ball) replaced.add(ball)
      const axis = table.width >= table.depth ? 'x' : 'y'
      const halfLength = (axis === 'x' ? table.width : table.depth) / 2
      const halfWidth = (axis === 'x' ? table.depth : table.width) / 2
      const rest = ball
        ? { x: ball.x + ball.width / 2, y: ball.y + ball.depth / 2 }
        : { x: table.x + table.width * 0.65, y: table.y + table.depth * 0.65 }
      const paddles = boxes
        .filter((box) => box.paint === 'paddle')
        .map((box) => {
          replaced.add(box)
          const px = box.x + box.width / 2, py = box.y + box.depth / 2
          const along = axis === 'x' ? px - tableCenterX : py - tableCenterY
          return { x: px, y: py, width: box.width, depth: box.depth, height: box.height, side: (along < 0 ? -1 : 1) as -1 | 1 }
        })
      effects.push({
        kind: 'pingpong',
        x: tableCenterX,
        y: tableCenterY,
        z: tableTop,
        halfLength,
        halfWidth,
        axis,
        rest,
        paddles,
        seed,
      })
    } else if (object.type === 'oak') {
      const scale = object.scale ?? 1
      effects.push({
        kind: 'oakLeaf',
        x: object.x ?? 0,
        y: object.y ?? 0,
        radius: 2.6 * scale,
        height: 6.2 * scale,
        scale,
        seed,
      })
    }
  }

  return { effects, replaced }
}
