import { expect, test, type Page } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'daylight'))
})

type Rect = { left: number; top: number; right: number; bottom: number }

/** Page rectangles of the scenery canvases. */
const canvases = (page: Page) => page.locator('[data-scenery] canvas').evaluateAll((elements) => elements.map((element) => {
  const rect = element.getBoundingClientRect()
  return { left: rect.left, top: rect.top + scrollY, right: rect.right, bottom: rect.bottom + scrollY }
}))

/** Page rectangles of the text and controls the scenery must stay clear of. */
const content = (page: Page) => page.locator('main :is(h1, h2, p, button, figure, li), footer :is(p, figure)').evaluateAll((elements) => elements
  .map((element) => element.getBoundingClientRect())
  .filter((rect) => rect.width && rect.height)
  .map((rect) => ({ left: rect.left, top: rect.top + scrollY, right: rect.right, bottom: rect.bottom + scrollY })))

const overlap = (a: Rect, b: Rect) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5

/** Draws are deferred until a canvas is near the screen, so scroll through the page first. */
async function scrollThrough(page: Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < height; y += 600) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y)
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  }
}

const pixels = (page: Page, index: number) => page.locator('[data-scenery] canvas').nth(index).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())

test('wide pages get scenes that stay clear of the content and out of the way', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  const layer = page.locator('[data-scenery]')
  await expect(layer).toHaveAttribute('aria-hidden', 'true')
  await expect(layer).toHaveCSS('pointer-events', 'none')
  const rects = await canvases(page)
  // A margin beside each block that has a scene (nine of the ten).
  expect(rects.length).toBeGreaterThanOrEqual(9)
  for (const canvas of rects) for (const item of await content(page)) expect(overlap(canvas, item), JSON.stringify({ canvas, item })).toBe(false)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await scrollThrough(page)
  const blank = await page.evaluate(() => document.createElement('canvas').toDataURL())
  for (let index = 0; index < rects.length; index++) expect(await pixels(page, index)).not.toBe(blank)
  expect(errors).toEqual([])
})

test('the garden fades into the page at its bottom edge while it scrolls away', async ({ page }) => {
  await page.goto('/')
  const fade = () => page.locator('#garden').evaluate((element) => parseFloat(getComputedStyle(element.parentElement!).getPropertyValue('--edge-fade')))
  expect(await fade()).toBe(0)
  await page.evaluate(() => window.scrollTo({ top: 200, behavior: 'instant' }))
  await expect.poll(fade).toBeGreaterThan(30)
  await page.evaluate(() => window.scrollTo({ top: 1400, behavior: 'instant' }))
  await expect.poll(fade).toBe(0)
})

test('the scenery follows the theme and the footer season switcher', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('[data-scenery] canvas').first()).toBeAttached()
  await scrollThrough(page)
  const before = await pixels(page, 1)
  await page.getByRole('button', { name: 'switch to evening' }).click()
  await expect.poll(() => pixels(page, 1)).not.toBe(before)

  const beforeSeason = await pixels(page, 1)
  const group = page.getByRole('contentinfo').getByRole('group', { name: 'Garden season' })
  const target = (await group.getByRole('button', { name: 'autumn' }).getAttribute('aria-pressed')) === 'true' ? 'spring' : 'autumn'
  await group.getByRole('button', { name: target }).click()
  await expect(group.getByRole('button', { name: target })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => pixels(page, 1)).not.toBe(beforeSeason)
  await page.reload()
  await expect(page.getByRole('contentinfo').getByRole('button', { name: target })).toHaveAttribute('aria-pressed', 'true')
})

test('the scenery moves with the blocks when one grows', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('[data-scenery] canvas').first()).toBeAttached()
  const footerTop = async () => Math.max(...(await canvases(page)).map((rect) => rect.top))
  const before = await footerTop()
  const section = page.locator('#experience')
  const height = await section.evaluate((element) => element.getBoundingClientRect().height)
  await section.getByRole('button', { name: /Show all/ }).click()
  const grown = await section.evaluate((element) => element.getBoundingClientRect().height) - height
  expect(grown).toBeGreaterThan(20)
  await expect.poll(async () => Math.round(await footerTop() - before)).toBe(Math.round(grown))
})

test('clicking the scenes opens their dialogs and panels', async ({ page }) => {
  await page.goto('/')
  const mailbox = page.locator('[data-scenery-opener="about-left-mailbox"]')
  await expect(mailbox).toHaveAttribute('tabindex', '-1')
  await mailbox.scrollIntoViewIfNeeded()
  await mailbox.hover()
  await mailbox.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Let’s chat!' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await expect(page.locator('[data-scenery-opener="experience-right"]')).toHaveCount(0)
  await expect(page.locator('[data-scenery-opener="work-left"]')).toHaveCount(0)

  for (const [openerId, sectionId, heading] of [
    ['hobbies-left-portal', 'hobbies', 'MCSR Ranked'],
    ['hobbies-left-cube', 'hobbies', 'Speedcubing'],
    ['hobbies-right-tetromino', 'hobbies', 'TETR.IO'],
    ['hobbies-right-table', 'hobbies', 'Table Tennis'],
  ]) {
    const opener = page.locator(`[data-scenery-opener="${openerId}"]`)
    await expect(opener).toHaveAttribute('tabindex', '-1')
    await opener.scrollIntoViewIfNeeded()
    await opener.click()
    await expect(page.locator(`#${sectionId} [role="region"]`).getByRole('heading', { level: 3 })).toHaveText(heading)
  }
})

test('phones get no scenery and skip loading its code', async ({ page }) => {
  const sceneryRequests: string[] = []
  page.on('request', (request) => { if (/Scenery|scenery/.test(request.url())) sceneryRequests.push(request.url()) })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('#about')).toBeVisible()
  expect(await canvases(page)).toHaveLength(0)
  await expect(page.locator('[data-scenery-opener]')).toHaveCount(0)
  expect(sceneryRequests).toEqual([])
})

test('animated scenery freezes under reduced motion and animates when motion is enabled', async ({ page }) => {
  await page.goto('/?season=summer')
  await page.locator('#about').scrollIntoViewIfNeeded()
  await expect(page.locator('[data-scenery] canvas').first()).toBeAttached()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))

  // Reduced motion (from test.use above): cabin chimney canvas stays identical over time.
  const frozenBefore = await pixels(page, 0)
  await page.waitForTimeout(250)
  expect(await pixels(page, 0)).toBe(frozenBefore)

  // Enabling motion starts the live animation loop for visible animated canvases.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(() => pixels(page, 0)).not.toBe(frozenBefore)
  const moving = await pixels(page, 0)
  await expect.poll(() => pixels(page, 0)).not.toBe(moving)
})
