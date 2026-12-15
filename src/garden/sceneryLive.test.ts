import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scenery } from '../data/scenery.ts'
import { buildScenery, type SceneryFrame } from './scenery.ts'
import {
  BEE_COUNT, beeAt, oakLeafAt, pingPongAt, pingPongBallAt, POND_RIPPLES, pondFishAt, pondRippleAt,
  PORTAL_SPARKS, portalSparkAt, SMOKE_PUFFS, smokePuffAt, weathervaneAt,
  type BeeEffect, type OakLeafEffect, type PingPongEffect, type PondEffect, type PortalEffect, type SmokeEffect,
  type WeathervaneEffect,
} from './sceneryLive.ts'

function frame(width = 1440): SceneryFrame {
  const column = Math.min(1120, width * 0.86), left = (width - column) / 2
  const heights = { about: 900, experience: 450, work: 450, hobbies: 500, footer: 170 }
  let top = 0
  const blocks = Object.entries(heights).map(([id, height]) => { const block = { id, top, height }; top += height; return block })
  return { width, content: { left, right: left + column }, blocks }
}

const built = buildScenery(scenery, frame())
const findEffect = <K extends (typeof built.effects)[number]['kind']>(kind: K) =>
  built.effects.find((effect) => effect.kind === kind) as Extract<(typeof built.effects)[number], { kind: K }>

test('buildScenery extracts all seven live scenery effects deterministically and replaces the static ping-pong ball and paddles', () => {
  const again = buildScenery(scenery, frame())
  assert.deepEqual(built.effects, again.effects)
  assert.deepEqual(built.effects.map((effect) => effect.kind).sort(), ['bees', 'oakLeaf', 'pingpong', 'pond', 'portal', 'smoke', 'weathervane'])
  const pingpongStaticBalls = built.geometry.filter(
    (item) => item.kind === 'box' && item.owner === 'hobbies-right-table' && item.paint === 'tableLine' && item.z > 0.7,
  )
  const pingpongStaticPaddles = built.geometry.filter(
    (item) => item.kind === 'box' && item.owner === 'hobbies-right-table' && item.paint === 'paddle',
  )
  assert.equal(pingpongStaticBalls.length, 0)
  assert.equal(pingpongStaticPaddles.length, 0)
})

test('chimney smoke puffs rise from the chimney, stay bounded in alpha, and rise higher in winter', () => {
  const smoke: SmokeEffect = findEffect('smoke')
  for (let i = 0; i < SMOKE_PUFFS; i++) {
    let sawVisible = false
    for (let t = 0; t < 12; t += 0.25) {
      const summer = smokePuffAt(smoke, i, t, false)
      const winter = smokePuffAt(smoke, i, t, true)
      assert.ok(summer.z >= smoke.z - 0.05 && summer.z <= smoke.z + 2.4)
      assert.ok(summer.alpha >= 0 && summer.alpha <= 1)
      assert.ok(winter.alpha >= 0 && winter.alpha <= 1)
      if (summer.alpha > 0.1) sawVisible = true
      if (summer.z > smoke.z + 0.5) assert.ok(winter.z >= summer.z)
    }
    assert.ok(sawVisible)
  }
})

test('flower-plot bees visit periodically over the planter flowers, move smoothly, and pause at t = 0', () => {
  const bees: BeeEffect = findEffect('bees')
  assert.ok(bees.targets.length >= 5)
  for (let i = 0; i < BEE_COUNT; i++) {
    assert.equal(beeAt(bees, i, 0), null)
    let activeSamples = 0, quietSamples = 0
    let prev: ReturnType<typeof beeAt> = null
    for (let t = 0; t < 30; t += 0.02) {
      const at = beeAt(bees, i, t)
      if (!at) { quietSamples++; prev = null; continue }
      activeSamples++
      assert.ok(at.alpha >= 0 && at.alpha <= 1)
      assert.ok(at.z >= bees.z && at.z <= bees.z + 2)
      assert.ok(Math.hypot(at.x - bees.x, at.y - bees.y) <= 2.2)
      if (prev) {
        const step = Math.hypot(at.x - prev.x, at.y - prev.y, at.z - prev.z)
        assert.ok(step < 0.08, `discontinuous bee ${i} step ${step} at t=${t.toFixed(2)}`)
      }
      prev = at
    }
    assert.ok(activeSamples > 100 && quietSamples > 100)
  }
})

test('pond ripples and jumping fish stay inside the pond and remain calm at t = 0', () => {
  const pond: PondEffect = findEffect('pond')
  for (let i = 0; i < POND_RIPPLES; i++) {
    assert.equal(pondRippleAt(pond, i, 0), null)
    let active = 0
    for (let t = 0; t < 15; t += 0.2) {
      const ripple = pondRippleAt(pond, i, t)
      if (!ripple) continue
      active++
      assert.ok(Math.hypot(ripple.x - pond.x, ripple.y - pond.y) + ripple.radius <= pond.radius + 0.05)
      assert.ok(ripple.alpha >= 0 && ripple.alpha <= 1)
    }
    assert.ok(active > 5)
  }

  assert.equal(pondFishAt(pond, 0), null)
  let sawFish = false, sawLaunch = false, sawLand = false, maxZ = 0
  for (let t = 0; t < 16; t += 0.05) {
    const jump = pondFishAt(pond, t)
    if (!jump) continue
    if (jump.launchRipple) sawLaunch = true
    if (jump.landRipple) sawLand = true
    if (jump.fish) {
      sawFish = true
      maxZ = Math.max(maxZ, jump.fish.z)
      assert.ok(jump.fish.z >= pond.z - 1e-6)
      assert.ok(Math.hypot(jump.fish.x - pond.x, jump.fish.y - pond.y) <= pond.radius * 0.6)
    }
  }
  assert.ok(sawFish && sawLaunch && sawLand)
  assert.ok(maxZ > pond.z + 0.45)
})

test('portal sparks stay near the portal opening with valid alpha', () => {
  const portal: PortalEffect = findEffect('portal')
  for (let i = 0; i < PORTAL_SPARKS; i++) {
    for (let t = 0; t < 10; t += 0.3) {
      const spark = portalSparkAt(portal, i, t)
      assert.ok(spark.alpha >= 0 && spark.alpha <= 1)
      assert.ok(spark.size > 0)
      assert.ok(spark.x >= portal.x - 1.5 && spark.x <= portal.x + portal.width + 1.5)
      assert.ok(spark.z >= portal.z - 1 && spark.z <= portal.z + portal.height + 1)
    }
  }
})

test('ping-pong ball rests at t = 0, clears the net during rallies, and moves continuously', () => {
  const table: PingPongEffect = findEffect('pingpong')
  const rest = pingPongBallAt(table, 0)
  assert.equal(rest.resting, true)
  assert.equal(rest.z, table.z)

  let prev = rest, crossedNet = 0, bounced = false
  for (let t = 0.02; t < 15; t += 0.02) {
    const at = pingPongBallAt(table, t)
    assert.ok(at.z >= table.z - 1e-6)
    // Continuous motion: no sudden jumps across frame boundaries.
    const step = Math.hypot(at.x - prev.x, at.y - prev.y, at.z - prev.z)
    assert.ok(step < 0.14, `discontinuous ball step ${step} at t=${t.toFixed(2)}`)
    const prevAlong = table.axis === 'x' ? prev.x - table.x : prev.y - table.y
    const along = table.axis === 'x' ? at.x - table.x : at.y - table.y
    if (prevAlong * along < 0) {
      crossedNet++
      // Net top is 0.13 above table surface.
      assert.ok(at.z > table.z + 0.15, `ball clipped net at z=${at.z} (table ${table.z})`)
    }
    if (!at.resting && at.z < table.z + 0.01) bounced = true
    prev = at
  }
  assert.ok(crossedNet >= 4, `expected at least 4 net crossings, got ${crossedNet}`)
  assert.ok(bounced)
})

test('ping-pong paddles rest flat at t = 0, lift upright to meet the ball continuously, and return to rest', () => {
  const table: PingPongEffect = findEffect('pingpong')
  assert.equal(table.paddles.length, 2)
  const initial = pingPongAt(table, 0)
  for (const [index, paddle] of initial.paddles.entries()) {
    assert.equal(paddle.lift, 0)
    assert.equal(paddle.z, table.z)
    assert.equal(paddle.x, table.paddles[index].x)
    assert.equal(paddle.y, table.paddles[index].y)
  }

  let prev = initial.paddles
  const maxLift = [0, 0], minDistToBall = [Infinity, Infinity]
  for (let t = 0.02; t < 15; t += 0.02) {
    const state = pingPongAt(table, t)
    state.paddles.forEach((paddle, i) => {
      assert.ok(paddle.lift >= 0 && paddle.lift <= 1)
      assert.ok(paddle.z >= table.z - 1e-6)
      const step = Math.hypot(paddle.x - prev[i].x, paddle.y - prev[i].y, paddle.z - prev[i].z)
      assert.ok(step < 0.12, `discontinuous paddle ${i} step ${step} at t=${t.toFixed(2)}`)
      maxLift[i] = Math.max(maxLift[i], paddle.lift)
      const dist = Math.hypot(paddle.x - state.ball.x, paddle.y - state.ball.y)
      minDistToBall[i] = Math.min(minDistToBall[i], dist)
    })
    prev = state.paddles
  }
  for (let i = 0; i < 2; i++) {
    assert.equal(maxLift[i], 1, `paddle ${i} never lifted upright`)
    assert.ok(minDistToBall[i] < 0.1, `paddle ${i} never met the ball (closest ${minDistToBall[i]})`)
  }
})

test('oak leaf falls from under the young oak canopy, lands on the grass, and is quiet at t = 0', () => {
  const oak: OakLeafEffect = findEffect('oakLeaf')
  assert.equal(oakLeafAt(oak, 0, 0, false), null)
  assert.equal(oakLeafAt(oak, 0, 0, true), null)
  for (const autumn of [false, true]) {
    let landed = false, sawHigh = false
    for (let t = 0; t < 16; t += 0.15) {
      const at = oakLeafAt(oak, 0, t, autumn)
      if (!at) continue
      assert.ok(at.z >= 0 && at.z <= oak.height)
      assert.ok(at.alpha >= -1e-9 && at.alpha <= 1)
      if (at.z > oak.height * 0.4) sawHigh = true
      if (at.z === 0) landed = true
    }
    assert.ok(sawHigh && landed)
  }
})

test('weathervane stays calm at t = 0 and spins continuously with wind wisps during periodic gusts', () => {
  const vane: WeathervaneEffect = findEffect('weathervane')
  const initial = weathervaneAt(vane, 0)
  assert.equal(initial.gusting, false)
  assert.deepEqual(initial.wisps, [])

  let prev = initial.angle, totalRotation = 0, sawGust = false, sawWisps = false
  for (let t = 0.02; t < 13; t += 0.02) {
    const state = weathervaneAt(vane, t)
    // Shortest angular difference mod 2π stays small (no sudden jumps across cycle boundaries).
    const diff = Math.atan2(Math.sin(state.angle - prev), Math.cos(state.angle - prev))
    assert.ok(Math.abs(diff) < 0.45, `discontinuous vane step ${diff} at t=${t.toFixed(2)}`)
    totalRotation += Math.abs(diff)
    if (state.gusting) sawGust = true
    if (state.wisps.length) {
      sawWisps = true
      for (const wisp of state.wisps) {
        assert.ok(wisp.alpha >= 0 && wisp.alpha <= 1)
        assert.ok(wisp.points.length >= 2)
      }
    }
    prev = state.angle
  }
  assert.ok(sawGust && sawWisps)
  // At least two full revolutions during a gust.
  assert.ok(totalRotation > Math.PI * 4)
})
