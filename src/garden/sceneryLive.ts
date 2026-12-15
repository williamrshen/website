/**
 * Minimalistic live animations for the margin scenery: chimney smoke, periodic bees around the
 * raised flower plot, pond ripples and a jumping fish, Nether portal sparks, a periodic ping-pong
 * rally, and occasional falling oak leaves.
 *
 * Pure and deterministic: every animation is a function of `seconds` and seeded hashes (via
 * `cycleRandom`), so reduced motion freezes cleanly at `seconds = 0` and neighboring canvases
 * stay in sync. Canvas rendering lives in `sceneryCanvas.ts`.
 */
import { cycleRandom } from './live.ts'
import type { Point } from './types.ts'

export type SmokeEffect = {
  kind: 'smoke'
  /** Chimney flue top center in world coordinates. */
  x: number; y: number; z: number
  seed: number
}

export type BeeTarget = { x: number; y: number; z: number }

export type BeeEffect = {
  kind: 'bees'
  /** Planter center in world coordinates. */
  x: number; y: number; z: number
  /** Flower tops above the planter that bees can visit. */
  targets: BeeTarget[]
  seed: number
}

export type PondEffect = {
  kind: 'pond'
  /** Pond center and water surface height in world coordinates. */
  x: number; y: number; z: number
  radius: number
  seed: number
}

export type PortalEffect = {
  kind: 'portal'
  /** Inner purple portal opening bounding box in world coordinates. */
  x: number; y: number; z: number
  width: number; depth: number; height: number
  seed: number
}

export type PingPongPaddleSpec = {
  /** Resting paddle center in world coordinates. */
  x: number; y: number
  /** Resting paddle dimensions in world coordinates. */
  width: number; depth: number; height: number
  /** Which half of the table this paddle plays on along `axis` (`-1` or `1`). */
  side: -1 | 1
}

export type PingPongEffect = {
  kind: 'pingpong'
  /** Table center and top surface height in world coordinates. */
  x: number; y: number; z: number
  /** Half-length along the rally axis and half-width across the net. */
  halfLength: number; halfWidth: number
  /** `'x'` when rallies travel along world x; `'y'` when rotated 90°/270°. */
  axis: 'x' | 'y'
  /** Resting ball position (world coordinates) between rallies and under reduced motion. */
  rest: Point
  /** The two paddles on the table, animated during rallies and flat at rest. */
  paddles: PingPongPaddleSpec[]
  seed: number
}

export type OakLeafEffect = {
  kind: 'oakLeaf'
  /** Oak trunk center, canopy radius, and canopy height in world coordinates. */
  x: number; y: number; radius: number; height: number; scale: number
  seed: number
}

export type WeathervaneEffect = {
  kind: 'weathervane'
  /** Top of the weathervane spindle in world coordinates. */
  x: number; y: number; z: number
  seed: number
}

export type SceneryEffect =
  | SmokeEffect
  | BeeEffect
  | PondEffect
  | PortalEffect
  | PingPongEffect
  | OakLeafEffect
  | WeathervaneEffect

export const SMOKE_PUFFS = 4
export const BEE_COUNT = 2
export const POND_RIPPLES = 2
export const PORTAL_SPARKS = 6

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
const smooth = (value: number) => { const t = clamp01(value); return t * t * (3 - 2 * t) }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Splits `seconds + offset` into a cycle number `n` and elapsed time `local ∈ [0, period)`. */
function periodic(seconds: number, period: number, offset: number) {
  const shifted = seconds + offset
  const n = Math.floor(shifted / period)
  return { n, local: shifted - n * period }
}

/** One rising voxel wisp from a chimney at `seconds`. */
export function smokePuffAt(effect: SmokeEffect, index: number, seconds: number, winter = false) {
  const period = 5.6 + (index % 2) * 0.45
  const phase = index / SMOKE_PUFFS
  const cycle = seconds / period + phase
  const n = Math.floor(cycle)
  const f = cycle - n
  const seed = effect.seed ^ Math.imul(index + 1, 0x9e3779b9)
  const rise = (winter ? 2.15 : 1.85) * (0.9 + cycleRandom(seed, n, 1) * 0.2)
  const curl = Math.sin(f * Math.PI * 2 + cycleRandom(seed, n, 2) * Math.PI * 2) * 0.1 * f
  return {
    x: effect.x + 0.28 * f ** 1.2 + curl,
    y: effect.y - 0.32 * f ** 1.2 - curl * 0.6,
    z: effect.z - 0.03 + rise * f ** 0.9,
    size: 0.12 + 0.14 * f,
    alpha: smooth(f / 0.14) * (1 - smooth((f - 0.42) / 0.58)) * (winter ? 0.52 : 0.44),
  }
}

const beeSchedules = [
  { period: 16, active: 7.6, offset: -2.0 },
  { period: 23, active: 7.8, offset: -11.0 },
] as const

function beePointAt(effect: BeeEffect, seed: number, n: number, u: number, seconds: number) {
  const count = effect.targets.length
  const firstIndex = Math.floor(cycleRandom(seed, n, 1) * count)
  const secondIndex = count > 1 ? (firstIndex + 1 + Math.floor(cycleRandom(seed, n, 2) * (count - 1))) % count : 0
  const a = effect.targets[firstIndex]
  const b = effect.targets[secondIndex]
  const enterAngle = cycleRandom(seed, n, 3) * Math.PI * 2
  const exitAngle = enterAngle + Math.PI * (0.7 + cycleRandom(seed, n, 4) * 0.6)
  const p0 = { x: effect.x + Math.cos(enterAngle) * 1.35, y: effect.y + Math.sin(enterAngle) * 1.15, z: effect.z + 1.15 }
  const p3 = { x: effect.x + Math.cos(exitAngle) * 1.45, y: effect.y + Math.sin(exitAngle) * 1.25, z: effect.z + 1.25 }
  const hoverA = { x: a.x, y: a.y, z: a.z + 0.24 }
  const hoverB = { x: b.x, y: b.y, z: b.z + 0.24 }

  if (u < 0.22) {
    const t = smooth(u / 0.22)
    return {
      x: lerp(p0.x, hoverA.x, t) + Math.sin(t * Math.PI) * 0.12,
      y: lerp(p0.y, hoverA.y, t) - Math.sin(t * Math.PI) * 0.08,
      z: lerp(p0.z, hoverA.z, t) + Math.sin(t * Math.PI) * 0.1,
    }
  }
  if (u < 0.48) {
    const t = (u - 0.22) / 0.26
    const loop = t * Math.PI * 2
    const bob = Math.sin(t * Math.PI)
    return {
      x: hoverA.x + Math.sin(loop) * 0.11,
      y: hoverA.y + Math.sin(loop * 2) * 0.06,
      z: hoverA.z + Math.sin(seconds * 7.5) * 0.035 * bob,
    }
  }
  if (u < 0.64) {
    const t = smooth((u - 0.48) / 0.16)
    return {
      x: lerp(hoverA.x, hoverB.x, t),
      y: lerp(hoverA.y, hoverB.y, t),
      z: lerp(hoverA.z, hoverB.z, t) + Math.sin(t * Math.PI) * 0.18,
    }
  }
  if (u < 0.84) {
    const t = (u - 0.64) / 0.20
    const loop = t * Math.PI * 2
    const bob = Math.sin(t * Math.PI)
    return {
      x: hoverB.x + (1 - Math.cos(loop)) * 0.065,
      y: hoverB.y + Math.sin(loop) * 0.08,
      z: hoverB.z + Math.sin(seconds * 8.2 + 1.4) * 0.035 * bob,
    }
  }
  const t = smooth((u - 0.84) / 0.16)
  return {
    x: lerp(hoverB.x, p3.x, t) - Math.sin(t * Math.PI) * 0.1,
    y: lerp(hoverB.y, p3.y, t) + Math.sin(t * Math.PI) * 0.08,
    z: lerp(hoverB.z, p3.z, t) + Math.sin(t * Math.PI) * 0.1,
  }
}

/** One periodic bee visiting two flowers in the raised bed, or `null` while away. */
export function beeAt(effect: BeeEffect, index: number, seconds: number) {
  if (!effect.targets.length) return null
  const schedule = beeSchedules[index % beeSchedules.length]
  const { n, local } = periodic(seconds, schedule.period, schedule.offset)
  if (local >= schedule.active) return null
  const seed = effect.seed ^ Math.imul(index + 1, 0x85ebca6b)
  const u = local / schedule.active
  const pos = beePointAt(effect, seed, n, u, seconds)
  const ahead = beePointAt(effect, seed, n, Math.min(1, u + 0.015), seconds + 0.1)
  const alpha = smooth(u / 0.09) * (1 - smooth((u - 0.88) / 0.12))
  return {
    ...pos,
    dx: ahead.x - pos.x,
    dy: ahead.y - pos.y,
    wing: Math.sin(seconds * 46 + index * 2.1),
    alpha,
  }
}

const rippleSchedules = [
  { period: 5.4, duration: 2.4, offset: -1.2 },
  { period: 7.3, duration: 2.5, offset: -4.1 },
] as const

/** One periodic water ripple inside the pond, or `null` during its quiet pause. */
export function pondRippleAt(effect: PondEffect, index: number, seconds: number) {
  const schedule = rippleSchedules[index % rippleSchedules.length]
  const { n, local } = periodic(seconds, schedule.period, schedule.offset)
  if (local >= schedule.duration) return null
  const seed = effect.seed ^ Math.imul(index + 1, 0xc2b2ae35)
  const angle = cycleRandom(seed, n, 1) * Math.PI * 2
  const dist = Math.sqrt(cycleRandom(seed, n, 2)) * effect.radius * 0.5
  const p = local / schedule.duration
  const eased = 1 - (1 - p) * (1 - p)
  return {
    x: effect.x + Math.cos(angle) * dist,
    y: effect.y + Math.sin(angle) * dist,
    z: effect.z + 0.004,
    radius: 0.06 + eased * Math.min(0.42, effect.radius * 0.36),
    alpha: Math.min(1, p / 0.12) * (1 - p) ** 1.35 * 0.62,
  }
}

export type PondSplashRipple = { x: number; y: number; z: number; radius: number; alpha: number }
export type PondFishJump = {
  fish: { x: number; y: number; z: number; vx: number; vy: number; vz: number; p: number } | null
  launchRipple: PondSplashRipple | null
  landRipple: PondSplashRipple | null
  droplets: { x: number; y: number; z: number; alpha: number }[]
}

/** A periodic fish leaping across the pond with launch and splashdown ripples, or `null` between jumps. */
export function pondFishAt(effect: PondEffect, seconds: number): PondFishJump | null {
  const period = 12.5, jumpDuration = 1.05, rippleDuration = 2.15, offset = -5.2
  const { n, local } = periodic(seconds, period, offset)
  if (local >= jumpDuration + rippleDuration) return null

  const a0 = cycleRandom(effect.seed, n, 10) * Math.PI * 2
  const d0 = (0.1 + cycleRandom(effect.seed, n, 11) * 0.3) * effect.radius
  const x0 = effect.x + Math.cos(a0) * d0
  const y0 = effect.y + Math.sin(a0) * d0
  const dir = a0 + Math.PI * (0.65 + cycleRandom(effect.seed, n, 12) * 0.7)
  const span = Math.min(effect.radius * 0.62, 0.48 + cycleRandom(effect.seed, n, 13) * 0.2)
  let dx = x0 + Math.cos(dir) * span - effect.x
  let dy = y0 + Math.sin(dir) * span - effect.y
  const maxR = effect.radius * 0.52, r = Math.hypot(dx, dy)
  if (r > maxR && r > 0) { dx *= maxR / r; dy *= maxR / r }
  const x1 = effect.x + dx, y1 = effect.y + dy
  const peak = 0.52 + cycleRandom(effect.seed, n, 14) * 0.16

  const makeRipple = (rx: number, ry: number, elapsed: number): PondSplashRipple | null => {
    if (elapsed < 0 || elapsed >= rippleDuration) return null
    const p = elapsed / rippleDuration
    const eased = 1 - (1 - p) * (1 - p)
    return {
      x: rx, y: ry, z: effect.z + 0.004,
      radius: 0.07 + eased * Math.min(0.46, effect.radius * 0.4),
      alpha: Math.min(1, p / 0.1) * (1 - p) ** 1.3 * 0.72,
    }
  }

  let fish: PondFishJump['fish'] = null
  if (local < jumpDuration) {
    const p = local / jumpDuration
    fish = {
      x: lerp(x0, x1, p),
      y: lerp(y0, y1, p),
      z: effect.z + peak * 4 * p * (1 - p),
      vx: x1 - x0,
      vy: y1 - y0,
      vz: peak * 4 * (1 - 2 * p),
      p,
    }
  }

  const droplets: PondFishJump['droplets'] = []
  const addDrops = (ox: number, oy: number, elapsed: number, salt: number) => {
    const life = 0.34
    if (elapsed < 0 || elapsed >= life) return
    const q = elapsed / life
    for (let k = 0; k < 2; k++) {
      const angle = cycleRandom(effect.seed, n, salt + k) * Math.PI * 2
      const reach = (0.1 + cycleRandom(effect.seed, n, salt + k + 4) * 0.1) * q
      droplets.push({
        x: ox + Math.cos(angle) * reach,
        y: oy + Math.sin(angle) * reach,
        z: effect.z + 0.18 * 4 * q * (1 - q),
        alpha: (1 - q) * 0.75,
      })
    }
  }
  addDrops(x0, y0, local, 20)
  addDrops(x1, y1, local - jumpDuration, 30)

  return {
    fish,
    launchRipple: makeRipple(x0, y0, local),
    landRipple: makeRipple(x1, y1, local - jumpDuration),
    droplets,
  }
}

/** One tiny purple spark drifting inward toward the Nether portal at `seconds`. */
export function portalSparkAt(effect: PortalEffect, index: number, seconds: number) {
  const period = 3.2 + (index % 3) * 0.75
  const phase = index / PORTAL_SPARKS
  const cycle = seconds / period + phase
  const n = Math.floor(cycle)
  const f = cycle - n
  const seed = effect.seed ^ Math.imul(index + 1, 0x27d4eb2f)
  const tx = effect.x + (0.15 + cycleRandom(seed, n, 1) * 0.7) * effect.width
  const ty = effect.y + (0.15 + cycleRandom(seed, n, 2) * 0.7) * effect.depth
  const tz = effect.z + (0.15 + cycleRandom(seed, n, 3) * 0.7) * effect.height
  // Biased slightly toward the camera-facing +x/+y side so sparks stay legible around the frame.
  const ox = (cycleRandom(seed, n, 4) - 0.35) * 1.25
  const oy = (cycleRandom(seed, n, 5) - 0.35) * 1.25
  const oz = (cycleRandom(seed, n, 6) - 0.5) * 0.95
  const pull = f * f
  return {
    x: tx + ox * (1 - pull),
    y: ty + oy * (1 - pull),
    z: tz + oz * (1 - pull),
    size: (1 - 0.45 * f) * (0.055 + cycleRandom(seed, n, 7) * 0.03),
    alpha: smooth(f / 0.18) * (1 - smooth((f - 0.74) / 0.26)) * 0.78,
    light: cycleRandom(seed, n, 8) > 0.45,
  }
}

export type PingPongPaddleState = {
  /** World-space center (x, y) and bottom height z. */
  x: number; y: number; z: number
  width: number; depth: number; height: number
  /** 0 when resting flat on the table; 1 when upright in play. */
  lift: number
}

export type PingPongState = {
  ball: { x: number; y: number; z: number; resting: boolean }
  paddles: PingPongPaddleState[]
}

/** Crisp backswing → strike → follow-through → recovery offset along the rally axis. */
function paddleSwingOffset(dt: number, side: -1 | 1) {
  if (dt <= -0.3 || dt >= 0.28) return 0
  if (dt < -0.14) return side * 0.1 * smooth((dt + 0.3) / 0.16)
  if (dt < 0) return side * 0.1 * (1 - smooth((dt + 0.14) / 0.14))
  if (dt < 0.09) return -side * 0.1 * smooth(dt / 0.09)
  return -side * 0.1 * (1 - smooth((dt - 0.09) / 0.19))
}

/**
 * Full ping-pong state (ball + both paddles) at `seconds`: paddles lift upright, track the ball's
 * shots and swing at each impact across a 4-shot rally, then settle back flat onto the table.
 */
export function pingPongAt(effect: PingPongEffect, seconds: number): PingPongState {
  const period = 14.0, readyDuration = 0.55, rallyDuration = 5.4, settleDuration = 0.9, offset = -3.0
  const { n, local } = periodic(seconds, period, offset)
  const toWorld = (along: number, across: number) =>
    effect.axis === 'x'
      ? { x: effect.x + along, y: effect.y + across }
      : { x: effect.x + across, y: effect.y + along }
  const toLocal = (pt: Point) =>
    effect.axis === 'x'
      ? { along: pt.x - effect.x, across: pt.y - effect.y }
      : { along: pt.y - effect.y, across: pt.x - effect.x }
  const restLocal = toLocal(effect.rest)

  const restingPaddles = (): PingPongPaddleState[] =>
    effect.paddles.map((spec) => ({
      x: spec.x, y: spec.y, z: effect.z,
      width: spec.width, depth: spec.depth, height: spec.height,
      lift: 0,
    }))

  const activeTotal = readyDuration + rallyDuration + settleDuration
  if (local >= activeTotal) {
    return { ball: { x: effect.rest.x, y: effect.rest.y, z: effect.z, resting: true }, paddles: restingPaddles() }
  }

  const shots = 4, shotDuration = rallyDuration / shots
  const startSign = restLocal.along >= 0 ? 1 : -1

  const waypoint = (k: number) => {
    if (k === 0 || k === shots) return { ...restLocal, z: effect.z }
    const side = k % 2 === 1 ? -startSign : startSign
    return {
      along: side * effect.halfLength * (0.62 + cycleRandom(effect.seed, n * 16 + k, 1) * 0.14),
      across: -side * effect.halfWidth * (0.18 + cycleRandom(effect.seed, n * 16 + k, 2) * 0.38),
      z: effect.z + 0.09,
    }
  }

  // Ball state across ready → rally → settle.
  const rallyTime = local - readyDuration
  let ball: PingPongState['ball']
  if (rallyTime < 0) {
    ball = { x: effect.rest.x, y: effect.rest.y, z: effect.z, resting: false }
  } else if (rallyTime >= rallyDuration) {
    const q = (rallyTime - rallyDuration) / settleDuration
    const hop = Math.abs(Math.sin(q * Math.PI * 2)) * 0.11 * (1 - q) ** 1.5
    ball = { x: effect.rest.x, y: effect.rest.y, z: effect.z + hop, resting: false }
  } else {
    const shot = Math.min(shots - 1, Math.floor(rallyTime / shotDuration))
    const s = (rallyTime - shot * shotDuration) / shotDuration
    const from = waypoint(shot), to = waypoint(shot + 1)
    if (shot === shots - 1) {
      const pos = toWorld(lerp(from.along, to.along, s), lerp(from.across, to.across, s))
      const z = lerp(from.z, to.z, s) + 0.34 * 4 * s * (1 - s)
      ball = { ...pos, z, resting: false }
    } else {
      const bounceAt = 0.68
      const bounce = { along: to.along * 0.62, across: lerp(from.across, to.across, bounceAt) }
      if (s < bounceAt) {
        const u = s / bounceAt
        const pos = toWorld(lerp(from.along, bounce.along, u), lerp(from.across, bounce.across, u))
        const z = lerp(from.z, effect.z, u) + 0.34 * 4 * u * (1 - u)
        ball = { ...pos, z, resting: false }
      } else {
        const v = (s - bounceAt) / (1 - bounceAt)
        const pos = toWorld(lerp(bounce.along, to.along, v), lerp(bounce.across, to.across, v))
        const z = lerp(effect.z, to.z, v) + 0.06 * 4 * v * (1 - v)
        ball = { ...pos, z, resting: false }
      }
    }
  }

  // Paddle state: lift upright during ready, track & swing through each hit on their side, lay flat during settle.
  const lift = rallyTime < 0
    ? smooth(local / readyDuration)
    : rallyTime > rallyDuration
      ? 1 - smooth((rallyTime - rallyDuration) / settleDuration)
      : 1

  const paddles: PingPongPaddleState[] = effect.paddles.map((spec) => {
    const padRest = toLocal(spec)
    const hits: { time: number; along: number; across: number; z: number }[] = []
    for (let k = 0; k < shots; k++) {
      const wp = waypoint(k)
      const wpSide = k === 0 ? startSign : (k % 2 === 1 ? -startSign : startSign)
      if (wpSide === spec.side) hits.push({ time: k * shotDuration, ...wp })
    }

    const readyAlong = spec.side * effect.halfLength * 0.78
    const hitPose = (hit: typeof hits[number]) => ({
      along: hit.along + spec.side * 0.055,
      across: hit.across,
      z: Math.max(effect.z + 0.015, hit.z - 0.08),
    })

    const clampedTime = Math.max(0, Math.min(rallyDuration, rallyTime))
    let target = { along: readyAlong, across: padRest.across, z: effect.z + 0.04 }
    if (hits.length) {
      const first = hitPose(hits[0])
      if (clampedTime <= hits[0].time) {
        if (hits[0].time <= 0) target = first
        else {
          const track = smooth((clampedTime - hits[0].time * 0.15) / (hits[0].time * 0.85))
          target = {
            along: lerp(readyAlong, first.along, track),
            across: lerp(padRest.across, first.across, track),
            z: lerp(effect.z + 0.04, first.z, track),
          }
        }
      } else {
        let prev = hits[0]
        let found = false
        for (let i = 1; i < hits.length; i++) {
          const next = hits[i]
          if (clampedTime <= next.time) {
            const p0 = hitPose(prev), p1 = hitPose(next)
            const hold = Math.min(0.28, (next.time - prev.time) * 0.25)
            const travel = Math.min(1.1, Math.max(0.01, next.time - prev.time - hold))
            const track = smooth((clampedTime - (prev.time + hold)) / travel)
            target = {
              along: lerp(p0.along, p1.along, track),
              across: lerp(p0.across, p1.across, track),
              z: lerp(p0.z, p1.z, track),
            }
            found = true
            break
          }
          prev = next
        }
        if (!found) {
          const last = hitPose(hits[hits.length - 1])
          const recover = smooth((clampedTime - (hits[hits.length - 1].time + 0.28)) / 0.55)
          target = {
            along: lerp(last.along, readyAlong, recover),
            across: lerp(last.across, padRest.across, recover * 0.4),
            z: lerp(last.z, effect.z + 0.04, recover),
          }
        }
      }
    }

    let swing = 0
    for (const hit of hits) swing += paddleSwingOffset(rallyTime - hit.time, spec.side)

    const along = lerp(padRest.along, target.along + swing, lift)
    const across = lerp(padRest.across, target.across, lift)
    const pos = toWorld(along, across)
    const z = lerp(effect.z, target.z, lift)

    const restAlongSize = effect.axis === 'x' ? spec.width : spec.depth
    const restAcrossSize = effect.axis === 'x' ? spec.depth : spec.width
    const alongSize = lerp(restAlongSize, 0.045, lift)
    const acrossSize = lerp(restAcrossSize, 0.21, lift)
    const height = lerp(spec.height, 0.21, lift)
    return {
      x: pos.x,
      y: pos.y,
      z,
      width: effect.axis === 'x' ? alongSize : acrossSize,
      depth: effect.axis === 'x' ? acrossSize : alongSize,
      height,
      lift,
    }
  })

  return { ball, paddles }
}

/** Ping-pong ball position at `seconds`: periodic 4-shot rally with table bounces, resting between rallies. */
export function pingPongBallAt(effect: PingPongEffect, seconds: number) {
  return pingPongAt(effect, seconds).ball
}

/** One occasional leaf tumbling from a scenery oak canopy, or `null` during its quiet pause. */
export function oakLeafAt(effect: OakLeafEffect, index: number, seconds: number, autumn: boolean) {
  const period = autumn ? 7.8 + index * 2.1 : 13.5
  const active = autumn ? 6.2 : 5.4
  const offset = autumn ? -1.5 - index * 3.8 : -3.8
  const { n, local } = periodic(seconds, period, offset)
  if (local >= active) return null
  const seed = effect.seed ^ Math.imul(index + 1, 0x2c1b3c6d)
  const f = local / active
  const angle = cycleRandom(seed, n, 1) * Math.PI * 2
  const dist = Math.sqrt(cycleRandom(seed, n, 2)) * effect.radius
  const startX = effect.x + Math.cos(angle) * dist
  const startY = effect.y + Math.sin(angle) * dist
  const top = effect.height * (0.58 + cycleRandom(seed, n, 3) * 0.38)
  const falling = Math.min(1, f / 0.78)
  const sway = Math.sin(seconds * 1.8 + n * 3.1 + index * 5) * 0.24 * (1 - falling * 0.65)
  return {
    x: startX + falling * 0.62 + sway,
    y: startY + falling * 0.42 - sway * 0.55,
    z: top * (1 - falling),
    alpha: f < 0.78 ? Math.min(1, f / 0.08) : 1 - (f - 0.78) / 0.22,
    tumble: falling < 1 ? seconds * (2.0 + cycleRandom(seed, n, 4) * 1.8) + n * 4 : 0,
    shade: Math.floor(cycleRandom(seed, n, 5) * 6),
  }
}

export type WindWisp = {
  /** World-space polyline points along the gust streak. */
  points: { x: number; y: number; z: number }[]
  alpha: number
}

export type WeathervaneState = {
  /** Horizontal heading of the weathervane arrow in world radians. */
  angle: number
  /** True while a periodic gust is spinning the vane. */
  gusting: boolean
  /** Delicate wind streaks sweeping past the roof during a gust. */
  wisps: WindWisp[]
}

/** Weathervane heading and periodic wind-gust streaks at `seconds`. */
export function weathervaneAt(effect: WeathervaneEffect, seconds: number): WeathervaneState {
  const period = 11.5, gustDuration = 3.2, offset = -2.6
  const { n, local } = periodic(seconds, period, offset)
  const heading = (cycleIndex: number) => cycleRandom(effect.seed, cycleIndex, 1) * Math.PI * 2

  if (local >= gustDuration) {
    const calm = local - gustDuration
    const calmSpan = period - gustDuration
    const envelope = smooth(calm / 0.5) * smooth((calmSpan - calm) / 0.5)
    const sway = Math.sin(calm * 1.45) * 0.045 * envelope
    return { angle: heading(n) + sway, gusting: false, wisps: [] }
  }

  const p = local / gustDuration
  const from = heading(n - 1), to = heading(n)
  const delta = ((to - from) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)
  const dir = cycleRandom(effect.seed, n, 2) > 0.5 ? 1 : -1
  const turns = 2 + Math.floor(cycleRandom(effect.seed, n, 3) * 2)
  const sweep = dir > 0 ? turns * Math.PI * 2 + delta : -(turns * Math.PI * 2 + (Math.PI * 2 - delta))

  const u = clamp01(p / 0.78)
  const spin = smooth(u ** 0.72)
  const w = clamp01((p - 0.68) / 0.32)
  const wobble = dir * Math.sin(w * Math.PI * 3) * (1 - w) ** 2 * 0.28
  const angle = from + sweep * spin + wobble

  // Two delicate horizontal wind streaks sweeping across the roof along screen-x (world +x/-y).
  const wisps: WindWisp[] = []
  const ux = dir * Math.SQRT1_2, uy = -dir * Math.SQRT1_2
  const px = Math.SQRT1_2, py = Math.SQRT1_2
  for (let k = 0; k < 2; k++) {
    const start = k * 0.14, span = 0.52
    if (p < start || p > start + span) continue
    const q = (p - start) / span
    const head = lerp(-1.15, 1.25, q)
    const length = 0.72 * Math.sin(q * Math.PI)
    if (length < 0.05) continue
    const tail = head - length
    const baseZ = effect.z + (k === 0 ? 0.18 : -0.14)
    const sideOffset = k === 0 ? -0.18 : 0.22
    const phase = k * 2.2 + cycleRandom(effect.seed, n, 5 + k) * Math.PI
    const points: WindWisp['points'] = []
    const steps = 6
    for (let i = 0; i <= steps; i++) {
      const s = lerp(tail, head, i / steps)
      const wave = Math.sin(s * 2.6 + phase) * 0.055
      points.push({
        x: effect.x + ux * s + px * sideOffset,
        y: effect.y + uy * s + py * sideOffset,
        z: baseZ + wave,
      })
    }
    const alpha = smooth(q / 0.22) * (1 - smooth((q - 0.68) / 0.32)) * 0.42
    wisps.push({ points, alpha })
  }

  return { angle, gusting: true, wisps }
}

/** Conservative world-space corners covering an effect's full range, for per-canvas culling. */
export function effectWorldCorners(effect: SceneryEffect): [number, number, number][] {
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): [number, number, number][] => [
    [x0, y0, z0], [x1, y0, z0], [x0, y1, z0], [x1, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [x1, y1, z1],
  ]
  if (effect.kind === 'smoke') return box(effect.x - 0.9, effect.x + 1.1, effect.y - 1.1, effect.y + 0.9, effect.z - 0.2, effect.z + 2.6)
  if (effect.kind === 'bees') return box(effect.x - 2.1, effect.x + 2.1, effect.y - 2.1, effect.y + 2.1, effect.z, effect.z + 1.8)
  if (effect.kind === 'pond') {
    const r = effect.radius + 0.5
    return box(effect.x - r, effect.x + r, effect.y - r, effect.y + r, effect.z - 0.1, effect.z + 1.0)
  }
  if (effect.kind === 'portal') return box(effect.x - 1.2, effect.x + effect.width + 1.2, effect.y - 1.2, effect.y + effect.depth + 1.2, effect.z - 0.8, effect.z + effect.height + 1.0)
  if (effect.kind === 'pingpong') {
    const r = Math.max(effect.halfLength, effect.halfWidth) + 0.4
    return box(effect.x - r, effect.x + r, effect.y - r, effect.y + r, effect.z, effect.z + 0.8)
  }
  if (effect.kind === 'weathervane') return box(effect.x - 1.6, effect.x + 1.6, effect.y - 1.6, effect.y + 1.6, effect.z - 0.4, effect.z + 0.6)
  const r = effect.radius + 1.1
  return box(effect.x - r, effect.x + r, effect.y - r, effect.y + r, 0, effect.height + 0.2)
}
