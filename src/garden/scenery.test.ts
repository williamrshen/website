import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scenery } from '../data/scenery.ts'
import { buildScenery, type Scenery, type SceneryFrame } from './scenery.ts'

/** A page like the site's at `width`, with the content column at most 1120 wide. */
function frame(width: number, heights = { about: 900, experience: 450, work: 450, hobbies: 500, footer: 170 }): SceneryFrame {
  const column = Math.min(1120, width * 0.86), left = (width - column) / 2
  let top = 0
  const blocks = Object.entries(heights).map(([id, height]) => { const block = { id, top, height }; top += height; return block })
  return { width, content: { left, right: left + column }, blocks }
}

/** Screen bounds of every piece of geometry. */
function bounds(built: Scenery) {
  return built.geometry.map((item) => {
    const corners = item.kind === 'pine'
      ? [[item.x - item.radius, item.y - item.radius, item.z], [item.x + item.radius, item.y + item.radius, item.z], [item.x, item.y, item.z + item.height]]
      : [[item.x, item.y + item.depth, item.z], [item.x + item.width, item.y, item.z], [item.x, item.y, item.z + item.height]]
    const points = corners.map(([x, y, z]) => built.project(x, y, z))
    return { owner: item.owner, left: Math.min(...points.map((p) => p.x)), right: Math.max(...points.map((p) => p.x)), top: Math.min(...points.map((p) => p.y)), bottom: Math.max(...points.map((p) => p.y)) }
  })
}

test('the site scenery builds deterministically, sorted back to front', () => {
  const a = buildScenery(scenery, frame(1440)), b = buildScenery(scenery, frame(1440))
  assert.deepEqual(a.geometry, b.geometry)
  assert.deepEqual(a.tiles, b.tiles)
  for (let i = 1; i < a.geometry.length; i++) assert.ok(a.geometry[i - 1].order <= a.geometry[i].order)
})

test('wide pages get a canvas for the margins that have a scene, which covers all of its ground', () => {
  const page = frame(1440), built = buildScenery(scenery, page), bottom = page.blocks.at(-1)!.top + page.blocks.at(-1)!.height
  const scenes = Object.values(scenery.blocks).flatMap((block) => [block.left, block.right]).filter(Boolean).length
  assert.ok(built.canvases.length >= scenes && built.canvases.length <= 10)
  assert.ok(built.tiles.length > 0)
  for (const tile of built.tiles) {
    const center = built.project(tile.x + 0.5, tile.y + 0.5)
    // Tiles off the page are never drawn.
    if (center.x < 0 || center.x > page.width || center.y < 0 || center.y > bottom) continue
    assert.ok(built.canvases.some((rect) => center.x >= rect.left && center.x <= rect.left + rect.width && center.y >= rect.top && center.y <= rect.top + rect.height), 'a tile has no canvas')
  }
})

test('nothing reaches into the content column', () => {
  for (const width of [1280, 1366, 1400, 1440, 1600, 1920, 2560]) {
    const page = frame(width), built = buildScenery(scenery, page), { left, right } = page.content
    for (const item of bounds(built)) {
      assert.ok(item.right <= left + 0.5 || item.left >= right - 0.5, `${item.owner} reaches into the content at ${width}px`)
    }
    for (const tile of built.tiles) {
      const center = built.project(tile.x + 0.5, tile.y + 0.5)
      assert.ok(center.x <= left - built.unit + 1e-6 || center.x >= right + built.unit - 1e-6, `a tile crosses the content edge at ${width}px`)
    }
  }
})

test('every scene keeps its grass at least two tiles clear of the content', () => {
  for (const width of [1280, 1366, 1400, 1440, 1920]) {
    const page = frame(width), built = buildScenery(scenery, page)
    for (const island of built.islands) {
      // An island of radius r spans r·√2 tiles to either side on screen.
      const center = built.project(island.x, island.y), half = island.radius * Math.SQRT2 * built.unit
      const gap = center.x < width / 2 ? page.content.left - (center.x + half) : center.x - half - page.content.right
      assert.ok(gap >= built.unit * 1.95, `${island.id} is ${(gap / built.unit).toFixed(2)} tiles from the content at ${width}px`)
    }
  }
})

test('the scenes stay on the page', () => {
  for (const width of [1280, 1366, 1400, 1440, 1920]) {
    const built = buildScenery(scenery, frame(width))
    for (const item of bounds(built)) {
      assert.ok(item.left >= -2 && item.right <= width + 2, `${item.owner} runs off the page at ${width}px`)
    }
  }
})

test('laptop widths get one compact scene on each side', () => {
  for (const width of [1280, 1366]) {
    const built = buildScenery(scenery, frame(width))
    assert.deepEqual(built.islands.map((island) => island.id), ['about-left-0', 'experience-right-0'])
    assert.deepEqual(built.openers.map((opener) => opener.id), ['about-left-mailbox', 'experience-right'])
  }
})

test('narrow pages get no scenery', () => {
  const built = buildScenery(scenery, frame(1024))
  assert.equal(built.tiles.length + built.canvases.length + built.geometry.length + built.openers.length, 0)
})

test('scenes follow their block when the blocks above it grow', () => {
  const before = buildScenery(scenery, frame(1440)), after = buildScenery(scenery, frame(1440, { about: 900, experience: 650, work: 450, hobbies: 500, footer: 170 }))
  const offsets = (built: Scenery, owner: string) => bounds(built).filter((item) => item.owner.startsWith(owner)).map((item) => item.top)
  for (const owner of ['work-left', 'hobbies-right', 'footer-left']) {
    const a = offsets(before, owner), b = offsets(after, owner)
    assert.equal(a.length, b.length)
    a.forEach((top, index) => assert.ok(Math.abs(b[index] - top - 200) < 1e-6, owner))
  }
  // Scenes above the change stay where they were.
  assert.deepEqual(offsets(before, 'about-left'), offsets(after, 'about-left'))
})

test('nothing is cut off at the top of the scenery', () => {
  const page = frame(1440), built = buildScenery(scenery, page)
  for (const tile of built.tiles) {
    const corner = built.project(tile.x, tile.y)
    if (tile.grass || tile.gridFade > 0.02) assert.ok(corner.y >= page.blocks[0].top - 0.5, 'a tile is cut off at the top')
  }
})

test('clickable scenes cover their objects without overlapping each other', () => {
  const built = buildScenery(scenery, frame(1440))
  const mailbox = built.openers.find((opener) => opener.id === 'about-left-mailbox')
  assert.ok(mailbox && mailbox.detail)
  assert.equal(mailbox.detail.kicker, 'SAY HELLO')
  const parts = bounds(built).filter((item) => item.owner === 'about-left-mailbox')
  for (const part of parts) {
    assert.ok(part.left >= mailbox.rect.left && part.right <= mailbox.rect.left + mailbox.rect.width)
    assert.ok(part.top >= mailbox.rect.top && part.bottom <= mailbox.rect.top + mailbox.rect.height)
  }
  assert.deepEqual(built.openers.filter((opener) => opener.href).map((opener) => [opener.id, opener.href]), [
    ['experience-right', '#experience/geotab'],
    ['work-left', '#work/communal-catalogue'],
    ['hobbies-left-portal', '#hobbies/mcsr'],
    ['hobbies-left-cube', '#hobbies/speedcubing'],
    ['hobbies-right-tetromino', '#hobbies/tetris'],
    ['hobbies-right-table', '#hobbies/table-tennis'],
  ])
  for (let i = 0; i < built.openers.length; i++) {
    const a = built.openers[i].rect
    for (let j = i + 1; j < built.openers.length; j++) {
      const b = built.openers[j].rect
      const overlaps = a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height
      assert.equal(overlaps, false, `${built.openers[i].id} overlaps ${built.openers[j].id}`)
    }
  }
})
