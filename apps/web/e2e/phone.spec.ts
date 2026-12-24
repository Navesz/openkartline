import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { TRACK_PNG } from './fixtures'
import { OPENING } from './tracks'

/**
 * The phone layout, held to numbers, and the map under real fingers.
 *
 * Touches go in through the browser's own input pipeline, which only Chromium
 * opens to a test. Events made up in the page would reach the handlers and skip
 * `touch-action`, and whether the browser or the map gets the finger is the
 * whole question here. The arithmetic of a pinch is in `useMapGestures.test.tsx`.
 */
const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 800 },
]

test.use({ hasTouch: true, viewport: PHONES[0] })

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
})

const open = async (page: Page, address = './') => {
  await page.goto(address)
  await expect(page.locator('.lap-figure strong')).toBeVisible()
}

for (const phone of PHONES) {
  test(`the circuit, its map and the lap time are on the first screen at ${phone.width}x${phone.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(phone)
    await open(page)
    for (const language of ['EN', 'PT']) {
      await page.getByRole('button', { name: language, exact: true }).click()
      const at = async (selector: string) => {
        const box = await page.locator(selector).boundingBox()
        expect(box, selector).not.toBeNull()
        return { top: box!.y, bottom: box!.y + box!.height }
      }
      const picker = await at('#preset')
      const map = await at('.track-svg')
      const lap = await at('.lap-figure')
      expect(picker.top).toBeGreaterThanOrEqual(0)
      expect(picker.bottom).toBeLessThanOrEqual(map.top)
      expect(map.bottom).toBeLessThanOrEqual(lap.top)
      // Real phones lose about a fifth of the height to the browser's own bars.
      expect(lap.bottom).toBeLessThanOrEqual(phone.height * 0.8)

      // Then the table, the chart and the forms, which start closed.
      const table = await at('.braking-table')
      const chart = await at('.lap-chart')
      const forms = await at('.control-panel')
      expect(lap.bottom).toBeLessThanOrEqual(table.top)
      expect(table.bottom).toBeLessThanOrEqual(chart.top)
      expect(chart.bottom).toBeLessThanOrEqual(forms.top)
      await expect(page.locator('#power')).toBeHidden()
      await expect(page.locator('#track-width')).toBeHidden()
    }
  })
}

/** Everything on the page that is too small to read or to press, and what sticks out of it. */
const tooSmall = (page: Page) =>
  page.evaluate(() => {
    const shown = (element: Element) => {
      const { width, height } = element.getBoundingClientRect()
      // A label for screen readers is one pixel; a lone comma may be two.
      return width > 1 && height > 1 && element.checkVisibility({ visibilityProperty: true })
    }
    const small: string[] = []
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let texts = 0
    while (words.nextNode()) {
      const parent = words.currentNode.parentElement!
      const text = words.currentNode.textContent!.trim()
      if (!text || !shown(parent) || parent.closest('script, style, select, textarea')) continue
      texts += 1
      // The map's text is sized in metres; its matrix says what that is on screen.
      const matrix = parent instanceof SVGGraphicsElement ? parent.getScreenCTM()! : null
      const scale = matrix ? Math.hypot(matrix.a, matrix.b) : 1
      const size = parseFloat(getComputedStyle(parent).fontSize) * scale
      if (size < 11.95) small.push(`"${text}" at ${size.toFixed(1)} px`)
    }
    let controls = 0
    for (const control of document.querySelectorAll(
      'button, select, summary, textarea, input:not([type="file"]), header a, footer a',
    )) {
      if (!shown(control)) continue
      controls += 1
      const { width, height } = control.getBoundingClientRect()
      if (height < 43.5 || width < 40)
        small.push(
          `${control.tagName} "${control.textContent?.trim() || control.getAttribute('aria-label') || control.id}" is ${width.toFixed(0)}x${height.toFixed(0)}`,
        )
    }
    return {
      small,
      texts,
      controls,
      sticksOut: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })

for (const phone of PHONES) {
  test(`nothing is too small to read or to press, or wider than the page, at ${phone.width}x${phone.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(phone)
    await open(page)
    const check = async (state: string, least: { texts: number; controls: number }) => {
      const found = await tooSmall(page)
      expect(found.small, state).toEqual([])
      expect(found.sticksOut, state).toBe(0)
      // A census that found nothing to count would pass whatever the page did.
      expect(found.texts, state).toBeGreaterThan(least.texts)
      expect(found.controls, state).toBeGreaterThan(least.controls)
    }
    for (const language of ['EN', 'PT']) {
      await page.getByRole('button', { name: language, exact: true }).click()
      await check('as it opens', { texts: 60, controls: 15 })
    }
    await page.getByRole('button', { name: 'EN', exact: true }).click()

    // Everything there is to open, a photo with its own fields included.
    await page.getByLabel('Import track image').setInputFiles({
      name: 'track.png',
      mimeType: 'image/png',
      buffer: TRACK_PNG,
    })
    await expect(page.getByText(/Image added/i)).toBeVisible()
    await page.getByRole('button', { name: /Import or edit a track/ }).click()
    await page.getByRole('button', { name: /Kart and driver/ }).click()
    for (const section of await page.locator('summary').all()) await section.click()
    await page.locator('#calibration-pixels').fill('60')
    await page.getByRole('button', { name: 'Set scale' }).click()
    await expect(page.getByText(/Scale applied/i)).toBeVisible()
    await check('editing, with every form open', { texts: 90, controls: 40 })

    await page.getByRole('button', { name: 'Done' }).click()
    await page.getByRole('button', { name: 'Watch the lap' }).click()
    await expect(page.locator('.playback-bar')).toBeVisible()
    await check('playing the lap back', { texts: 90, controls: 40 })
    await page.getByRole('button', { name: 'Stop', exact: true }).click()

    await page.locator('.corner-marker').first().click()
    await expect(page.locator('.map-readout')).toBeVisible()
    await page.locator('#power').fill('900')
    await expect(page.locator('.run-message')).toHaveText('Power must be between 1 and 100 hp.')
    await check('with a value that is out of range', { texts: 90, controls: 40 })
  })
}

test('the forms are after the results for Tab too, and open from the lap', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const order = await page.evaluate(() =>
    ['#preset', '#workspace', '.lap-time', '.braking-table', '#track-form-heading', '#kart-form-heading'].map(
      (selector) => {
        const element = document.querySelector(selector)!
        const first = document.querySelector('#preset')!
        return first.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING ? 'before' : 'after'
      },
    ),
  )
  expect(order).not.toContain('before')
  const follows = await page.evaluate(() => {
    const table = document.querySelector('.braking-table')!
    return !!(
      table.compareDocumentPosition(document.querySelector('#kart-form')!) & Node.DOCUMENT_POSITION_FOLLOWING
    )
  })
  expect(follows).toBe(true)

  // The kart the lap was driven with is a way to the form that changes it, and
  // the new time is said at the top while that form is on screen.
  await page.locator('.kart-jump').click()
  const heading = page.getByRole('button', { name: /Kart and driver/ })
  await expect(heading).toBeFocused()
  await expect(heading).toHaveAttribute('aria-expanded', 'true')
  await expect(heading).toBeInViewport()
  await page.locator('#power').fill('20')
  const message = page.locator('.run-message')
  await expect(message).toHaveText(/^Lap solved in your browser: \d:\d\d\.\d\d\.$/)
  await expect(message).not.toContainText(OPENING.lap)
  await expect(message).toBeInViewport({ ratio: 1 })
})

test('turning the phone on its side loses nothing, and still fits the map in the window', async ({
  page,
}) => {
  await open(page)
  await page.getByRole('button', { name: /Kart and driver/ }).click()
  await page.locator('#power').fill('20')
  await expect(page.locator('.lap-figure strong')).not.toHaveText(OPENING.lap)
  await page.locator('.corner-marker circle').nth(2).tap()
  // Past the width of the phone layout, onto the one with the forms at the side.
  await page.setViewportSize({ width: 1024, height: 700 })
  await expect(page.locator('.control-panel')).toBeVisible()
  await expect(page.locator('#power')).toHaveValue('20')
  await page.setViewportSize(PHONES[0])
  await expect(page.locator('#power')).toBeVisible()
  await expect(page.locator('.corner-marker.active text')).toHaveText('3')
})

test.describe('under real fingers', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium takes touches from a test')

  type Finger = { x: number; y: number }
  /** Puts fingers down, moves them in steps, and lifts them. */
  const touch = async (page: Page, from: Finger[], to: Finger[], { lift = true } = {}) => {
    const cdp: CDPSession = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: Finger[]) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: fingers.map((finger, id) => ({ ...finger, id })),
      })
    // One after the other, as fingers land.
    for (let down = 1; down <= from.length; down += 1) await send('touchStart', from.slice(0, down))
    for (let step = 1; step <= 12; step += 1) {
      const share = step / 12
      await send(
        'touchMove',
        from.map((start, index) => ({
          x: start.x + (to[index].x - start.x) * share,
          y: start.y + (to[index].y - start.y) * share,
        })),
      )
      await page.waitForTimeout(16)
    }
    if (lift) await send('touchEnd', [])
  }

  const mapOf = async (page: Page) => {
    const box = (await page.locator('.track-svg').boundingBox())!
    return {
      box,
      middle: { x: box.x + box.width / 2, y: box.y + box.height / 2 },
      viewBox: (await page.locator('.track-svg').getAttribute('viewBox'))!,
    }
  }
  const widthOf = (viewBox: string) => Number(viewBox.split(' ')[2])
  const scrolled = (page: Page) => page.evaluate(() => window.scrollY)
  const at = async (page: Page, selector: string, index: number): Promise<Finger> => {
    const box = (await page.locator(selector).nth(index).boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }

  test('a swipe over the map, or over the chart, scrolls the page and moves neither', async ({ page }) => {
    await open(page)
    const { middle, viewBox } = await mapOf(page)
    await touch(page, [{ x: middle.x, y: middle.y + 120 }], [{ x: middle.x + 6, y: middle.y - 120 }])
    await expect.poll(() => scrolled(page)).toBeGreaterThan(150)
    expect((await mapOf(page)).viewBox).toBe(viewBox)
    await expect(page.locator('.selected-kart')).toHaveCount(0)

    await page.locator('.lap-chart').scrollIntoViewIfNeeded()
    const chart = await at(page, '.lap-chart', 0)
    const before = await scrolled(page)
    await touch(page, [chart], [{ x: chart.x, y: chart.y + 160 }])
    await expect.poll(() => scrolled(page)).toBeLessThan(before - 80)
    await expect(page.locator('.chart-cursor')).toHaveCount(0)
  })

  test('a pinch zooms about the place between the fingers, and not the page', async ({ page }) => {
    await open(page)
    const { viewBox } = await mapOf(page)
    const before = await at(page, '.brake-gate', 3)
    // Whichever way the gate lies: it is as long as the road is wide.
    const gateLength = async () => {
      const { width, height } = (await page.locator('.brake-gate').nth(3).boundingBox())!
      return Math.hypot(width, height)
    }
    const length = await gateLength()
    // Off centre and leaning, with both fingers drifting up: a pinch by a hand.
    await touch(
      page,
      [
        { x: before.x - 30, y: before.y - 20 },
        { x: before.x + 30, y: before.y + 20 },
      ],
      [
        { x: before.x - 75, y: before.y - 80 },
        { x: before.x + 75, y: before.y + 20 },
      ],
    )
    const zoomed = (await mapOf(page)).viewBox
    expect(widthOf(zoomed)).toBeLessThan(widthOf(viewBox) / 2)
    const after = await at(page, '.brake-gate', 3)
    // The middle of the fingers went up by 30, and the place under it with it.
    expect(Math.abs(after.x - before.x)).toBeLessThan(3)
    expect(Math.abs(after.y - (before.y - 30))).toBeLessThan(3)
    expect(await gateLength()).toBeGreaterThan(length * 1.8)
    expect(await scrolled(page)).toBe(0)
    expect(await page.evaluate(() => window.visualViewport!.scale)).toBe(1)

    // Now there is somewhere to move the map to, so one finger does.
    await touch(page, [{ x: 200, y: 300 }], [{ x: 140, y: 220 }])
    const moved = (await mapOf(page)).viewBox
    expect(widthOf(moved)).toBeCloseTo(widthOf(zoomed), 6)
    expect(moved).not.toBe(zoomed)
    expect(await scrolled(page)).toBe(0)

    // And pinching all the way out is the whole track again, and a page that scrolls.
    await touch(
      page,
      [
        { x: 60, y: 200 },
        { x: 330, y: 420 },
      ],
      [
        { x: 185, y: 300 },
        { x: 205, y: 320 },
      ],
    )
    expect((await mapOf(page)).viewBox).toBe(viewBox)
    await touch(page, [{ x: 200, y: 400 }], [{ x: 200, y: 200 }])
    await expect.poll(() => scrolled(page)).toBeGreaterThan(100)
  })

  test('a tap on a corner says where to brake, right there on the map', async ({ page }) => {
    await open(page)
    const row = page.locator('.braking-table tbody tr').nth(3)
    const brakeAt = (await row.locator('.brake').textContent())!
    const tap = async (finger: Finger) => touch(page, [finger], [finger])
    // Beside the disc, where a thumb lands, and not on it.
    const disc = await at(page, '.corner-marker circle', 3)
    await tap({ x: disc.x - 16, y: disc.y - 4 })
    const readout = page.locator('.map-readout')
    await expect(readout).toContainText(`Brake at ${brakeAt}`)
    await expect(readout).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.corner-marker.active text')).toHaveText('4')
    // And on it.
    await tap(await at(page, '.corner-marker circle', 0))
    await expect(page.locator('.corner-marker.active text')).toHaveText('1')

    // A place on the line that is no corner has a speed, and the grass has nothing.
    const start = await at(page, '.start-line .start-checks', 0)
    await tap(start)
    await expect(readout).toHaveText(/^\d+ km\/h\d+ m after the start$/)
    const { box } = await mapOf(page)
    await tap({ x: box.x + box.width - 12, y: box.y + box.height - 12 })
    await expect(readout).toHaveCount(0)
  })

  test('two quick taps come closer, and two more show it all', async ({ page }) => {
    await open(page)
    const { box, middle, viewBox } = await mapOf(page)
    // On the grass. A press that begins on a corner's number, its leader or its
    // braking line is left to become a click, so two of those do not zoom.
    const twice = async () => {
      await page.touchscreen.tap(box.x + box.width - 40, middle.y)
      await page.touchscreen.tap(box.x + box.width - 40, middle.y)
    }
    await twice()
    await expect.poll(async () => widthOf((await mapOf(page)).viewBox)).toBeLessThan(widthOf(viewBox) / 2)
    // Longer than the two taps are allowed to be apart, or the four would pair up wrongly.
    await page.waitForTimeout(500)
    await twice()
    await expect.poll(async () => (await mapOf(page)).viewBox).toBe(viewBox)
  })

  test('a row of the table goes to its corner on the map', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page)
    await page.locator('.braking-table').scrollIntoViewIfNeeded()
    await page.getByRole('button', { name: 'Show corner 6 on the map' }).tap()
    await expect(page.locator('.map-readout')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.map-readout .corner-number')).toHaveText('6')
    await expect(page.locator('.corner-marker.active circle')).toBeInViewport({ ratio: 1 })
  })

  test('editing, a finger drags the nearest point, and two of them still zoom', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: 'Edit track' }).tap()
    await expect(page.locator('.control-point')).toHaveCount(OPENING.points)
    const lap = await page.locator('.lap-figure strong').textContent()
    const centres = () =>
      page.locator('.control-point').evaluateAll((points) => points.map((point) => point.getAttribute('cx')))
    const before = await centres()

    // Both fingers land on points here, which must not be dragged apart.
    const { viewBox } = await mapOf(page)
    const [a, b] = [await at(page, '.control-point', 20), await at(page, '.control-point', 45)]
    await touch(
      page,
      [a, b],
      [
        { x: a.x + (a.x - b.x) / 2, y: a.y + (a.y - b.y) / 2 },
        { x: b.x + (b.x - a.x) / 2, y: b.y + (b.y - a.y) / 2 },
      ],
    )
    expect(widthOf((await mapOf(page)).viewBox)).toBeLessThan(widthOf(viewBox) * 0.7)
    expect(await centres()).toEqual(before)

    await page.getByRole('button', { name: 'Fit' }).tap()
    await expect.poll(async () => (await mapOf(page)).viewBox).toBe(viewBox)
    const point = await at(page, '.control-point', 10)
    // A few pixels off the point, closer to it than to the next one.
    await touch(page, [{ x: point.x + 4, y: point.y - 5 }], [{ x: point.x + 24, y: point.y - 35 }])
    const after = await centres()
    expect(after.filter((x, index) => x !== before[index])).toHaveLength(1)
    expect(after[10]).not.toBe(before[10])
    await expect(page.locator('.lap-figure strong')).not.toHaveText(lap!)
    expect(await scrolled(page)).toBe(0)

    // Undo is in reach, on the map.
    await page.locator('.canvas-foot').getByRole('button', { name: /undo/i }).tap()
    expect(await centres()).toEqual(before)
  })
})
