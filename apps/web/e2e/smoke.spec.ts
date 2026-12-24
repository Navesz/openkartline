import { expect, test } from '@playwright/test'
import { OPENING } from './tracks'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
})

test('opens on a real circuit, already solved, with nothing in the way of the line', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Know where to brake.' })).toBeVisible()
  await expect(page.getByRole('img', { name: `${OPENING.name} layout` })).toBeVisible()
  await expect(page.getByText('Runs in your browser')).toBeVisible()
  await expect(page.locator('.control-point')).toHaveCount(0)

  // The four things a driver came for are all in the first screen.
  for (const part of ['.lap-figure', '.racing-line', '.braking-table', '.lap-chart']) {
    const box = await page.locator(part).boundingBox()
    expect(box, part).not.toBeNull()
    expect(box!.y + box!.height, part).toBeLessThanOrEqual(900)
  }
  await expect(page.locator('.lap-figure')).toHaveText(/^\d:\d\d\.\d\dsmooth baseline$/)

  await page.keyboard.press('v')
  await expect(page.locator('.control-point')).toHaveCount(OPENING.points)
})

test("every circuit shows its own solved lap within a second, and never the last one's line", async ({
  page,
}) => {
  await page.goto('./')
  await expect(page.locator('.lap-figure strong')).toBeVisible()

  // Every frame the browser paints from here on: the road, the line drawn on
  // it, and the lap time beside them.
  await page.evaluate(() => {
    const seen: { road: string; line: string; lap: string; at: number }[] = []
    Object.assign(window, { seen })
    const look = () => {
      const road = document.querySelector('.road')?.getAttribute('d') ?? ''
      const line = document.querySelector('.line-casing')?.getAttribute('d') ?? ''
      const lap = document.querySelector('.lap-figure strong')?.textContent ?? ''
      const last = seen.at(-1)
      if (!last || last.road !== road || last.line !== line || last.lap !== lap)
        seen.push({ road, line, lap, at: performance.now() })
      requestAnimationFrame(look)
    }
    look()
    document
      .querySelector('#preset')!
      .addEventListener('change', () => Object.assign(window, { changedAt: performance.now() }), {
        capture: true,
      })
  })
  type Watched = Window & {
    seen: { road: string; line: string; lap: string; at: number }[]
    changedAt: number
  }

  const picker = page.getByRole('combobox', { name: 'Circuit' })
  const keys = ['adria', 'casteloBranco', 'baltar', 'technical', 'oval', 'hairpin', 'voltaRedonda', 'sarno']
  for (const key of [...keys, OPENING.key]) {
    const before = await page.evaluate(() => (window as unknown as Watched).seen.length)
    await picker.selectOption(key)
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Watched).seen.length))
      .toBeGreaterThan(before)
    const took = await page.evaluate(() => {
      const { seen, changedAt } = window as unknown as Watched
      return seen.at(-1)!.at - changedAt
    })
    expect(took, key).toBeLessThan(1000)
  }

  const frames = await page.evaluate(() => (window as unknown as Watched).seen)
  // One frame per circuit: road, line and time all change together. A line
  // left over from the circuit before would be a frame of its own.
  expect(frames).toHaveLength(10)
  expect(new Set(frames.map((frame) => frame.lap)).size).toBe(9)
  expect(frames[9]).toMatchObject({ road: frames[0].road, line: frames[0].line, lap: frames[0].lap })
})

test('draws each corner number on its own marker', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.corner-marker').first()).toBeVisible()

  // Measured by the engine rather than read from the transform attribute: the
  // label sits under two y flips, and only the rendered box shows where they
  // leave it.
  const markers = await page.locator('.corner-marker').evaluateAll((groups) =>
    groups.map((group) => {
      const circle = group.querySelector('circle')!.getBoundingClientRect()
      const label = group.querySelector('text')!.getBoundingClientRect()
      const x = label.left + label.width / 2
      const y = label.top + label.height / 2
      return {
        label: group.querySelector('text')!.textContent,
        height: label.height,
        onMarker: x >= circle.left && x <= circle.right && y >= circle.top && y <= circle.bottom,
      }
    }),
  )
  const rows = await page.locator('.braking-table tbody tr').count()
  expect(markers.map((marker) => marker.label)).toEqual(
    Array.from({ length: rows }, (_, row) => `${row + 1}`),
  )
  expect(markers.filter((marker) => !marker.onMarker)).toEqual([])
  // Sized on screen, not in metres: they used to be 1.15 m tall, about 5 px.
  expect(Math.min(...markers.map((marker) => marker.height))).toBeGreaterThan(11)
})

test('keeps the corner numbers and the name of the track clear of the tools on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  // Portuguese has the longer words, and pushed the name under the buttons.
  await page.getByRole('button', { name: 'PT' }).click()
  const picker = page.getByRole('combobox', { name: 'Circuito' })
  const keys = await picker
    .locator('option')
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value))
  expect(keys.length).toBeGreaterThanOrEqual(30)
  for (const key of keys) {
    await picker.selectOption(key)
    await expect(picker).toHaveValue(key)
    await expect(page.locator('.run-bar.running')).toHaveCount(0)
    const covered = await page.evaluate(() => {
      const boxesOf = (selector: string) =>
        [...document.querySelectorAll(selector)].map((element) => ({
          name: element.textContent,
          box: element.getBoundingClientRect(),
        }))
      const stage = document.querySelector('.track-stage')!.getBoundingClientRect()
      const tools = boxesOf('.canvas-toolbar, .canvas-legend, .watch-lap')
      const names = boxesOf('.track-heading h2, .track-heading p span')
      const numbers = boxesOf('.corner-marker circle')
      const touch = (a: DOMRect, b: DOMRect) =>
        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      const over = [
        ...[...names, ...numbers].flatMap(({ name, box }) =>
          tools.filter((tool) => touch(box, tool.box)).map((tool) => `${name || 'number'} x ${tool.name}`),
        ),
        ...numbers.flatMap(({ box }) =>
          names.filter((other) => touch(box, other.box)).map((other) => `number x ${other.name}`),
        ),
        ...numbers
          .filter(({ box }) => box.left < stage.left || box.right > stage.right)
          .map(() => 'number off the map'),
      ]
      return { over, numbers: numbers.length }
    })
    expect(covered.numbers, key).toBeGreaterThan(2)
    expect(covered.over, key).toEqual([])
  }
})

test('no part of the page lies over another, at any width', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.braking-table')).toBeVisible()
  for (const width of [1920, 1440, 1181, 1180, 1024, 821, 820, 600, 320]) {
    await page.setViewportSize({ width, height: 800 })
    // Turning into a phone goes through React, a frame after the stylesheet.
    await expect(page.locator('.project-actions')).toHaveCount(width > 820 ? 1 : 0)
    const found = await page.evaluate(() => {
      const parts = ['.circuit', '.control-panel', '.track-stage', '.chart-card', '.results-panel'].map(
        (selector) => ({ selector, box: document.querySelector(selector)!.getBoundingClientRect() }),
      )
      const over = parts.flatMap((a, index) =>
        parts
          .slice(index + 1)
          .filter(
            ({ box }) =>
              // Neighbours share an edge, and an edge may fall between two pixels.
              a.box.left < box.right - 1 &&
              box.left < a.box.right - 1 &&
              a.box.top < box.bottom - 1 &&
              box.top < a.box.bottom - 1,
          )
          .map((b) => `${a.selector} x ${b.selector}`),
      )
      const topOf = (selector: string) => parts.find((part) => part.selector === selector)!.box.top
      return {
        over,
        empty: parts.filter(({ box }) => box.width < 100 || box.height < 40).map(({ selector }) => selector),
        circuitFirst: topOf('.circuit') < topOf('.control-panel'),
        sticksOut: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    })
    expect(found, `at ${width} px`).toEqual({ over: [], empty: [], circuitFirst: true, sticksOut: 0 })
  }
})

test('a click on a row lights the same corner on the map and in the chart', async ({ page }) => {
  await page.goto('./')
  await page.locator('.braking-table tbody tr').nth(2).click()
  await expect(page.locator('.corner-marker.active text')).toHaveText('3')
  await expect(page.locator('.chart-corner.active text')).toHaveText('3')

  await page.locator('.corner-marker').nth(4).click()
  await expect(page.locator('.braking-table tr.active th')).toHaveText('5')
})

test('prints the map and the whole table on one A4 page', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium can print to a file')
  await page.goto('./')
  await page.getByRole('combobox', { name: 'Circuit' }).selectOption('campillos')
  await page.getByRole('combobox', { name: 'Class' }).selectOption('junior')
  // The longest table there is, over every circuit in the list and every class.
  await expect.poll(() => page.locator('.braking-table tbody tr').count()).toBe(18)

  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.braking-table')).toBeVisible()
  await expect(page.locator('.track-svg')).toBeVisible()
  await expect(page.locator('.print-note')).toContainText('OpenStreetMap contributors')
  for (const screenOnly of ['.app-header', '.control-panel', '.canvas-toolbar', '.chart-card', '.take-away'])
    await expect(page.locator(screenOnly)).toBeHidden()

  const pages = async () => {
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1')
    expect(pdf).toMatch(/MediaBox\s*\[0 0 59[45][.\d]* 84[12][.\d]*\]/)
    return pdf.match(/\/Type\s*\/Page[^s]/g)!.length
  }
  expect(await pages()).toBe(1)

  // The same sheet from a phone, whose layout is for the screen alone.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('heading', { name: 'Kartcenter Campillos' })).toBeVisible()
  await expect(page.locator('.kart-line')).toBeVisible()
  expect(await pages()).toBe(1)
})
