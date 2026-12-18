import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'
import cubingSnapshot from '../src/data/generated/cubing.json' with { type: 'json' }
import mcsrSnapshot from '../src/data/generated/mcsr.json' with { type: 'json' }
import tetrioSnapshot from '../src/data/generated/tetrio.json' with { type: 'json' }
import { contactLinks } from '../src/data/contact'
import { experienceEntries } from '../src/data/experienceEntries'

const test = base.extend({
  page: async ({ page }, run) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await run(page)
    expect(errors, 'unexpected uncaught page errors').toEqual([])
  },
})

test.beforeEach(async ({ page }) => {
  // Theme interactions start from an explicit preference, independent of the clock.
  await page.addInitScript(() => localStorage.setItem('theme', 'daylight'))
})

async function collapseDistance(page: Page) {
  return page.locator('#garden').evaluate((garden) =>
    garden.clientHeight - parseFloat(getComputedStyle(garden).getPropertyValue('--nav-height')),
  )
}

async function scrollTo(page: Page, top: number) {
  // Programmatic scrolls during a card/panel view transition can land a few pixels off.
  await page.waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top)
  await expect.poll(() => page.locator('[data-garden-surface]').evaluate((surface) => {
    const navHeight = parseFloat(getComputedStyle(surface).getPropertyValue('--nav-height'))
    const garden = document.getElementById('garden')!
    return Math.abs(surface.getBoundingClientRect().bottom - Math.max(navHeight, garden.clientHeight - window.scrollY))
  })).toBeLessThan(1)
}

test('landing, scroll morph, moving theme toggle, dialogs, and local-only assets', async ({ page }, testInfo) => {
  const errors: string[] = []
  const externalRequests: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).hostname !== '127.0.0.1') externalRequests.push(request.url())
  })
  await page.goto('/')
  const brand = page.getByRole('link', { name: 'William Shen home' })
  const mode = page.locator('#mode')
  const navigation = page.getByRole('navigation', { includeHidden: true })
  await expect(page).toHaveTitle(/William Shen/)
  await expect(navigation).toHaveJSProperty('inert', true)
  expect((await page.locator('#about').boundingBox())!.y).toBeGreaterThanOrEqual(1000)
  const initialBrand = (await brand.boundingBox())!
  const initialMode = (await mode.boundingBox())!
  await expect(brand).toHaveText('william shen.')
  expect((initialBrand.x + initialMode.x + initialMode.width) / 2).toBeCloseTo(720, 0)
  expect(initialMode.x - initialBrand.x - initialBrand.width).toBeCloseTo(18, 0)
  await page.screenshot({ path: testInfo.outputPath('landing.png') })

  await mode.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'evening')
  await expect(mode).toHaveText('evening')
  await expect(mode).toHaveAccessibleName('switch to daytime')
  await expect(brand).toHaveText('uselessleaf.')
  const eveningBrand = (await brand.boundingBox())!
  const eveningMode = (await mode.boundingBox())!
  expect((eveningBrand.x + eveningMode.x + eveningMode.width) / 2).toBeCloseTo(720, 0)
  expect(eveningMode.x - eveningBrand.x - eveningBrand.width).toBeCloseTo(18, 0)
  await page.screenshot({ path: testInfo.outputPath('landing-evening.png') })
  await mode.click()
  await expect(brand).toHaveText('william shen.')
  await expect(mode).toHaveText('daytime')
  await expect(mode).toHaveAccessibleName('switch to evening')
  await scrollTo(page, (await collapseDistance(page)) / 2)
  const midMode = (await mode.boundingBox())!
  expect(midMode.x).toBeGreaterThan(initialMode.x)
  await page.screenshot({ path: testInfo.outputPath('mid-scroll.png') })
  await scrollTo(page, await collapseDistance(page))
  await expect(navigation).toHaveJSProperty('inert', false)
  await expect(navigation.locator(':scope > a, :scope > button')).toHaveText([
    'about', 'work', 'projects', 'for fun', 'contact',
  ])
  const finalBrand = (await brand.boundingBox())!
  const finalMode = (await mode.boundingBox())!
  expect(finalBrand.x).toBeCloseTo(1440 * 0.07, 0)
  expect(finalMode.x + finalMode.width).toBeCloseTo(1440 * 0.93, 0)
  expect(await page.locator('[data-garden-surface]').evaluate((surface) => surface.getBoundingClientRect().bottom)).toBe(76)
  expect((await page.locator('#about').boundingBox())!.y).toBe(76)
  const portrait = (await page.locator('#about figure').boundingBox())!
  const heading = (await page.getByRole('heading', { level: 1 }).boundingBox())!
  expect(portrait.x + portrait.width).toBeLessThan(heading.x)
  await page.screenshot({ path: testInfo.outputPath('hero.png') })

  await mode.click()
  await expect(mode).toHaveAccessibleName('switch to daytime')
  await expect(mode).toHaveText('evening')
  await expect(navigation.getByRole('button', { name: 'Field notes' })).toHaveCount(0)
  const contactButton = navigation.getByRole('button', { name: 'contact', exact: true })
  await contactButton.click()
  await expect(contactButton).toHaveText('contact')
  await expect(contactButton.locator('span')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText('Let’s chat!')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(navigation.getByRole('button', { name: 'contact', exact: true })).toBeFocused()

  await navigation.getByRole('link', { name: 'projects', exact: true }).click()
  const projects = page.locator('#work')
  const project = projects.getByRole('button', { name: /Communal Catalogue/ })
  await project.click()
  await expect(projects.getByRole('region', { name: 'Communal Catalogue' })).toBeVisible()
  await projects.getByRole('button', { name: 'Close details' }).click()
  await expect(projects.getByRole('region')).toHaveCount(0)
  await expect(project).toBeFocused()
  await scrollTo(page, 0)
  await expect(navigation).toHaveJSProperty('inert', true)
  await mode.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight')
  await expect(mode).toHaveAccessibleName('switch to evening')
  expect((await brand.boundingBox())!.x).toBeCloseTo(initialBrand.x, 0)
  expect((await mode.boundingBox())!.x).toBeCloseTo(initialMode.x, 0)
  expect(errors).toEqual([])
  expect(externalRequests).toEqual([])
})

for (const width of [320, 390, 680, 768]) {
  test(`responsive header stays on one row without overlaps at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await scrollTo(page, await collapseDistance(page))
    const brand = (await page.getByRole('link', { name: 'William Shen home' }).boundingBox())!
    const nav = page.getByRole('navigation')
    const firstLink = (await nav.getByRole('link', { name: 'about', exact: true }).boundingBox())!
    await expect(nav.getByRole('link', { name: 'work', exact: true })).toBeVisible({ visible: width > 680 })
    await expect(nav.getByRole('link', { name: 'for fun', exact: true })).toBeVisible({ visible: width > 1000 })
    const lastLink = (await nav.getByRole('button', { name: 'contact', exact: true }).boundingBox())!
    const toggle = (await page.locator('#mode').boundingBox())!
    expect(brand.x + brand.width + 8).toBeLessThan(firstLink.x)
    expect(lastLink.x + lastLink.width + 7).toBeLessThan(toggle.x)
    expect(brand.y + brand.height / 2).toBeCloseTo(firstLink.y + firstLink.height / 2, 0)
    expect(toggle.x + toggle.width).toBeCloseTo(width * (width <= 680 ? 0.94 : 0.93), 0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (width === 390) {
      expect((await page.getByRole('heading', { level: 1 }).boundingBox())!.y).toBeGreaterThan((await page.locator('#about figure').boundingBox())!.y)
      await page.screenshot({ path: testInfo.outputPath('mobile-hero.png') })
      await scrollTo(page, 0)
      await page.screenshot({ path: testInfo.outputPath('mobile-landing.png') })
    }
  })
}

test('grid glow stays local and reduced motion works without a reload', async ({ page }) => {
  await page.goto('/')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('#world')).toHaveCSS('transform', 'none')
  const sample = () => page.locator('#world').evaluate((element) => {
    const canvas = element as HTMLCanvasElement
    const ctx = canvas.getContext('2d')!
    return {
      near: Array.from(ctx.getImageData(20, 20, 140, 140).data).reduce((sum, value) => sum + value, 0),
      far: Array.from(ctx.getImageData(1200, 20, 140, 140).data).reduce((sum, value) => sum + value, 0),
    }
  })
  await page.mouse.move(1100, 500)
  const unlit = await sample()
  await page.mouse.move(90, 90)
  const lit = await sample()
  expect(lit.near).not.toBe(unlit.near)
  expect(lit.far).toBe(unlit.far)
  await expect(page.locator('body')).toHaveAttribute('data-garden-cursor', 'true')
  await scrollTo(page, await collapseDistance(page))
  await page.mouse.move(700, 300)
  await expect(page.locator('body')).not.toHaveAttribute('data-garden-cursor')
  await expect(page.getByRole('navigation')).toHaveJSProperty('inert', false)
})

test('experience shows three roles, expands to all, and shows role details in a side panel', async ({ page }, testInfo) => {
  await page.goto('/')
  await scrollTo(page, await collapseDistance(page))
  await page.getByRole('navigation').getByRole('link', { name: 'work', exact: true }).click()
  const section = page.locator('#experience')
  await expect(section.getByRole('heading', { name: "where i've worked" })).toBeVisible()
  await expect(section.getByText('EXPERIENCE /', { exact: true })).toBeVisible()
  const cards = section.getByRole('button', { name: /·/ })
  await expect(cards).toHaveCount(3)
  await expect(cards).toContainText(['Geotab · Summer + Fall 2026', 'Sun Life · Fall 2025', 'Code Ninjas · Winter 2025'])
  const toggle = section.locator('button[aria-expanded]')
  await expect(toggle).toHaveAccessibleName('Show all 4 roles')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(toggle).toHaveAccessibleName('Show fewer roles')
  await expect(cards).toHaveCount(4)
  await expect(cards.nth(3)).toContainText('Young Engineers · Summer 2024')
  await toggle.click()
  await expect(cards).toHaveCount(3)

  // Selecting a role collapses the cards into one column and opens the panel on the right.
  const sunLife = section.getByRole('button', { name: /Sun Life/ })
  await sunLife.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const panel = section.getByRole('region', { name: 'SQL Server/Infrastructure DBA' })
  await expect(panel).toBeVisible()
  await expect(sunLife).toHaveAttribute('aria-current', 'true')
  await expect(toggle).toHaveCount(0)
  await expect(cards).toHaveCount(4)
  const boxes = await Promise.all([0, 1, 2, 3].map(async (index) => (await cards.nth(index).boundingBox())!))
  for (const box of boxes) expect(box.x).toBeCloseTo(boxes[0].x, 0)
  expect(boxes[1].y).toBeGreaterThan(boxes[0].y)
  expect(boxes[0].x + boxes[0].width).toBeLessThan((await panel.boundingBox())!.x)
  await expect(panel.getByRole('listitem').first()).toContainText('400+ CIS standards')
  await expect(panel.getByRole('list', { name: 'Skills and tools' })).toContainText('Splunk')
  await expect(panel.getByRole('link', { name: /Visit Sun Life/ })).toHaveAttribute('href', 'https://www.sunlife.com/')
  await page.screenshot({ path: testInfo.outputPath('experience-panel.png') })

  // Choosing another role swaps the panel content in place.
  await section.getByRole('button', { name: /Geotab/ }).click()
  const geotab = section.getByRole('region', { name: 'Software Development Intern' })
  await expect(geotab).toContainText('GKE ETL pipeline')
  await expect(geotab.getByRole('list', { name: 'Skills and tools' })).toContainText('Terraform')
  await expect(sunLife).not.toHaveAttribute('aria-current')
  await section.getByRole('button', { name: /Young Engineers/ }).click()
  await expect(section.getByRole('region')).toContainText('Young Engineers')

  // Escape closes the panel, restores the grid, and returns focus to the selected card.
  await page.keyboard.press('Escape')
  await expect(section.getByRole('region')).toHaveCount(0)
  await expect(section.getByRole('button', { name: /Young Engineers/ })).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')

  await sunLife.click()
  await section.getByRole('button', { name: 'Close details' }).click()
  await expect(section.getByRole('region')).toHaveCount(0)
  await expect(sunLife).toBeFocused()

  // Clicking the selected card again also closes the panel.
  await sunLife.click()
  await expect(panel).toBeVisible()
  await sunLife.click()
  await expect(section.getByRole('region')).toHaveCount(0)
  await expect(sunLife).toBeFocused()
})

test('projects show three at a time, expand to all six, and show project details in a side panel', async ({ page }) => {
  await page.goto('/')
  await scrollTo(page, await collapseDistance(page))
  await page.getByRole('navigation').getByRole('link', { name: 'projects', exact: true }).click()
  const section = page.locator('#work')
  const meta = section.getByText('PROJECTS /', { exact: true })
  await expect(meta).toBeVisible()
  // Projects mirror the experience section: title on the right, meta on the left.
  const heading = (await section.getByRole('heading', { name: "what i've grown" }).boundingBox())!
  expect((await meta.boundingBox())!.x).toBeLessThan(heading.x)
  const cards = section.getByRole('listitem').getByRole('button')
  await expect(cards).toHaveCount(3)
  await expect(cards).toContainText(['Garden Portfolio', 'Communal Catalogue', 'Snowballistic'])
  const toggle = section.locator('button[aria-expanded]')
  await expect(toggle).toHaveAccessibleName('Show all 6 projects')
  await toggle.click()
  await expect(toggle).toHaveAccessibleName('Show fewer projects')
  await expect(cards).toContainText(['Garden Portfolio', 'Communal Catalogue', 'Snowballistic', 'Competitive Programming', 'Gendentify', 'YouTube Channel'])

  await toggle.click()
  await expect(cards).toHaveCount(3)

  // Selecting a project lists every project in one column on the right, with the details panel on the left.
  const snowballistic = section.getByRole('button', { name: /Snowballistic/ })
  await snowballistic.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const panel = section.getByRole('region', { name: 'Snowballistic' })
  await expect(panel).toBeVisible()
  await expect(snowballistic).toHaveAttribute('aria-current', 'true')
  await expect(toggle).toHaveCount(0)
  await expect(cards).toHaveCount(6)
  const boxes = await Promise.all([0, 1, 2, 3, 4, 5].map(async (index) => (await cards.nth(index).boundingBox())!))
  for (const box of boxes) expect(box.x).toBeCloseTo(boxes[0].x, 0)
  const panelBox = (await panel.boundingBox())!
  expect(panelBox.x + panelBox.width).toBeLessThan(boxes[0].x)

  // Switching projects swaps the panel; a hidden-by-default project can be chosen from the list.
  const youtube = section.getByRole('button', { name: /YouTube Channel/ })
  await youtube.click()
  const youtubePanel = section.getByRole('region', { name: 'YouTube Channel' })
  await expect(youtubePanel).toContainText('PROJECT · 2020 – PRESENT')
  await expect(youtubePanel.getByRole('link', { name: /Visit YouTube channel/ })).toHaveAttribute('href', 'https://www.youtube.com/@uselessleaf')
  await expect(snowballistic).not.toHaveAttribute('aria-current')

  // Clicking the selected project again closes the panel; its card stays visible and focused.
  await youtube.click()
  await expect(section.getByRole('region')).toHaveCount(0)
  await expect(youtube).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')

  await snowballistic.click()
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(section.getByRole('region')).toHaveCount(0)
  await expect(snowballistic).toBeFocused()
})

test('hobbies show live and sample stats and open hobby details in a side panel', async ({ page }) => {
  await page.goto('/')
  await scrollTo(page, await collapseDistance(page))
  await page.getByRole('navigation').getByRole('link', { name: 'for fun', exact: true }).click()
  const section = page.locator('#hobbies')
  await expect(section.getByRole('heading', { name: "when i've time" })).toBeVisible()
  await expect(section.getByText('HOBBIES /', { exact: true })).toBeVisible()
  const tiles = section.getByRole('listitem').getByRole('button')
  await expect(tiles).toHaveCount(4)
  await expect(tiles).toContainText(['TETR.IO', 'MCSR Ranked', 'Table Tennis', 'Speedcubing'])
  await expect(tiles.first()).toContainText(tetrioSnapshot.stats[0].value)
  await expect(section.getByRole('img')).toHaveCount(0)

  // Selecting a hobby collapses the tiles to header-only rows in a column beside the panel.
  const tetris = tiles.first()
  await tetris.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const panel = section.getByRole('region', { name: 'TETR.IO' })
  await expect(panel).toBeVisible()
  await expect(tetris).toHaveAttribute('aria-current', 'true')
  await expect(tetris).toHaveAccessibleName('Competitive Tetris TETR.IO')
  await expect(tetris.getByText('View stats')).toBeHidden()
  const boxes = await Promise.all([0, 1, 2, 3].map(async (index) => (await tiles.nth(index).boundingBox())!))
  for (const box of boxes) expect(box.x).toBeCloseTo(boxes[0].x, 0)
  expect(boxes[0].x + boxes[0].width).toBeLessThan((await panel.boundingBox())!.x)
  await expect(panel).toContainText('Started playing tetris')
  await expect(panel.locator('dt')).toHaveCount(6)
  const firstPoint = tetrioSnapshot.history.points[0]
  const tetrioChartToggle = panel.getByRole('button', { name: 'tetra league tr history', exact: true })
  await expect(tetrioChartToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(panel.getByRole('img', { name: new RegExp(`tetra league tr history: ${firstPoint.value.toLocaleString('en-US')} on ${firstPoint.label}`) })).toHaveCount(0)
  await tetrioChartToggle.click()
  await expect(tetrioChartToggle).toHaveAttribute('aria-expanded', 'true')
  await expect(panel.getByRole('img', { name: new RegExp(`tetra league tr history: ${firstPoint.value.toLocaleString('en-US')} on ${firstPoint.label}`) })).toBeVisible()
  for (const stat of tetrioSnapshot.stats) await expect(panel).toContainText(stat.value)
  await expect(panel.getByRole('link', { name: /View TETR.IO profile/ })).toHaveAttribute('href', 'https://ch.tetr.io/u/uselessleaf')
  await expect(panel).toContainText('Last updated ')
  await expect(panel).not.toContainText('refreshed weekly')
  await expect(panel).not.toContainText('not live')

  // MCSR Ranked is live too, while table tennis keeps its sample numbers.
  await tiles.nth(1).click()
  const mcsr = section.getByRole('region', { name: 'MCSR Ranked' })
  await expect(mcsr.locator('dt')).toHaveCount(mcsrSnapshot.stats.length)
  for (const stat of mcsrSnapshot.stats) await expect(mcsr).toContainText(stat.value)
  const mcsrChartToggle = mcsr.getByRole('button', { name: 'ranked elo history', exact: true })
  await expect(mcsrChartToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(mcsr.getByRole('img', { name: /ranked elo history/ })).toHaveCount(0)
  await mcsrChartToggle.click()
  await expect(mcsr.getByRole('img', { name: /ranked elo history/ })).toBeVisible()
  await expect(mcsr).toContainText('Last updated ')
  await expect(mcsr).not.toContainText('refreshed weekly')
  await tiles.nth(2).click()
  const tableTennis = section.getByRole('region', { name: 'Table Tennis' })
  await expect(tableTennis).toContainText('Last updated Oct 2, 2026')
  await expect(tableTennis).not.toContainText('not live')

  // Switching hobbies swaps the panel in place.
  const cubingTile = tiles.nth(3)
  await cubingTile.click()
  const cubing = section.getByRole('region', { name: 'Speedcubing' })
  const single = cubingSnapshot.sources.official.events['333'].single
  await expect(cubing).toContainText(`${(single.timeMs / 1000).toFixed(2)}s`)
  await expect(cubing.getByRole('button', { name: 'Official', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const cubingChartToggle = cubing.getByRole('button', { name: 'PB progression', exact: true })
  await expect(cubingChartToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(cubing.getByRole('img', { name: /personal-best progression/ })).toHaveCount(0)
  await cubingChartToggle.click()
  await expect(cubing.getByRole('img', { name: /personal-best progression/ })).toHaveCount(1)

  // Clicking the selected hobby again closes the panel and restores the full tiles.
  await cubingTile.click()
  await expect(section.getByRole('region')).toHaveCount(0)
  await expect(cubingTile).toBeFocused()
  await expect(cubingTile.getByText('View stats')).toBeVisible()

  await tetris.click()
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(section.getByRole('region')).toHaveCount(0)
  await expect(tetris).toBeFocused()
})

test('hobby history charts show values on hover and zoom, pan, and reset', async ({ page }) => {
  await page.goto('/')
  await scrollTo(page, await collapseDistance(page))
  await page.getByRole('navigation').getByRole('link', { name: 'for fun', exact: true }).click()
  const section = page.locator('#hobbies')
  const tiles = section.getByRole('listitem').getByRole('button')

  for (const [index, name, label] of [[0, 'TETR.IO', 'tetra league tr history'], [1, 'MCSR Ranked', 'ranked elo history'], [2, 'Table Tennis', 'rating history']] as const) {
    await tiles.nth(index).click()
    const panel = section.getByRole('region', { name })
    await expect(panel).toBeVisible()
    await page.waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
    const chartToggle = panel.getByRole('button', { name: label, exact: true })
    await expect(chartToggle).toHaveAttribute('aria-expanded', 'false')
    await expect(panel.getByRole('figure', { name: label })).toHaveCount(0)
    await chartToggle.click()
    await expect(chartToggle).toHaveAttribute('aria-expanded', 'true')
    const chart = panel.getByRole('figure', { name: label })
    const inspector = chart.getByRole('button', { name: `Inspect ${label}` })
    await inspector.scrollIntoViewIfNeeded()
    const box = (await inspector.boundingBox())!
    const view = async () => ({
      start: Number(await chart.locator('[data-view-start]').getAttribute('data-view-start')),
      end: Number(await chart.locator('[data-view-start]').getAttribute('data-view-end')),
    })
    const full = await view()

    // Hovering the left and right edges reads out the first and last values.
    await page.mouse.move(box.x + 2, box.y + 60)
    const tooltip = chart.locator('[aria-hidden="true"]').filter({ has: page.locator('b') })
    await expect(tooltip).toBeVisible()
    const firstReading = await tooltip.innerText()
    await page.mouse.move(box.x + box.width - 2, box.y + 60)
    await expect.poll(() => tooltip.innerText()).not.toBe(firstReading)
    await page.mouse.move(box.x - 20, box.y - 20)
    await expect(tooltip).toHaveCount(0)

    // Dragging across the plot zooms into that range; the buttons start disabled.
    const reset = chart.getByRole('button', { name: 'Reset zoom', exact: true })
    await expect(reset).toBeDisabled()
    await page.mouse.move(box.x + box.width * 0.4, box.y + 60)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.8, box.y + 60, { steps: 8 })
    await page.mouse.up()
    await expect(reset).toBeEnabled()
    const zoomed = await view()
    expect(zoomed.end - zoomed.start).toBeLessThan((full.end - full.start) * 0.6)
    await expect(chart.getByText(/ – /)).toBeVisible()

    // Shift-drag pans, and Ctrl+scroll zooms further around the cursor.
    await page.keyboard.down('Shift')
    await page.mouse.move(box.x + box.width * 0.6, box.y + 60)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.3, box.y + 60, { steps: 8 })
    await page.mouse.up()
    await page.keyboard.up('Shift')
    const panned = await view()
    expect(panned.start).toBeGreaterThan(zoomed.start)
    expect(panned.end - panned.start).toBeCloseTo(zoomed.end - zoomed.start, 5)
    await inspector.dispatchEvent('wheel', { ctrlKey: true, deltaY: -300, clientX: box.x + box.width / 2, clientY: box.y + 60 })
    const wheeled = await view()
    expect(wheeled.end - wheeled.start).toBeLessThan(panned.end - panned.start)

    // Keyboard: arrows inspect points, 0 resets, and Escape clears the reading.
    await inspector.focus()
    await inspector.press('Home')
    await expect(tooltip).toBeVisible()
    await inspector.press('Escape')
    await expect(tooltip).toHaveCount(0)
    await inspector.press('0')
    expect(await view()).toEqual(full)
    await expect(reset).toBeDisabled()
    await tiles.nth(index).click()
  }
})

test('hero photo is a captioned slideshow with controls, autoplay, and reduced-motion support', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await scrollTo(page, await collapseDistance(page))
  const slideshow = page.locator('#about').getByRole('figure', { name: 'Photos of William' })
  const caption = slideshow.locator('figcaption')
  const lobster = slideshow.locator('img[alt*="lobster"]')
  const burlington = slideshow.locator('img[alt*="Burlington"]')
  const fergus = slideshow.locator('img[alt*="Grand River"]')
  const couple = slideshow.locator('img[alt*="girlfriend"]')
  await expect(caption).toHaveText('01 / lobster on the east coast')
  await expect(lobster).toHaveCSS('opacity', '1')
  await expect(burlington).toHaveCSS('opacity', '0')

  // Manual controls step through every slide and wrap around in both directions.
  await slideshow.getByRole('button', { name: 'Next photo' }).click({ force: true })
  await expect(caption).toHaveText('02 / went salmon watching')
  await expect(burlington).toHaveCSS('opacity', '1')
  await expect(burlington).toHaveJSProperty('complete', true)
  expect(await burlington.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await slideshow.getByRole('button', { name: 'Next photo' }).click({ force: true })
  await expect(caption).toHaveText('03 / the grand river in fergus')
  await expect(fergus).toHaveCSS('opacity', '1')
  await expect(fergus).toHaveJSProperty('complete', true)
  expect(await fergus.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await slideshow.getByRole('button', { name: 'Next photo' }).click({ force: true })
  await expect(caption).toHaveText('04 / me and my lovely girlfriend')
  await expect(couple).toHaveCSS('opacity', '1')
  await expect(couple).toHaveJSProperty('complete', true)
  expect(await couple.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await slideshow.getByRole('button', { name: 'Next photo' }).click({ force: true })
  await expect(caption).toHaveText('01 / lobster on the east coast')
  await slideshow.getByRole('button', { name: 'Previous photo' }).click({ force: true })
  await expect(caption).toHaveText('04 / me and my lovely girlfriend')
  await slideshow.getByRole('button', { name: 'Photo 1: lobster on the east coast' }).click()
  await expect(caption).toHaveText('01 / lobster on the east coast')
  await expect(slideshow.getByRole('button', { name: /^Photo 1/ })).toHaveAttribute('aria-current', 'true')

  // It advances on its own, but not while the pointer is over it.
  await page.mouse.move(0, 0)
  await page.clock.runFor(6100)
  await expect(caption).toHaveText('02 / went salmon watching')
  await slideshow.hover()
  await page.clock.runFor(20000)
  await expect(caption).toHaveText('02 / went salmon watching')
  await page.mouse.move(0, 0)
  await page.clock.runFor(6100)
  await expect(caption).toHaveText('03 / the grand river in fergus')
})

test('hero slideshow does not autoplay when reduced motion is preferred', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install()
  await page.goto('/')
  const caption = page.locator('#about').getByRole('figure', { name: 'Photos of William' }).locator('figcaption')
  await page.clock.runFor(30000)
  await expect(caption).toHaveText('01 / lobster on the east coast')
})

test('contact dialog lists email, LinkedIn, and GitHub', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await scrollTo(page, await collapseDistance(page))
  for (const trigger of [
    page.getByRole('navigation').getByRole('button', { name: 'contact', exact: true }),
    page.locator('#about').getByRole('button', { name: /say hello/ }),
  ]) {
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: 'Let’s chat!' })
    await expect(dialog).toContainText('Feel free to message me about anything.')
    await expect(dialog.getByRole('link', { name: /Email w22shen@uwaterloo.ca/ })).toHaveAttribute('href', 'mailto:w22shen@uwaterloo.ca')
    await expect(dialog.getByRole('link', { name: /Email/ })).not.toHaveAttribute('target')
    const copy = dialog.getByRole('button', { name: /Copy w22shen@uwaterloo.ca/ })
    await copy.click()
    await expect(dialog.getByRole('button', { name: 'Email copied' })).toHaveText(/Copied/)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('w22shen@uwaterloo.ca')
    const linkedIn = dialog.getByRole('link', { name: /LinkedIn/ })
    await expect(linkedIn).toHaveAttribute('href', 'https://www.linkedin.com/in/williamrshen/')
    await expect(linkedIn).toHaveAttribute('target', '_blank')
    await expect(dialog.getByRole('link', { name: /GitHub/ })).toHaveAttribute('href', 'https://github.com/williamrshen')
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
  }
})

test('résumé link opens the PDF in the browser', async ({ page, request }) => {
  await page.goto('/')
  await scrollTo(page, await collapseDistance(page))
  const link = page.locator('#about').getByRole('link', { name: /résumé/ })
  await expect(link).toHaveAttribute('href', '/resume.pdf')
  await expect(link).not.toHaveAttribute('download')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)
  const response = await request.get('/resume.pdf')
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toContain('application/pdf')
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-')
})

test('link previews have a 1200×630 social card', async ({ page, request }) => {
  await page.goto('/')
  const meta = (selector: string) => page.locator(`head meta[${selector}]`).getAttribute('content')
  expect(await meta('property="og:site_name"')).toBe('William Shen')
  // The description is the search-result snippet; Google shows roughly 155 characters.
  const description = (await meta('name="description"'))!
  expect(description.length).toBeLessThanOrEqual(155)
  expect(await meta('property="og:description"')).toBe(description)
  expect(await meta('name="twitter:description"')).toBe(description)
  expect(await meta('property="og:image"')).toBe('https://williamrshen.com/og-image.png')
  expect(await meta('property="og:image:width"')).toBe('1200')
  expect(await meta('property="og:image:height"')).toBe('630')
  expect(await meta('property="og:image:alt"')).toBeTruthy()
  expect(await meta('name="twitter:card"')).toBe('summary_large_image')
  expect(await meta('name="twitter:image"')).toBe(await meta('property="og:image"'))
  const response = await request.get('/og-image.png')
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toContain('image/png')
  const png = await response.body()
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
})

test('crawlers and installers find robots.txt, the sitemap, icons, and the manifest', async ({ page, request }) => {
  const robots = await request.get('/robots.txt')
  expect(robots.ok()).toBe(true)
  const rules = await robots.text()
  expect(rules).toContain('Sitemap: https://williamrshen.com/sitemap.xml')
  expect(rules).toMatch(/^Disallow: \/resume\.pdf$/m)
  const sitemap = await request.get('/sitemap.xml')
  expect(sitemap.ok()).toBe(true)
  expect(await sitemap.text()).toContain('<loc>https://williamrshen.com/</loc>')

  await page.goto('/')
  const hrefs = await page.locator('head link[rel="icon"], head link[rel="apple-touch-icon"], head link[rel="manifest"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')!))
  expect(hrefs).toEqual(['/favicon.ico', '/favicon-48.png', '/icon-192.png', '/portfolio-mark.svg', '/apple-touch-icon.png', '/site.webmanifest'])
  // Google Search needs a square favicon whose size is a multiple of 48px.
  const favicon = await (await request.get('/favicon-48.png')).body()
  expect([favicon.readUInt32BE(16), favicon.readUInt32BE(20)]).toEqual([48, 48])
  const manifest = await (await request.get('/site.webmanifest')).json()
  expect(manifest.start_url).toBe('/')
  expect(manifest.description).toBe(await page.locator('head meta[name="description"]').getAttribute('content'))
  const icons = [...hrefs, ...manifest.icons.map((icon: { src: string }) => icon.src)]
  for (const href of new Set(icons)) {
    const response = await request.get(href)
    expect(response.ok(), href).toBe(true)
    expect(response.headers()['content-type'], href).toMatch(/^image\/|manifest\+json/)
  }
})

test('structured data describes the person and stays in sync with the page data', async ({ page }) => {
  await page.goto('/')
  const blocks = await page.locator('head script[type="application/ld+json"]').allTextContents()
  expect(blocks).toHaveLength(1)
  const data = JSON.parse(blocks[0])
  expect(data['@context']).toBe('https://schema.org')
  const node = (type: string) => data['@graph'].find((entry: { '@type': string }) => entry['@type'] === type)
  // WebSite.name is what Google shows as the site name above the URL.
  const website = node('WebSite')
  expect(website.name).toBe(await page.locator('head meta[property="og:site_name"]').getAttribute('content'))
  expect(website.url).toBe('https://williamrshen.com/')
  const person = node('Person')
  expect(node('ProfilePage').mainEntity['@id']).toBe(person['@id'])
  expect(website.publisher['@id']).toBe(person['@id'])
  expect(person.name).toBe('William Shen')
  expect(person.alternateName).toBe('uselessleaf')
  expect(person.url).toBe(await page.locator('head link[rel="canonical"]').getAttribute('href'))
  expect(person.email).toBe(contactLinks.find((link) => link.kind === 'email')!.href)
  expect(person.sameAs).toEqual(contactLinks.filter((link) => link.kind !== 'email').map((link) => link.href))
  expect(person.affiliation.name).toBe('University of Waterloo')
  expect(person.worksFor).toBeUndefined()
  expect(person.jobTitle).toBeUndefined()
})

test('unknown and retired URLs return the 404 page', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  expect((await page.goto('/'))!.status()).toBe(200)
  for (const path of ['/hobbies', '/coding', '/blog', '/not/a/page']) {
    const response = await page.goto(path)
    expect(response!.status(), path).toBe(404)
    await expect(page).toHaveTitle('Page not found · William Shen')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("Nothing's grown here yet.")
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'daylight')
    await expect(page.getByRole('link', { name: 'William Shen home' })).toHaveText('william shen.')
  }
  await page.addInitScript(() => localStorage.setItem('theme', 'evening'))
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'evening')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#192a29')
  await expect(page.getByRole('link', { name: 'William Shen home' })).toHaveText('uselessleaf.')
  await page.getByRole('link', { name: /Back to the garden/ }).click()
  await expect(page).toHaveURL('/')
  await expect(page.locator('#world')).toBeVisible()
  expect(errors).toEqual([])
})

test('footer shows the motto on the left and the verse on the right', async ({ page }) => {
  await page.goto('/')
  const footer = page.getByRole('contentinfo')
  await footer.scrollIntoViewIfNeeded()
  await expect(footer.getByText('soli deo gloria')).toBeVisible()
  await expect(footer.getByRole('blockquote')).toContainText('“My grace is sufficient for you, for my power is made perfect in weakness.”')
  await expect(footer.getByText('2 Corinthians 12:9')).toBeVisible()
  await expect(footer).not.toContainText('Made with intention')
  const bounds = (await footer.boundingBox())!
  const motto = (await footer.getByText('soli deo gloria').boundingBox())!
  const verse = (await footer.locator('figure').boundingBox())!
  expect(motto.x).toBeCloseTo(bounds.x, 0)
  expect(verse.x + verse.width).toBeCloseTo(bounds.x + bounds.width, 0)
  expect(motto.x + motto.width).toBeLessThan(verse.x)
})

test('introduction shows identity, portrait, and current focus', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('William Shen · uselessleaf')
  const garden = page.locator('#garden')
  const arrow = garden.getByRole('link', { name: 'Scroll to introduction' })
  await expect(arrow).toBeVisible()
  await expect(arrow).toHaveAttribute('href', '#about')
  for (const text of ['AKA USELESSLEAF', "There's more beneath the canopy", 'ROOTED IN CURIOSITY']) {
    await expect(garden.getByText(text)).toHaveCount(0)
  }
  await scrollTo(page, await collapseDistance(page))
  const about = page.locator('#about')
  await expect(about.getByRole('heading', { level: 1 })).toHaveText("hello! i'm william")
  await expect(about.getByText('WELCOME TO MY GARDEN /')).toBeVisible()
  await expect(about.getByText('third-year math student at uwaterloo who likes software dev, games, good food, and jesus')).toBeVisible()
  const portrait = about.getByRole('img', { name: /William Shen smiling/ })
  await expect(portrait).toBeVisible()
  expect(await portrait.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBe(1000)
  await expect(about.locator('figcaption')).toHaveText('01 / lobster on the east coast')
  await expect(about).not.toContainText('HELLO, WORLD')
  await expect(about.getByRole('heading', { name: 'now', exact: true })).toBeVisible()
  await expect(about.getByText('3b term @ uwaterloo')).toBeVisible()
  await expect(about.getByText('Introduction to Symbolic Computation')).toBeVisible()
  await expect(about.getByText('pushing for diamond rank in mcsr ranked')).toBeVisible()
  await expect(about.getByText('getting into content creation')).toBeVisible()
  for (const removed of ['aka uselessleaf', 'Explore my work']) {
    await expect(about.getByText(removed)).toHaveCount(0)
  }
})

test("#section/<id> links open the card's side panel, on load and when followed", async ({ page }) => {
  await page.goto('/#experience/young-engineers')
  const role = page.locator('#experience [role="region"]')
  await expect(role.getByRole('heading', { level: 3 })).toHaveText(experienceEntries.find((item) => item.id === 'young-engineers')!.role)
  await expect(role).toBeInViewport()
  // A link to another section's item opens it there.
  await page.evaluate(() => { location.hash = '#work/snowballistic' })
  const project = page.locator('#work [role="region"]')
  await expect(project.getByRole('heading', { level: 3 })).toHaveText('Snowballistic')
  await expect(project).toBeInViewport()
  await expect(page.locator('#work').getByRole('button', { name: /Snowballistic/ })).toBeFocused()
  // Closing the panel forgets the item; opening a card updates the hash for sharing.
  await project.getByRole('button', { name: 'Close details' }).click()
  await expect(project).toHaveCount(0)
  await expect(page).toHaveURL(/\/$/)
  await page.locator('#work').getByRole('button', { name: /Garden Portfolio/ }).click()
  await expect(page).toHaveURL(/#work\/garden-portfolio$/)
  await page.locator('#work').getByRole('button', { name: 'Close details' }).click()
  await expect(page).toHaveURL(/\/$/)
})

for (const theme of ['daylight', 'evening'] as const) {
  test(`full page, panels, dialog, and 404 pass axe checks in ${theme}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme)
    await page.goto('/')
    await scrollTo(page, await collapseDistance(page))
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    await page.locator('#experience').getByRole('button', { name: /Geotab/ }).click()
    await expect(page.locator('#experience [role="region"]')).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    await page.locator('#hobbies').getByRole('button', { name: /TETR\.IO/ }).click()
    const hobbyPanel = page.locator('#hobbies [role="region"]')
    await hobbyPanel.getByRole('button', { name: 'tetra league tr history', exact: true }).click()
    await expect(hobbyPanel.getByRole('figure', { name: 'tetra league tr history' })).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    await page.getByRole('navigation').getByRole('button', { name: 'contact', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.keyboard.press('Escape')

    await page.goto('/not/a/page')
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
}
