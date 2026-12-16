import { buildLive } from './live.ts'
import { createRandom, seedFromId, type Random } from './random.ts'
import {
  tetrominoes,
  type Faces, type GardenConfig, type GardenLink, type GardenObject, type Geometry, type Island, type ObjectParams,
  type ObjectType, type Orientation, type Paint, type PlacedObject, type Point, type Tetromino, type Tile, type World,
} from './types.ts'

const allFaces: Faces = { top: true, left: true, right: true }

/** Row-major 2×2 signed permutation matrix mapping local (x, y) to world (x, y). */
type Matrix = readonly [number, number, number, number]
const identity: Matrix = [1, 0, 0, 1]
const quarterTurns: Record<number, Matrix> = {
  0: identity,
  // Clockwise on screen: local +x (lower right) turns toward +y (lower left).
  90: [0, -1, 1, 0],
  180: [-1, 0, 0, -1],
  270: [0, 1, -1, 0],
}
/** Swapping x and y flips the scene left↔right on screen. */
const mirrored: Matrix = [0, 1, 1, 0]

const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
]
const apply = (m: Matrix, p: Point): Point => ({ x: m[0] * p.x + m[1] * p.y, y: m[2] * p.x + m[3] * p.y })

function orientation(owner: string, { rotate = 0, mirror = false }: Orientation): Matrix {
  const turn = quarterTurns[rotate]
  if (!turn) throw new Error(`Garden object "${owner}" has rotate ${rotate}; use 0, 90, 180, or 270`)
  return mirror ? multiply(turn, mirrored) : turn
}

/**
 * One world axis of a transformed box. Exactly one of `along`/`across` is ±1, selecting which
 * local axis maps onto this world axis and whether it is reversed.
 */
function span(along: number, across: number, x: number, width: number, y: number, depth: number) {
  if (along) return along > 0 ? { min: x, size: width } : { min: -(x + width), size: width }
  return across > 0 ? { min: y, size: depth } : { min: -(y + depth), size: depth }
}

/**
 * What an object builder draws with. Coordinates are local to the object's position, in world
 * units (one ground tile = 1); z is height above the ground.
 */
export type Builder = {
  /** This object's own random generator. */
  random: Random
  /** Island centers in this object's local coordinates. */
  islands: readonly Island[]
  /**
   * Local directions that end up facing the camera's right (+x) and left (+y) sides. Use them
   * when hiding covered faces, so culling stays correct after rotating or mirroring.
   */
  facing: { right: Point; left: Point }
  box(x: number, y: number, z: number, width: number, depth: number, height: number, paint: Paint, faces?: Faces): void
  /**
   * A pine tier centered at (x, y), `height` tall from base to tip. `tier` counts up from the
   * bottom and shifts which greens it uses, so neighboring tiers stand apart.
   */
  pineLayer(x: number, y: number, z: number, radius: number, height: number, tier?: number): void
  /** Places another object type at a local position, sharing this object's random generator. */
  place<K extends ObjectType>(type: K, params: ObjectParams[K] & Partial<Point> & Orientation): void
  /**
   * True if a local point is within `margin` of something another object put on the ground.
   * Scatters are built after every other object, so they see the whole garden.
   */
  occupied(x: number, y: number, margin: number): boolean
}

type ObjectBuilder<K extends ObjectType> = (builder: Builder, params: ObjectParams[K]) => void

/** Number of leaf shades the oak picks between; palettes with fewer entries wrap. */
const leafShades = 6
/** Number of flower colors scattered plants pick between; palettes with fewer entries wrap. */
const flowerShades = 5

/** How far out from an island's center scattered plants grow, as a fraction of its radius. */
export const scatterReach = 0.9

/** Size of one oak canopy voxel, and the height of the lowest voxel layer, at scale 1. */
export const canopyVoxel = 0.66
export const canopyBase = 3.8
/** The canopy: a broad crown with lobes reaching left and toward the camera's right. */
const canopyLobes = [
  { x: 0, y: 0, z: 5.7, rx: 3.4, ry: 3.3, rz: 2 },
  { x: -1.7, y: 1, z: 5, rx: 2.1, ry: 2, rz: 1.4 },
  { x: 1.3, y: -1.5, z: 5.3, rx: 2, ry: 2, rz: 1.4 },
]

/** Each tetromino's cells as (x, z), standing on the ground as it spawns in Tetris. */
const tetrominoCells: Record<Tetromino, [number, number][]> = {
  I: [[0, 0], [1, 0], [2, 0], [3, 0]],
  O: [[0, 0], [1, 0], [0, 1], [1, 1]],
  T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  S: [[0, 0], [1, 0], [1, 1], [2, 1]],
  Z: [[1, 0], [2, 0], [0, 1], [1, 1]],
  J: [[0, 0], [1, 0], [2, 0], [0, 1]],
  L: [[0, 0], [1, 0], [2, 0], [2, 1]],
}

/** Registry of object types. Each builder only describes shapes; placement is handled for it. */
export const objectTypes: { [K in ObjectType]: ObjectBuilder<K> } = {
  oak(b, { scale = 1 }) {
    b.box(-0.475 * scale, -0.45 * scale, 0.02, 0.95 * scale, 0.9 * scale, 0.55 * scale, 'trunkBase')
    b.box(-0.33 * scale, -0.31 * scale, 0.04, 0.66 * scale, 0.62 * scale, 4.6 * scale, 'trunk')
    for (const side of [-1, 1]) {
      b.box((side * 0.5 - 0.25) * scale, -0.2 * scale, 3.24 * scale, 0.5 * scale, 0.4 * scale, 0.35 * scale, 'branch')
      b.box(-0.2 * scale, (side * 0.5 - 0.25) * scale, 3.54 * scale, 0.4 * scale, 0.5 * scale, 0.35 * scale, 'branch')
    }

    // Overlapping ellipsoids with slightly ragged edges form the canopy. Only exposed voxel faces are drawn.
    const voxels = new Map<string, { x: number; y: number; z: number }>()
    const voxelSize = canopyVoxel * scale
    for (let ix = -7; ix <= 7; ix++) {
      for (let iy = -7; iy <= 7; iy++) {
        for (let iz = 0; iz <= 6; iz++) {
          const xx = (ix + 0.5) * canopyVoxel, yy = (iy + 0.5) * canopyVoxel, zz = canopyBase + (iz + 0.5) * canopyVoxel
          const reach = Math.min(...canopyLobes.map((lobe) =>
            ((xx - lobe.x) / lobe.rx) ** 2 + ((yy - lobe.y) / lobe.ry) ** 2 + ((zz - lobe.z) / lobe.rz) ** 2))
          if (reach < 1 + (b.random() - 0.5) * 0.12 && b.random() > 0.04) voxels.set(`${ix},${iy},${iz}`, { x: ix, y: iy, z: iz })
        }
      }
    }
    const { left, right } = b.facing
    for (const { x: ix, y: iy, z: iz } of voxels.values()) {
      const faces = {
        top: !voxels.has(`${ix},${iy},${iz + 1}`),
        left: !voxels.has(`${ix + left.x},${iy + left.y},${iz}`),
        right: !voxels.has(`${ix + right.x},${iy + right.y},${iz}`),
      }
      if (!faces.top && !faces.left && !faces.right) continue
      b.box(ix * voxelSize, iy * voxelSize, (canopyBase + iz * canopyVoxel) * scale,
        voxelSize, voxelSize, voxelSize, { swatch: 'leaves', index: Math.floor(b.random() * leafShades) }, faces)
    }
  },

  pine(b, { scale }) {
    b.box(-0.11 * scale, -0.11 * scale, 0, 0.22 * scale, 0.22 * scale, scale, 'pineTrunk')
    // Tiers narrow and shorten toward the top: [radius, base height, height].
    const tiers = [[1.05, 0.6, 1.5], [0.85, 1.3, 1.35], [0.64, 1.95, 1.15], [0.42, 2.55, 0.95]]
    tiers.forEach(([radius, z, height], tier) => b.pineLayer(0, 0, z * scale, radius * scale, height * scale, tier))
  },

  plant(b, { scale = 1, flower = false }) {
    b.box(-0.035 * scale, -0.035 * scale, 0, 0.07 * scale, 0.07 * scale, 0.34 * scale, 'stem')
    b.box(0.01 * scale, -0.035 * scale, 0.12 * scale, 0.14 * scale, 0.07 * scale, 0.07 * scale, 'plantLeaf')
    b.box(-0.035 * scale, -0.15 * scale, 0.2 * scale, 0.07 * scale, 0.14 * scale, 0.07 * scale, 'plantLeafDark')
    if (flower) {
      b.box(-0.07 * scale, -0.07 * scale, 0.34 * scale, 0.14 * scale, 0.14 * scale, 0.08 * scale,
        { swatch: 'flowers', index: Math.floor(b.random() * flowerShades) })
    }
  },

  rock(b, { scale }) {
    b.box(0, 0, 0.01, scale, scale * 0.72, scale * 0.51, 'rock')
    b.box(scale * 0.18, scale * 0.08, scale * 0.51, scale * 0.64, scale * 0.55, scale * 0.12, 'rockTop')
  },

  path(b, { stones, step, sway = { x: 0, y: 0 } }) {
    for (let i = 0; i < stones; i++) {
      const side = i % 2 ? 1 : -1
      b.box(i * step.x + side * sway.x - 0.22, i * step.y + side * sway.y - 0.24, 0, 0.44, 0.48, 0.07, { swatch: 'path', index: i % 2 })
    }
  },

  bench(b) {
    b.box(0.1, 0.15, 0.03, 0.14, 0.18, 0.45, 'benchLeg')
    b.box(1.1, 0.15, 0.03, 0.14, 0.18, 0.45, 'benchLeg')
    b.box(0, 0, 0.48, 1.32, 0.46, 0.14, 'benchSeat')
    b.box(0, 0.38, 0.65, 1.32, 0.1, 0.35, 'benchBack')
  },

  creek(b, { length, width, meander = 0.28, pebbles = 6 }) {
    // Water and bank are laid out on a grid of small square cells, so the edges step like the voxels.
    const cell = 0.25, bank = 0.2, half = length / 2
    const centerAt = (x: number) => Math.sin((x / length) * Math.PI * 2) * meander
    // Full width through the middle, narrowing to about a third over the last 0.9 tiles at each end.
    const halfWidthAt = (x: number) => (width / 2) * (0.35 + 0.65 * Math.min(1, (half - Math.abs(x)) / 0.9))
    const rows = Math.ceil((width / 2 + meander + bank) / cell)
    for (let i = 0; (i + 0.5) * cell <= length; i++) {
      const x = -half + i * cell, center = centerAt(x + cell / 2), halfWidth = halfWidthAt(x + cell / 2)
      for (let j = -rows; j <= rows; j++) {
        const off = Math.abs(j * cell - center), y = j * cell - cell / 2
        // A few lighter cells catch the light on the water.
        if (off < halfWidth) b.box(x, y, -0.025, cell, cell, 0.05, b.random() < 0.12 ? 'waterLight' : 'water')
        else if (off < halfWidth + bank) b.box(x, y, -0.015, cell, cell, 0.035, 'creekBank')
      }
    }
    for (let i = 0; i < pebbles; i++) {
      const x = (0.12 + b.random() * 0.76 - 0.5) * length, side = b.random() > 0.5 ? 1 : -1, size = 0.08 + b.random() * 0.07
      b.box(x - size / 2, centerAt(x) + side * (halfWidthAt(x) + bank) - size / 2, 0, size, size * 0.8, size * 0.55, 'rock')
    }
  },

  bridge(b, { length = 1.8, width = 0.75, rise = 0.42 }) {
    const planks = Math.max(7, Math.round(length * 5.5)), step = length / planks
    // The deck rests on stone footings at both ends and arches up between them.
    const footing = 0.1, deck = (t: number) => footing + rise * Math.sin(Math.PI * t)
    for (const end of [-1, 1]) b.box(end * length / 2 - 0.125, -width / 2 - 0.1, -0.05, 0.25, width + 0.2, footing + 0.05, 'rock')
    for (let i = 0; i < planks; i++) {
      const t = i / (planks - 1), x = -length / 2 + t * length, z = deck(t)
      b.box(x - step * 0.44, -width / 2, z, step * 0.88, width, 0.08, 'bridgeDeck')
      // Posts on every other plank, each carrying a short length of handrail, so pieces sort correctly against the planks.
      if (i % 2) continue
      for (const side of [-1, 1]) {
        const y = side * width / 2
        b.box(x - 0.03, y - 0.03, z + 0.08, 0.06, 0.06, 0.32, 'bridgeRail')
        b.box(x - step, y - 0.025, z + 0.38, step * 2, 0.05, 0.05, 'bridgeRail')
      }
    }
  },

  specimen(b, { species, scale = 1 }) {
    /** A box centered on (x, y), sized by `scale`. */
    const at = (x: number, y: number, z: number, width: number, depth: number, height: number, paint: Paint) =>
      b.box((x - width / 2) * scale, (y - depth / 2) * scale, z * scale, width * scale, depth * scale, height * scale, paint)
    const jitter = (amount: number) => (b.random() - 0.5) * 2 * amount
    if (species === 'sunflower') {
      // A tall stem with two leaves and a broad yellow head with a dark center.
      at(0, 0, 0, 0.07, 0.07, 0.84, 'stem')
      at(0.13, 0, 0.3, 0.19, 0.08, 0.06, 'plantLeaf')
      at(0, 0.13, 0.48, 0.08, 0.19, 0.06, 'plantLeafDark')
      at(0, 0, 0.84, 0.34, 0.34, 0.07, 'sunflowerPetal')
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) at(dx * 0.22, dy * 0.22, 0.85, dx ? 0.1 : 0.16, dy ? 0.1 : 0.16, 0.05, 'sunflowerPetal')
      at(0, 0, 0.91, 0.17, 0.17, 0.04, 'sunflowerCenter')
    } else if (species === 'tulips') {
      // Three cups of different heights, each crowned with four petal tips.
      for (const [x, y, height] of [[0, 0, 0.56], [0.17, 0.12, 0.42], [-0.12, 0.16, 0.34]]) {
        const h = height + jitter(0.04)
        at(x, y, 0, 0.05, 0.05, h, 'stem')
        at(x + 0.05, y, 0, 0.05, 0.04, h * 0.45, 'plantLeaf')
        at(x, y, h, 0.15, 0.15, 0.12, 'tulip')
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) at(x + dx * 0.05, y + dy * 0.05, h + 0.12, 0.05, 0.05, 0.05, 'tulip')
      }
    } else if (species === 'lavender') {
      // A low tuft with spikes of purple buds.
      at(0, 0, 0, 0.32, 0.32, 0.09, 'plantLeafDark')
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2 + jitter(0.3), radius = i ? 0.1 + b.random() * 0.04 : 0
        const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius, h = 0.36 + b.random() * 0.2
        at(x, y, 0.09, 0.035, 0.035, h - 0.09, 'stem')
        for (let bud = 0; bud < 3; bud++) at(x, y, h + bud * 0.065, 0.065, 0.065, 0.05, 'lavender')
      }
    } else if (species === 'snowball') {
      // A rounded shrub with round white flower heads on top and around its sides.
      at(0, 0, 0, 0.46, 0.46, 0.3, 'plantLeafDark')
      at(0, 0, 0.3, 0.32, 0.32, 0.12, 'plantLeaf')
      at(0, 0, 0.42, 0.14, 0.14, 0.1, 'snowball')
      for (const [x, y, z] of [[0.26, 0.05, 0.12], [0.02, 0.26, 0.16], [0.21, 0.21, 0.31], [-0.2, 0.08, 0.31], [0.08, -0.2, 0.31]]) {
        at(x + jitter(0.02), y + jitter(0.02), z, 0.12, 0.12, 0.11, 'snowball')
      }
    } else {
      // A big toadstool with a smaller one beside it.
      for (const [x, y, size] of [[0, 0, 1], [0.24, 0.14, 0.62]]) {
        at(x, y, 0, 0.1 * size, 0.1 * size, 0.24 * size, 'mushroomStem')
        at(x, y, 0.24 * size, 0.32 * size, 0.32 * size, 0.08 * size, 'mushroomCap')
        at(x, y, 0.32 * size, 0.18 * size, 0.18 * size, 0.05 * size, 'mushroomCap')
        // White spots on the lower ring of the cap.
        for (const [dx, dy] of [[0.12, 0.02], [-0.02, 0.12], [-0.11, -0.06]]) at(x + dx * size, y + dy * size, 0.32 * size, 0.05 * size, 0.05 * size, 0.012, 'mushroomStem')
      }
    }
  },

  house(b, { width = 2.2, depth = 1.7, wallHeight = 1.1, chimney = false, shed = false, weathervane = false }) {
    const x0 = -width / 2, y0 = -depth / 2, hidden = { top: false, left: true, right: true }
    if (shed) b.box(x0, y0, 0, width, depth, wallHeight, 'shedWall')
    else {
      // Log courses in two shades; only the top course shows its top.
      const courses = Math.max(3, Math.round(wallHeight / 0.22)), course = wallHeight / courses
      for (let i = 0; i < courses; i++) {
        b.box(x0, y0, i * course, width, depth, course, i % 2 ? 'cabinLogDark' : 'cabinLog', i === courses - 1 ? undefined : hidden)
      }
    }
    b.box(x0 + width, -0.18, 0, 0.04, 0.36, Math.min(0.72, wallHeight * 0.7), 'door')
    const windows = Math.max(1, Math.round(width / 1.1))
    for (let i = 0; i < windows; i++) {
      b.box(x0 + (width / (windows + 1)) * (i + 1) - 0.16, y0 + depth, wallHeight * 0.4, 0.32, 0.04, 0.3, 'window')
    }
    // A stepped gable with its ridge along x, overhanging the walls a little.
    const steps = 4, rise = 0.22, over = 0.12
    for (let k = 0; k < steps; k++) {
      const inset = (depth / 2 / steps) * k
      b.box(x0 - over, y0 - over + inset, wallHeight + k * rise, width + over * 2, depth + over * 2 - inset * 2, rise, k % 2 ? 'roofDark' : 'roof')
    }
    if (chimney) b.box(x0 + width * 0.68, y0 + depth * 0.12, wallHeight, 0.3, 0.3, steps * rise + 0.35, 'chimney')
    if (weathervane) {
      const ridge = wallHeight + steps * rise
      b.box(-0.06, -0.06, ridge, 0.12, 0.12, 0.05, 'lampPost')
      b.box(-0.025, -0.025, ridge + 0.05, 0.05, 0.05, 0.5, 'lampPost')
      b.box(-0.14, -0.015, ridge + 0.27, 0.28, 0.03, 0.03, 'lampPost')
      b.box(-0.015, -0.14, ridge + 0.27, 0.03, 0.28, 0.03, 'lampPost')
    }
  },

  mailbox(b) {
    b.box(-0.04, -0.04, 0, 0.08, 0.08, 0.9, 'post')
    b.box(-0.25, -0.13, 0.9, 0.5, 0.26, 0.26, 'mailbox')
    b.box(0.08, 0.13, 1, 0.04, 0.04, 0.28, 'mailboxFlag')
  },

  lamppost(b) {
    b.box(-0.1, -0.1, 0, 0.2, 0.2, 0.15, 'lampPost')
    b.box(-0.04, -0.04, 0.15, 0.08, 0.08, 1.5, 'lampPost')
    b.box(-0.12, -0.12, 1.65, 0.24, 0.24, 0.24, 'lampLight')
    b.box(-0.16, -0.16, 1.89, 0.32, 0.32, 0.06, 'lampPost')
    b.box(-0.05, -0.05, 1.95, 0.1, 0.1, 0.08, 'lampPost')
  },

  signpost(b, { boards }) {
    b.box(-0.05, -0.05, 0, 0.1, 0.1, 0.8 + boards * 0.26, 'post')
    for (let i = 0; i < boards; i++) {
      const z = 0.62 + i * 0.26
      if (i % 2) b.box(-0.03, 0.05, z, 0.06, 0.62, 0.17, 'sign')
      else b.box(0.05, -0.03, z, 0.62, 0.06, 0.17, 'sign')
    }
  },

  planter(b, { length, width }) {
    b.box(-length / 2, -width / 2, 0, length, width, 0.3, 'planter')
    b.box(-length / 2 + 0.07, -width / 2 + 0.07, 0.3, length - 0.14, width - 0.14, 0.005, 'soil')
  },

  fence(b, { length }) {
    const posts = Math.max(2, Math.round(length / 0.5) + 1), step = length / (posts - 1)
    for (const z of [0.16, 0.38]) b.box(-length / 2, -0.02, z, length, 0.04, 0.05, 'fence')
    for (let i = 0; i < posts; i++) b.box(-length / 2 + i * step - 0.04, -0.04, 0, 0.08, 0.08, 0.56, 'fence')
  },

  pingpong(b) {
    for (const x of [-0.8, 0.74]) for (const y of [-0.42, 0.36]) b.box(x, y, 0, 0.06, 0.06, 0.55, 'lampPost')
    b.box(-0.9, -0.5, 0.55, 1.8, 1, 0.06, 'table')
    // The center line in two halves, so the net sorts between them.
    b.box(-0.9, -0.015, 0.61, 0.9, 0.03, 0.004, 'tableLine')
    b.box(-0.015, -0.56, 0.61, 0.03, 1.12, 0.13, 'net')
    b.box(0.015, -0.015, 0.61, 0.885, 0.03, 0.004, 'tableLine')
    b.box(-0.6, 0.12, 0.61, 0.22, 0.2, 0.03, 'paddle')
    b.box(0.45, -0.32, 0.61, 0.22, 0.2, 0.03, 'paddle')
    b.box(0.25, 0.18, 0.78, 0.06, 0.06, 0.06, 'tableLine')
  },

  puzzleCube(b, { scale = 1 }) {
    const size = 0.75 * scale, cell = size / 3, gap = cell * 0.08, sticker = cell - gap * 2, z = 0.02
    const x0 = -size / 2, y0 = -size / 2
    // Swatch indices in palette.swatches.cube: W=0, Y=1, R=2, O=3, B=4, G=5.
    const paletteIndex: Record<string, number> = { W: 0, Y: 1, R: 2, O: 3, B: 4, G: 5 }
    const paint = (code: string) => ({ swatch: 'cube' as const, index: paletteIndex[code] })
    // Visible faces written top-to-bottom, left-to-right as seen looking straight at each face.
    const faces = {
      U: ['YRW', 'RWW', 'OYR'],
      F: ['GGW', 'GGB', 'WYO'],
      R: ['GGO', 'RRO', 'BGY'],
    }
    b.box(x0, y0, z, size, size, size, 'cubeCore')
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        b.box(x0 + i * cell + gap, y0 + j * cell + gap, z + size, sticker, sticker, 0.015, paint(faces.U[j][i]))
        b.box(x0 + i * cell + gap, y0 + size, z + j * cell + gap, sticker, 0.015, sticker, paint(faces.F[2 - j][i]))
        b.box(x0 + size, y0 + i * cell + gap, z + j * cell + gap, 0.015, sticker, sticker, paint(faces.R[2 - j][2 - i]))
      }
    }
  },

  tetromino(b, { shape, color = tetrominoes.indexOf(shape) }) {
    const size = 0.42, paint = { swatch: 'tetromino' as const, index: color }
    for (const [x, z] of tetrominoCells[shape]) b.box(x * size - size, -size / 2, z * size, size, size, size, paint)
  },

  portal(b) {
    const size = 0.34, columns = 4, rows = 5
    for (let x = 0; x < columns; x++) {
      for (let z = 0; z < rows; z++) {
        if (x === 0 || x === columns - 1 || z === 0 || z === rows - 1) b.box((x - columns / 2) * size, -size / 2, z * size, size, size, size, 'obsidian')
      }
    }
    for (let x = 1; x < columns - 1; x++) {
      for (let z = 1; z < rows - 1; z++) {
        b.box((x - columns / 2) * size, -size * 0.1, z * size, size, size * 0.2, size, b.random() < 0.3 ? 'portalLight' : 'portal')
      }
    }
  },

  pond(b, { radius, pebbles = 5 }) {
    const cell = 0.25, bank = 0.2, cells = Math.ceil((radius + bank) / cell)
    // A slightly lumpy outline, so the pond doesn't read as a perfect ellipse.
    const lumps = [b.random() * Math.PI * 2, b.random() * Math.PI * 2]
    const edge = (angle: number) => radius * (1 + 0.08 * Math.sin(angle * 2 + lumps[0]) + 0.05 * Math.sin(angle * 3 + lumps[1]))
    for (let i = -cells; i < cells; i++) {
      for (let j = -cells; j < cells; j++) {
        const x = (i + 0.5) * cell, y = (j + 0.5) * cell, distance = Math.hypot(x, y), reach = edge(Math.atan2(y, x))
        if (distance < reach) b.box(i * cell, j * cell, -0.025, cell, cell, 0.05, b.random() < 0.12 ? 'waterLight' : 'water')
        else if (distance < reach + bank) b.box(i * cell, j * cell, -0.015, cell, cell, 0.035, 'creekBank')
      }
    }
    for (let i = 0; i < pebbles; i++) {
      const angle = b.random() * Math.PI * 2, size = 0.08 + b.random() * 0.07, at = edge(angle) + bank
      b.box(Math.cos(angle) * at - size / 2, Math.sin(angle) * at - size / 2, 0, size, size * 0.8, size * 0.55, 'rock')
    }
  },

  scatter(b, { count, flowerEvery, clearRadius, keepOut = 0.12 }) {
    const islands = b.islands.filter((island) => island.plants !== false)
    // Bigger islands get proportionally more plants, spread evenly out to near their edge.
    const total = islands.reduce((sum, island) => sum + island.radius ** 2, 0)
    for (let i = 0; i < count; i++) {
      let pick = b.random() * total, island = islands[0]
      for (const candidate of islands) { island = candidate; if ((pick -= candidate.radius ** 2) <= 0) break }
      const angle = b.random() * Math.PI * 2, radius = Math.sqrt(b.random()) * island.radius * scatterReach
      const x = island.x + Math.cos(angle) * radius, y = island.y + Math.sin(angle) * radius
      if (Math.hypot(x, y) < clearRadius) continue
      const scale = 0.8 + b.random() * 0.4, flower = i % flowerEvery === 0
      if (b.occupied(x, y, keepOut)) {
        // Burn the flower's color draw too, so every later plant is unchanged.
        if (flower) b.random()
        continue
      }
      b.place('plant', { x, y, scale, flower })
    }
  },
}

/** Pine tiers lean slightly toward the back of an unrotated object. */
const pineLean: Point = { x: -0.07, y: -0.07 }

function createBuilder(
  owner: string, origin: Point, m: Matrix, random: Random, islands: Island[], geometry: Geometry[],
): Builder {
  // The inverse of a signed permutation is its transpose.
  const inverse: Matrix = [m[0], m[2], m[1], m[3]]
  return {
    random,
    islands: islands.map((island) => ({ ...island, ...apply(inverse, { x: island.x - origin.x, y: island.y - origin.y }) })),
    facing: { right: { x: m[0], y: m[1] }, left: { x: m[2], y: m[3] } },
    box(x, y, z, width, depth, height, paint, faces = allFaces) {
      const sx = span(m[0], m[1], x, width, y, depth), sy = span(m[2], m[3], x, width, y, depth)
      const wx = origin.x + sx.min, wy = origin.y + sy.min
      geometry.push({ kind: 'box', owner, x: wx, y: wy, z, width: sx.size, depth: sy.size, height, paint, faces, order: wx + wy + z * 0.8 })
    },
    pineLayer(x, y, z, radius, height, tier = 0) {
      const center = apply(m, { x, y }), wx = origin.x + center.x, wy = origin.y + center.y
      geometry.push({ kind: 'pine', owner, x: wx, y: wy, z, radius, height, tip: apply(m, pineLean), tier, order: wx + wy + z * 0.8 })
    },
    place(type, { x = 0, y = 0, rotate, mirror, ...params }) {
      const offset = apply(m, { x, y })
      const child = createBuilder(owner, { x: origin.x + offset.x, y: origin.y + offset.y },
        multiply(m, orientation(owner, { rotate, mirror })), random, islands, geometry)
      ;(objectTypes[type] as ObjectBuilder<typeof type>)(child, params as ObjectParams[typeof type])
    },
    occupied(x, y, margin) {
      const at = apply(m, { x, y }), wx = origin.x + at.x, wy = origin.y + at.y
      return geometry.some((item) => item.kind === 'box' && item.owner !== owner && item.z < 0.1 &&
        wx > item.x - margin && wx < item.x + item.width + margin && wy > item.y - margin && wy < item.y + item.depth + margin)
    },
  }
}

function position(object: GardenObject, islands: Map<string, Island>): Point {
  const x = object.x ?? 0, y = object.y ?? 0
  if (object.island === undefined) return { x, y }
  const island = islands.get(object.island)
  if (!island) throw new Error(`Garden object "${object.id}" is on unknown island "${object.island}"`)
  return { x: island.x + x, y: island.y + y }
}

function buildGround({ ground, islands }: GardenConfig): Tile[] {
  const random = createRandom(ground.seed), tiles: Tile[] = []
  for (let x = -ground.extent; x <= ground.extent; x++) {
    for (let y = -ground.extent; y <= ground.extent; y++) {
      let influence = 0, gridInfluence = 0
      for (const island of islands) {
        const dx = x + 0.5 - island.x, dy = y + 0.5 - island.y
        influence = Math.max(influence, Math.max(0, 1 - Math.hypot(dx, dy) / island.radius))
        // Measure in screen space so each grid fade is circular, not an isometric ellipse.
        gridInfluence = Math.max(gridInfluence, Math.max(0, 1 - Math.hypot(dx - dy, (dx + dy) * 0.5) / (island.radius * 1.4)))
      }
      // Every tile whose center lies inside an island is grass, so islands read as solid patches.
      const variation = random()
      tiles.push({ x, y, fade: influence ** 1.45, gridFade: gridInfluence ** 1.8, variation, grass: influence > 0 })
    }
  }
  return tiles
}

/**
 * The config's objects and links with the `bed` planted: one specimen and one link per plant.
 * Fails if there are more plants than spots.
 */
export function expandBed(config: GardenConfig): { objects: GardenObject[]; links: Record<string, GardenLink> } {
  const { bed } = config, links = config.links ?? {}
  if (!bed) return { objects: config.objects, links }
  if (bed.plants.length > bed.spots.length) {
    throw new Error(`The garden bed has ${bed.plants.length} plants but only ${bed.spots.length} spots; add spots to it`)
  }
  const plants: GardenObject[] = bed.plants.map((plant, index) => {
    // A little variety, fixed by the id: up to 8% smaller or 4% bigger, and maybe mirrored.
    const variety = seedFromId(`${plant.id}:look`)
    const scale = Math.round((bed.scale ?? 1) * (0.92 + (variety % 1000) / 1000 * 0.12) * 100) / 100
    return {
      id: plant.id, type: 'specimen', island: bed.island, ...bed.spots[index], species: plant.species, scale,
      ...(variety & 0x10000 ? { mirror: true } : {}), link: plant.id,
    }
  })
  const own = Object.fromEntries(bed.plants.map(({ id, label, href }) => [id, { label, href }]))
  const entries = Object.entries(links), after = bed.section === undefined ? -1 : entries.findIndex(([id]) => id === bed.section)
  const at = after < 0 ? entries.length : after + 1
  return {
    objects: [...config.objects, ...plants],
    links: Object.fromEntries([...entries.slice(0, at), ...Object.entries(own), ...entries.slice(at)]),
  }
}

/**
 * Builds objects into geometry, sorted back to front, and records where each one ended up.
 * Positions are relative to their island (from `islands`) or to the world origin.
 */
export function placeObjects(objects: GardenObject[], islands: Island[], links: Record<string, GardenLink> = {}) {
  const byId = new Map(islands.map((island) => [island.id, island]))
  const ids = new Set<string>()
  const geometry: Geometry[] = [], placed: PlacedObject[] = [], scatters: (() => void)[] = []
  for (const object of objects) {
    if (ids.has(object.id)) throw new Error(`Duplicate garden object id "${object.id}"`)
    ids.add(object.id)
    const { type, id, island: _island, x: _x, y: _y, seed, rotate, mirror, link, ...params } = object
    if (link !== undefined && !links[link]) throw new Error(`Garden object "${id}" links to unknown link "${link}"`)
    const at = position(object, byId)
    placed.push({ ...at, id, type, island: object.island, rotate: rotate ?? 0, mirror: mirror ?? false, link })
    const build = () => {
      const builder = createBuilder(id, at, orientation(id, { rotate, mirror }),
        createRandom(seed ?? seedFromId(id)), islands, geometry)
      ;(objectTypes[type] as ObjectBuilder<typeof type>)(builder, params as ObjectParams[typeof type])
    }
    // Scatters go last so their plants can stay out of everything else.
    if (type === 'scatter') scatters.push(build)
    else build()
  }
  for (const build of scatters) build()
  // Painter's algorithm: back to front. Array.sort is stable, so ties keep config order.
  geometry.sort((a, b) => a.order - b.order)
  return { geometry, placed }
}

/** Builds the world geometry from a config. Pure and deterministic, so it can run anywhere. */
export function buildWorld(config: GardenConfig): World {
  const ids = new Set<string>()
  for (const island of config.islands) {
    if (ids.has(island.id)) throw new Error(`Duplicate garden island id "${island.id}"`)
    ids.add(island.id)
  }
  const { objects, links } = expandBed(config)
  const { geometry, placed } = placeObjects(objects, config.islands, links)

  const { count, seed, area } = config.fireflies, random = createRandom(seed)
  const fireflies = Array.from({ length: count }, () => ({
    x: area.x + random() * area.width, y: area.y + random() * area.depth,
    z: area.z + random() * area.height, phase: random() * Math.PI * 2,
  }))
  const tiles = buildGround(config)
  return { tiles, geometry, fireflies, islands: config.islands, objects: placed, links, ...buildLive(config, tiles, geometry, placed) }
}
