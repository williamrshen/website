import { drawGeometry, drawHalo, drawIslandShadow, drawTile, drawVoxel, glowOf, mix, polygon, shade, type Surface } from './draw.ts'
import type { Scenery, SceneryCanvas } from './scenery.ts'
import {
  BEE_COUNT, beeAt, effectWorldCorners, oakLeafAt, pingPongAt, POND_RIPPLES, pondFishAt, pondRippleAt,
  PORTAL_SPARKS, portalSparkAt, SMOKE_PUFFS, smokePuffAt, weathervaneAt,
  type BeeEffect, type OakLeafEffect, type PingPongEffect, type PondEffect, type PortalEffect, type SceneryEffect, type SmokeEffect,
  type WeathervaneEffect,
} from './sceneryLive.ts'
import type { Geometry, Palette, Point } from './types.ts'

type Bounds = { left: number; top: number; right: number; bottom: number }

/** Screen bounds of each piece of geometry, computed once per scenery. */
const geometryBounds = new WeakMap<Scenery, Bounds[]>()
/** Screen bounds of each live effect, computed once per scenery. */
const effectBounds = new WeakMap<Scenery, Bounds[]>()

function projectBounds(scenery: Scenery, corners: [number, number, number][]): Bounds {
  const points = corners.map(([x, y, z]) => scenery.project(x, y, z))
  const xs = points.map((point) => point.x), ys = points.map((point) => point.y)
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
}

function boundsOf(scenery: Scenery): Bounds[] {
  let bounds = geometryBounds.get(scenery)
  if (!bounds) {
    bounds = scenery.geometry.map((item: Geometry) => {
      const corners: [number, number, number][] = item.kind === 'pine'
        ? [[item.x - item.radius, item.y - item.radius, item.z], [item.x + item.radius, item.y + item.radius, item.z],
          [item.x + item.radius, item.y - item.radius, item.z], [item.x - item.radius, item.y + item.radius, item.z],
          [item.x, item.y, item.z + item.height]]
        : [item.x, item.x + item.width].flatMap((x) => [item.y, item.y + item.depth].flatMap((y): [number, number, number][] => [[x, y, item.z], [x, y, item.z + item.height]]))
      return projectBounds(scenery, corners)
    })
    geometryBounds.set(scenery, bounds)
  }
  return bounds
}

function effectBoundsOf(scenery: Scenery): Bounds[] {
  let bounds = effectBounds.get(scenery)
  if (!bounds) {
    bounds = scenery.effects.map((effect) => projectBounds(scenery, effectWorldCorners(effect)))
    effectBounds.set(scenery, bounds)
  }
  return bounds
}

const overlaps = (a: Bounds, rect: SceneryCanvas) =>
  a.right >= rect.left && a.left <= rect.left + rect.width && a.bottom >= rect.top && a.top <= rect.top + rect.height

/** True if any live scenery effect reaches into `rect`. */
export function hasSceneryEffects(scenery: Scenery, rect: SceneryCanvas) {
  return effectBoundsOf(scenery).some((bounds) => overlaps(bounds, rect))
}

/**
 * Draws the static part of the scenery inside `rect` (container pixels) onto a canvas sized to it:
 * the ground, island shadows, every object back to front, then the light from any that glow. Each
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

/** Copies the cached static scenery layer onto `canvas` and draws live effects at `seconds`. */
export function compositeScenery(
  canvas: HTMLCanvasElement,
  cache: HTMLCanvasElement,
  scenery: Scenery,
  rect: SceneryCanvas,
  palette: Palette,
  dpr: number,
  seconds: number,
) {
  if (canvas.width !== cache.width) canvas.width = cache.width
  if (canvas.height !== cache.height) canvas.height = cache.height
  const context = canvas.getContext('2d')
  if (!context) return
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, canvas.width, canvas.height)
  if (cache.width && cache.height) context.drawImage(cache, 0, 0)
  context.setTransform(dpr, 0, 0, dpr, -rect.left * dpr, -rect.top * dpr)
  const surface: Surface = { context, project: scenery.project, unit: scenery.unit }
  const bounds = effectBoundsOf(scenery)
  scenery.effects.forEach((effect, index) => {
    if (overlaps(bounds[index], rect)) drawSceneryEffect(surface, effect, palette, seconds)
  })
  context.globalAlpha = 1
}

function drawSmoke(surface: Surface, effect: SmokeEffect, palette: Palette, seconds: number) {
  const { context } = surface
  const winter = Boolean(palette.snow)
  const color = palette.light.box < 0.8
    ? mix(palette.colors.chimney, '#e8ece6', 0.44)
    : mix(palette.colors.chimney, '#f3f2e9', 0.22)
  const dim = Math.max(0.78, palette.light.box)
  const puffs = Array.from({ length: SMOKE_PUFFS }, (_, index) => smokePuffAt(effect, index, seconds, winter))
    .filter((puff) => puff.alpha > 0.01)
    .sort((a, b) => (a.x + a.y + a.z * 0.8) - (b.x + b.y + b.z * 0.8))
  for (const puff of puffs) {
    context.globalAlpha = puff.alpha
    drawVoxel(surface, puff.x - puff.size / 2, puff.y - puff.size / 2, puff.z, puff.size, puff.size, puff.size * 0.85, color, dim)
  }
}

function drawBees(surface: Surface, effect: BeeEffect, palette: Palette, seconds: number) {
  if (palette.snow) return
  const { context, project, unit } = surface
  const dim = Math.max(0.76, palette.light.box)
  for (let i = 0; i < BEE_COUNT; i++) {
    const bee = beeAt(effect, i, seconds)
    if (!bee || bee.alpha < 0.01) continue
    const len = Math.hypot(bee.dx, bee.dy) || 1
    const ux = bee.dx / len, uy = bee.dy / len
    context.globalAlpha = bee.alpha
    // Dark abdomen stripe slightly behind the golden thorax.
    drawVoxel(surface, bee.x - ux * 0.065 - 0.032, bee.y - uy * 0.065 - 0.032, bee.z, 0.064, 0.064, 0.064, '#3c342a', dim)
    drawVoxel(surface, bee.x - 0.045, bee.y - 0.045, bee.z, 0.09, 0.09, 0.072, '#e6bc3e', dim)
    // Tiny fluttering translucent wings perched above the body.
    const top = project(bee.x, bee.y, bee.z + 0.08)
    const flap = bee.wing * Math.max(1.1, unit * 0.065)
    const span = Math.max(2.1, unit * 0.13)
    const wingH = Math.max(1.1, unit * 0.06)
    context.globalAlpha = bee.alpha * 0.78
    polygon(context, [
      { x: top.x - 0.5, y: top.y },
      { x: top.x - span, y: top.y - wingH - flap },
      { x: top.x - span * 0.35, y: top.y - wingH * 1.4 - flap * 0.6 },
    ], '#faf8f0')
    polygon(context, [
      { x: top.x + 0.5, y: top.y },
      { x: top.x + span, y: top.y - wingH + flap },
      { x: top.x + span * 0.35, y: top.y - wingH * 1.4 + flap * 0.6 },
    ], '#faf8f0')
  }
}

function drawWaterRipple({ context, project, unit }: Surface, x: number, y: number, z: number, radius: number, alpha: number, palette: Palette) {
  if (alpha < 0.01) return
  const center = project(x, y, z)
  const rx = radius * Math.SQRT2 * unit
  const ry = rx * 0.5
  const color = shade(mix(palette.colors.waterLight, '#ffffff', 0.48), Math.max(0.78, palette.light.box))
  context.strokeStyle = color
  context.lineWidth = Math.max(1, unit * 0.055)
  context.globalAlpha = alpha
  context.beginPath()
  context.ellipse(center.x, center.y, rx, ry, 0, 0, Math.PI * 2)
  context.stroke()
  if (rx > 3.5) {
    context.globalAlpha = alpha * 0.42
    context.beginPath()
    context.ellipse(center.x, center.y, rx * 0.6, ry * 0.6, 0, 0, Math.PI * 2)
    context.stroke()
  }
}

function drawPond(surface: Surface, effect: PondEffect, palette: Palette, seconds: number) {
  if (palette.snow) return
  const { context, project, unit } = surface
  for (let i = 0; i < POND_RIPPLES; i++) {
    const ripple = pondRippleAt(effect, i, seconds)
    if (ripple) drawWaterRipple(surface, ripple.x, ripple.y, ripple.z, ripple.radius, ripple.alpha, palette)
  }
  const jump = pondFishAt(effect, seconds)
  if (!jump) return
  if (jump.launchRipple) drawWaterRipple(surface, jump.launchRipple.x, jump.launchRipple.y, jump.launchRipple.z, jump.launchRipple.radius, jump.launchRipple.alpha, palette)
  if (jump.landRipple) drawWaterRipple(surface, jump.landRipple.x, jump.landRipple.y, jump.landRipple.z, jump.landRipple.radius, jump.landRipple.alpha, palette)

  const dropColor = shade(mix(palette.colors.waterLight, '#ffffff', 0.6), Math.max(0.8, palette.light.box))
  const dropSize = Math.max(1.4, unit * 0.08)
  context.fillStyle = dropColor
  for (const drop of jump.droplets) {
    const pt = project(drop.x, drop.y, drop.z)
    context.globalAlpha = drop.alpha
    context.fillRect(pt.x - dropSize / 2, pt.y - dropSize / 2, dropSize, dropSize)
  }

  if (jump.fish) {
    const { x, y, z, vx, vy, vz, p } = jump.fish
    const pt = project(x, y, z)
    const next = project(x + vx * 0.05, y + vy * 0.05, z + vz * 0.05)
    const sdx = next.x - pt.x, sdy = next.y - pt.y
    const slen = Math.hypot(sdx, sdy) || 1
    const fx = sdx / slen, fy = sdy / slen
    const px = -fy, py = fx
    const len = Math.max(4.6, unit * 0.28)
    const halfW = len * 0.27
    const at = (along: number, across: number): Point => ({ x: pt.x + fx * along + px * across, y: pt.y + fy * along + py * across })
    const dim = Math.max(0.75, palette.light.box)
    const alpha = Math.min(1, p / 0.1) * Math.min(1, (1 - p) / 0.1)
    context.globalAlpha = alpha
    // Crisp voxel-styled koi silhouette aligned to the parabolic arc.
    polygon(context, [
      at(len * 0.55, 0),
      at(len * 0.12, halfW),
      at(-len * 0.34, halfW * 0.45),
      at(-len * 0.62, halfW * 0.95),
      at(-len * 0.48, 0),
      at(-len * 0.62, -halfW * 0.95),
      at(-len * 0.34, -halfW * 0.45),
      at(len * 0.12, -halfW),
    ], shade('#de7e4b', dim * 1.04))
    // Subtle pale dorsal/belly highlight.
    polygon(context, [
      at(len * 0.42, 0),
      at(len * 0.08, halfW * 0.45),
      at(-len * 0.2, 0),
    ], shade('#f3d6b3', dim))
  }
}

function drawPortal(surface: Surface, effect: PortalEffect, palette: Palette, seconds: number) {
  const { context, project, unit } = surface
  const glowing = Boolean(palette.glow?.portalLight)
  const dim = glowing ? 1 : palette.light.box
  // Gentle shimmer across the wide camera-facing side of the purple opening.
  const shimmer = 0.05 + 0.09 * (0.5 + 0.5 * Math.sin(seconds * 1.7))
  context.globalAlpha = shimmer
  const frontFace = effect.width >= effect.depth
    ? [
        project(effect.x, effect.y + effect.depth, effect.z),
        project(effect.x + effect.width, effect.y + effect.depth, effect.z),
        project(effect.x + effect.width, effect.y + effect.depth, effect.z + effect.height),
        project(effect.x, effect.y + effect.depth, effect.z + effect.height),
      ]
    : [
        project(effect.x + effect.width, effect.y, effect.z),
        project(effect.x + effect.width, effect.y + effect.depth, effect.z),
        project(effect.x + effect.width, effect.y + effect.depth, effect.z + effect.height),
        project(effect.x + effect.width, effect.y, effect.z + effect.height),
      ]
  polygon(context, frontFace, shade(palette.colors.portalLight, dim * 1.08))

  for (let i = 0; i < PORTAL_SPARKS; i++) {
    const spark = portalSparkAt(effect, i, seconds)
    if (spark.alpha < 0.01) continue
    const pt = project(spark.x, spark.y, spark.z)
    const size = Math.max(1.5, spark.size * unit * 1.4)
    const color = shade(spark.light ? palette.colors.portalLight : palette.colors.portal, dim * 1.05)
    context.globalAlpha = spark.alpha
    context.fillStyle = color
    if (glowing) { context.shadowBlur = 4; context.shadowColor = palette.colors.portalLight }
    context.fillRect(pt.x - size / 2, pt.y - size / 2, size, size)
    context.shadowBlur = 0
  }
}

function drawPingPong(surface: Surface, effect: PingPongEffect, palette: Palette, seconds: number) {
  const { context, project, unit } = surface
  const { ball, paddles } = pingPongAt(effect, seconds)

  // Soft shadows on the table directly under lifted paddles and the ball.
  context.fillStyle = '#1d2b2b'
  for (const paddle of paddles) {
    if (paddle.lift <= 0.05) continue
    const along = effect.axis === 'x' ? paddle.x - effect.x : paddle.y - effect.y
    const across = effect.axis === 'x' ? paddle.y - effect.y : paddle.x - effect.x
    if (Math.abs(along) > effect.halfLength + 0.08 || Math.abs(across) > effect.halfWidth + 0.08) continue
    const center = project(paddle.x, paddle.y, effect.z + 0.005)
    const rx = Math.max(1.8, 0.1 * unit)
    context.globalAlpha = 0.2 * paddle.lift
    context.beginPath()
    context.ellipse(center.x, center.y, rx, rx * 0.5, 0, 0, Math.PI * 2)
    context.fill()
  }

  const heightAbove = Math.max(0, ball.z - effect.z)
  const shadowCenter = project(ball.x, ball.y, effect.z + 0.005)
  const shadowScale = Math.max(0.45, 1 - heightAbove * 0.9)
  const rx = Math.max(1.2, 0.055 * shadowScale * unit)
  context.globalAlpha = Math.max(0.08, 0.28 * (1 - heightAbove * 1.15))
  context.beginPath()
  context.ellipse(shadowCenter.x, shadowCenter.y, rx, rx * 0.5, 0, 0, Math.PI * 2)
  context.fill()

  // Painter's order across both paddles and the ball.
  context.globalAlpha = 1
  const ballSize = 0.06
  type Piece = { order: number; draw(): void }
  const pieces: Piece[] = [
    ...paddles.map((paddle) => {
      const x = paddle.x - paddle.width / 2, y = paddle.y - paddle.depth / 2
      return {
        order: x + y + paddle.z * 0.8,
        draw: () => drawVoxel(surface, x, y, paddle.z, paddle.width, paddle.depth, paddle.height, palette.colors.paddle, palette.light.box),
      }
    }),
    {
      order: (ball.x - ballSize / 2) + (ball.y - ballSize / 2) + ball.z * 0.8,
      draw: () => drawVoxel(surface, ball.x - ballSize / 2, ball.y - ballSize / 2, ball.z, ballSize, ballSize, ballSize, palette.colors.tableLine, palette.light.box),
    },
  ]
  pieces.sort((a, b) => a.order - b.order)
  for (const piece of pieces) piece.draw()
}

function drawOakLeaf(surface: Surface, effect: OakLeafEffect, palette: Palette, seconds: number) {
  if (palette.snow) return
  const { context, project, unit } = surface
  const autumn = palette.live === 'leaves'
  const count = autumn ? 2 : 1
  const leaves = palette.swatches.leaves
  const size = Math.max(2.2, unit * 0.13)
  for (let i = 0; i < count; i++) {
    const at = oakLeafAt(effect, i, seconds, autumn)
    if (!at || at.alpha < 0.01) continue
    const point = project(at.x, at.y, at.z)
    const turn = Math.cos(at.tumble)
    const width = size * Math.max(0.25, Math.abs(turn))
    const height = size * 0.62
    const tilt = Math.sin(at.tumble * 0.5) * 0.6
    const cos = Math.cos(tilt), sin = Math.sin(tilt)
    const corner = (dx: number, dy: number): Point => ({ x: point.x + dx * cos - dy * sin, y: point.y + dx * sin + dy * cos })
    context.globalAlpha = Math.max(0, at.alpha)
    polygon(
      context,
      [corner(-width, 0), corner(0, -height), corner(width, 0), corner(0, height)],
      shade(leaves[at.shade % leaves.length], palette.light.box * (turn > 0 ? 1.05 : 0.8)),
    )
  }
}

function drawWeathervane(surface: Surface, effect: WeathervaneEffect, palette: Palette, seconds: number) {
  const { context, project, unit } = surface
  const state = weathervaneAt(effect, seconds)
  const evening = palette.light.box < 0.8
  context.save()
  try {
    // Delicate wind streaks sweeping across the roof during a gust.
    if (state.wisps.length) {
      const wispColor = evening
        ? mix(palette.colors.chimney, '#e8ece6', 0.48)
        : mix(palette.colors.chimney, '#d8d4c8', 0.15)
      context.strokeStyle = wispColor
      context.lineWidth = Math.max(1, unit * 0.055)
      context.lineCap = 'round'
      context.lineJoin = 'round'
      for (const wisp of state.wisps) {
        if (wisp.alpha < 0.01 || wisp.points.length < 2) continue
        context.globalAlpha = wisp.alpha * (evening ? 0.8 : 1)
        context.beginPath()
        wisp.points.forEach((point, index) => {
          const projected = project(point.x, point.y, point.z)
          if (index) context.lineTo(projected.x, projected.y)
          else context.moveTo(projected.x, projected.y)
        })
        context.stroke()
      }
    }

    // Rotating weathervane arrow atop the spindle.
    context.globalAlpha = 1
    const fx = Math.cos(state.angle), fy = Math.sin(state.angle)
    const px = -fy, py = fx
    const pt = (along: number, across: number, dz: number) =>
      project(effect.x + fx * along + px * across, effect.y + fy * along + py * across, effect.z + dz)

    const dim = Math.max(0.76, palette.light.box)
    const lightCatch = 0.88 + 0.16 * Math.abs(Math.cos(state.angle - Math.PI / 4))
    const brass = mix(palette.colors.mailboxFlag, palette.colors.sign, 0.25)
    const brassFill = shade(brass, dim * lightCatch)
    const shaftColor = shade(mix(palette.colors.lampPost, '#a9b3ab', evening ? 0.42 : 0.08), dim)

    // Minimalist swallowtail fin at the back end of the vane.
    polygon(context, [
      pt(-0.36, 0, -0.02),
      pt(-0.15, 0, 0.01),
      pt(-0.15, 0, 0.08),
      pt(-0.36, 0, 0.14),
      pt(-0.3, 0, 0.055),
    ], brassFill)

    // Shaft connecting tail and arrowhead.
    const tail = pt(-0.33, 0, 0.03), nose = pt(0.32, 0, 0.03)
    context.strokeStyle = shaftColor
    context.lineWidth = Math.max(1.3, unit * 0.075)
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(tail.x, tail.y)
    context.lineTo(nose.x, nose.y)
    context.stroke()

    // Arrowhead (horizontal + vertical dart so it stays legible at every spin angle).
    polygon(context, [pt(0.42, 0, 0.03), pt(0.2, 0.09, 0.03), pt(0.24, 0, 0.03), pt(0.2, -0.09, 0.03)], brassFill)
    polygon(context, [pt(0.42, 0, 0.03), pt(0.21, 0, 0.09), pt(0.21, 0, -0.03)], shade(brass, dim * lightCatch * 0.94))

    // Small brass cap seating the arrow on the spindle.
    drawVoxel(surface, effect.x - 0.032, effect.y - 0.032, effect.z - 0.005, 0.064, 0.064, 0.064, brass, dim)
  } finally {
    context.restore()
  }
}

function drawSceneryEffect(surface: Surface, effect: SceneryEffect, palette: Palette, seconds: number) {
  if (effect.kind === 'smoke') drawSmoke(surface, effect, palette, seconds)
  else if (effect.kind === 'bees') drawBees(surface, effect, palette, seconds)
  else if (effect.kind === 'pond') drawPond(surface, effect, palette, seconds)
  else if (effect.kind === 'portal') drawPortal(surface, effect, palette, seconds)
  else if (effect.kind === 'pingpong') drawPingPong(surface, effect, palette, seconds)
  else if (effect.kind === 'weathervane') drawWeathervane(surface, effect, palette, seconds)
  else drawOakLeaf(surface, effect, palette, seconds)
  surface.context.globalAlpha = 1
}
