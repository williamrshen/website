/** A named color used by garden objects. Resolved against the active palette at render time. */
export type ColorName =
  | 'trunk' | 'trunkBase' | 'branch'
  | 'pineTrunk'
  | 'stem' | 'plantLeaf' | 'plantLeafDark'
  | 'rock' | 'rockTop'
  | 'benchLeg' | 'benchSeat' | 'benchBack'
  | 'grass' | 'grassLight' | 'grassTuft'
  | 'water' | 'waterLight' | 'creekBank' | 'bridgeDeck' | 'bridgeRail'
  | 'sunflowerPetal' | 'sunflowerCenter' | 'tulip' | 'lavender' | 'snowball' | 'mushroomCap' | 'mushroomStem'
  | 'cabinLog' | 'cabinLogDark' | 'shedWall' | 'roof' | 'roofDark' | 'door' | 'window' | 'chimney'
  | 'post' | 'sign' | 'mailbox' | 'mailboxFlag' | 'lampPost' | 'lampLight' | 'fence' | 'planter' | 'soil'
  | 'table' | 'tableLine' | 'net' | 'paddle' | 'cubeCore' | 'obsidian' | 'portal' | 'portalLight'

/** A list of related colors; objects pick one by index (wrapping if a palette has fewer entries). */
export type SwatchName = 'leaves' | 'flowers' | 'pine' | 'path' | 'tetromino' | 'cube'

/** Either a single named color or an entry in a swatch. */
export type Paint = ColorName | { swatch: SwatchName; index: number }

export type Palette = {
  /**
   * Brightness multipliers applied on top of every color. Shading is per face, so lowering these
   * darkens the whole scene evenly; set 1 to use colors exactly as written.
   */
  light: { box: number; pine: number }
  colors: Record<ColorName, string>
  /**
   * `pine` lists four greens. A tier's right half uses entry `tier` and its left half, in shadow,
   * the next one, wrapping around, so each tier up shifts by one and stands apart from its neighbors.
   */
  swatches: Record<SwatchName, string[]>
  /** Grid lines and tile tint. RGB values are `"r,g,b"`; alphas scale with the fade and pointer light. */
  ground: { fill: string; fillGrid: number; fillLight: number; stroke: string; strokeAlpha: number }
  /** Soft shadow under each island, from center to edge. */
  shadow: { center: string; edge: string }
  /** Fireflies, and the color of snowflakes when `live` is `snow`. */
  firefly: { color: string; size: number; glow?: { blur: number; color: string } }
  /** Glow that follows the pointer, from center to edge. */
  pointerGlow: { center: string; edge: string }
  /** Keyboard focus ring drawn around a linked object; the halo keeps it visible on any color. */
  focusRing: { color: string; halo: string }
  /** Blends the tops of boxes (and the upper faces of pines) toward `color`; `cover` is 0–1. */
  snow?: { color: string; cover: number }
  /** What moves over the garden: drifting fireflies (default), falling leaves, snow, or blooming flowers. */
  live?: LiveEffect
  /**
   * Colors that give off light (lit windows, lamps): drawn at full brightness and without snow, in
   * a soft `halo` of light reaching `reach` tiles.
   */
  glow?: Partial<Record<ColorName, { reach: number; halo: string }>>
}

export type LiveEffect = 'fireflies' | 'leaves' | 'snow' | 'blooms'

export type Point = { x: number; y: number }
/** Which of a box's three camera-facing sides to draw: +z (top), +y (left), +x (right). */
export type Faces = { top: boolean; left: boolean; right: boolean }

/** World-space geometry produced by object builders, drawn back to front by `order`. */
export type Box = {
  kind: 'box'
  /** Id of the object that produced it. */
  owner: string
  x: number; y: number; z: number
  width: number; depth: number; height: number
  paint: Paint
  faces: Faces
  order: number
}
/** One tier of a pine: a square-based pyramid centered at (x, y). */
export type PineLayer = {
  kind: 'pine'
  /** Id of the object that produced it. */
  owner: string
  x: number; y: number; z: number
  radius: number
  /** Height of the tip above the base. */
  height: number
  /** Offset of the tip from the center, so tiers lean slightly toward the back. */
  tip: Point
  /** Position in its pine, counting from the bottom; picks the tier's greens. */
  tier: number
  order: number
}
export type Geometry = Box | PineLayer

export type Tile = Point & { fade: number; gridFade: number; variation: number; grass: boolean }
export type Firefly = Point & { z: number; phase: number }
/** A leaf falling from a canopy; it respawns somewhere else under the same tree each cycle. */
export type Leaf = { source: Point & { radius: number; height: number }; seed: number; period: number; phase: number; spin: number; shade: number }
export type Flake = Point & { z: number; seed: number; period: number; phase: number; size: number }
/** A flower that sprouts, blooms, and fades on a grass tile, then springs up on another one. */
export type Bloom = { seed: number; period: number; phase: number; scale: number }

type Area = { x: number; y: number; z: number; width: number; depth: number; height: number }

/** A patch of grass. Islands shape the ground, cast a soft shadow, and anchor objects. */
export type Island = Point & {
  id: string; radius: number
  /** `false` keeps scatters from planting here, e.g. a patch that only widens the grass under a creek. */
  plants?: boolean
}

/** Plants a `specimen` can be. */
export const species = ['sunflower', 'tulips', 'lavender', 'snowball', 'mushrooms'] as const
export type Species = typeof species[number]

export const tetrominoes = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'] as const
export type Tetromino = typeof tetrominoes[number]

/** Parameters for each object type, keyed by `type`. Add a type here and in `objectTypes`. */
export type ObjectParams = {
  /** Voxel oak with a tall trunk and a broad three-lobed canopy. */
  oak: { scale?: number }
  /** Four stacked pyramids on a thin trunk. */
  pine: { scale: number }
  /** A small leafy stem, optionally with a flower. */
  plant: { scale?: number; flower?: boolean }
  /** A boulder with a lighter cap. */
  rock: { scale: number }
  /**
   * Stepping stones centered `step` apart; `sway` shifts them alternately to either side
   * (minus on the first stone, plus on the next), so the path zigzags.
   */
  path: { stones: number; step: Point; sway?: Point }
  /** A slatted bench facing the camera. */
  bench: Record<never, never>
  /**
   * A stream flowing along local x, `length` long and up to `width` wide, narrowing near both ends,
   * built from small square cells with a bank around it. It wiggles `meander` (default 0.28) to
   * each side over one full wave and is lined with `pebbles` (default 6) on its banks.
   */
  creek: { length: number; width: number; meander?: number; pebbles?: number }
  /**
   * An arched footbridge spanning `length` along local x, `width` across (default 0.75), rising
   * `rise` (default 0.42) in the middle, with posts and handrails on stone footings.
   */
  bridge: { length?: number; width?: number; rise?: number }
  /** A showpiece plant, bigger than the scattered ones: one of a few species. */
  specimen: { species: Species; scale?: number }
  /**
   * A small house, `width` along local x and `depth` along y, with a stepped gable roof. The door
   * is on its +x side and the windows on its +y side, the two sides that face the camera unturned.
   * `shed` swaps the log walls for painted boards.
   */
  house: { width?: number; depth?: number; wallHeight?: number; chimney?: boolean; shed?: boolean; weathervane?: boolean }
  /** A mailbox on a post, its flag up. */
  mailbox: Record<never, never>
  /** A street lamp. */
  lamppost: Record<never, never>
  /** A post with `boards` signs pointing alternately along local x and y. */
  signpost: { boards: number }
  /** A raised wooden bed full of soil, `length` along local x and `width` along y, centered here. */
  planter: { length: number; width: number }
  /** A picket fence `length` long along local x, centered here. */
  fence: { length: number }
  /** A ping-pong table along local x, with its net, two paddles, and a ball. */
  pingpong: Record<never, never>
  /** A scrambled puzzle cube; each sticker's color is drawn from the `cube` swatch. */
  puzzleCube: { scale?: number }
  /** An upright tetromino standing in the local x–z plane, in a color from the `tetromino` swatch. */
  tetromino: { shape: Tetromino; color?: number }
  /** A nether portal: an obsidian frame standing in the local x–z plane around a purple glow. */
  portal: Record<never, never>
  /** A round pond of small square cells with a bank and a few pebbles. */
  pond: { radius: number; pebbles?: number }
  /** Scatters plants across islands, more on bigger ones, out to near their edges. */
  scatter: {
    count: number
    /** Every nth plant gets a flower. */
    flowerEvery: number
    /** Keeps plants out of a circle this wide around the scatter's own position. */
    clearRadius: number
    /**
     * Plants landing within this distance of another object's footprint (water, rocks, footings…)
     * are skipped. Skipping still uses up the plant's random draws, so the others stay put.
     * Defaults to 0.12; a negative value turns it off.
     */
    keepOut?: number
  }
}
export type ObjectType = keyof ObjectParams

type Placement = {
  /** Unique name. Also seeds the object's random generator when `seed` is omitted. */
  id: string
  /** Position relative to this island's center; otherwise relative to the world origin. */
  island?: string
  x?: number
  y?: number
  /** Seed for this object's random generator (any 32-bit number). */
  seed?: number
  /** Id of an entry in the config's `links`; hovering highlights the object and clicking follows it. */
  link?: string
} & Orientation

/**
 * Turns and flips an object around its position. `mirror` flips it left↔right on screen, then
 * `rotate` turns it clockwise (as seen on screen) in quarter turns, since boxes stay axis-aligned.
 */
export type Orientation = { rotate?: 0 | 90 | 180 | 270; mirror?: boolean }
export type GardenObject = { [K in ObjectType]: Placement & { type: K } & ObjectParams[K] }[ObjectType]

/** Where a linked object goes. `label` names it on hover and for screen readers. */
export type GardenLink = { label: string; href: string }

/** One plant in a `bed`: it becomes a specimen object and a link, both named `id`. */
export type BedPlant = GardenLink & { id: string; species: Species }

export type GardenConfig = {
  /** Destinations objects can link to, in the order keyboard users reach them. */
  links?: Record<string, GardenLink>
  /**
   * A bed of linked specimen plants, e.g. one per project: the n-th plant grows in the n-th spot
   * (relative to `island`'s center). Their links follow the `section` link in tab order.
   */
  bed?: { island: string; section?: string; spots: Point[]; plants: BedPlant[]; scale?: number }
  /** Ground tiles span -extent…extent on both axes; `seed` varies grass shades and tufts. */
  ground: { extent: number; seed: number }
  islands: Island[]
  /** Drawn in depth order; ties keep list order. */
  objects: GardenObject[]
  /** Drifting pollen/fireflies within a world-space box. */
  fireflies: { count: number; seed: number; area: Area }
  /** Leaves falling from every oak (palettes with `live: 'leaves'`). */
  leaves?: { count: number; seed: number }
  /** Snowfall within a world-space box (palettes with `live: 'snow'`). */
  snow?: { count: number; seed: number; area: Area }
  /** Flowers springing up on open grass (palettes with `live: 'blooms'`). */
  blooms?: { count: number; seed: number }
}

/** Where an object ended up in world space, for tooling. */
export type PlacedObject = Point & { id: string; type: ObjectType; island?: string; rotate: number; mirror: boolean; link?: string }

/** Everything the renderer needs, built once from a config. */
export type World = {
  tiles: Tile[]; geometry: Geometry[]; fireflies: Firefly[]; islands: Island[]; objects: PlacedObject[]
  links: Record<string, GardenLink>
  leaves: Leaf[]; flakes: Flake[]; blooms: Bloom[]
  /** Grass tiles a bloom can grow on: well inside an island and not hidden behind an object. */
  bloomSpots: Point[]
}
