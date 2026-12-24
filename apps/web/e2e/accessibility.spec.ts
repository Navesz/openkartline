import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { TRACK_PNG } from './fixtures'

/**
 * The hand-written accessibility in this app is careful — a skip link, live
 * regions, a keyboard point editor, and a `KeyboardCalibration` component that
 * exists so keyboard users are not trapped by a canvas gesture needing two
 * clicks on the drawing. `eslint-plugin-jsx-a11y` defends the markup that
 * produces it, but it reads source: it cannot see a contrast ratio, a broken
 * ARIA reference, or a heading order that only exists once the page renders.
 *
 * These scan the rendered page in the states a user actually reaches. A state
 * the suite never enters is a state axe never reads: the dim text failed AA on
 * a selected event row for as long as no test selected one.
 */
const analyse = (page: Page) =>
  new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
})

async function solveHairpin(page: Page) {
  await page.goto('./')
  await page.getByRole('combobox', { name: 'Circuit' }).selectOption('hairpin')
  await expect(page.getByRole('heading', { name: 'Hairpin Complex' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Estimated lap' })).toBeVisible()
}

test('the editor has no accessibility violations on load', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Know where to brake.' })).toBeVisible()

  const results = await analyse(page).analyze()
  expect(results.violations).toEqual([])
})

test('a solved lap has no accessibility violations', async ({ page }) => {
  await solveHairpin(page)

  const results = await analyse(page).analyze()
  expect(results.violations).toEqual([])
})

test('a rejected input has no accessibility violations', async ({ page }) => {
  await page.goto('./')
  await page.getByText('Name and coordinates').click()
  const name = page.getByLabel('Track name')
  await name.fill('')
  await name.blur()
  await expect(page.getByText(/Track name must be between/)).toBeVisible()

  const results = await analyse(page).analyze()
  expect(results.violations).toEqual([])
})

test('a selected and a hovered row of the braking table have no accessibility violations', async ({
  page,
}) => {
  await solveHairpin(page)
  // The highlight behind these rows is the lightest surface the dim text sits
  // on, so it is where that text's contrast is closest to failing.
  const rows = page.locator('.braking-table tbody tr')
  await rows.first().click()
  await expect(rows.first()).toHaveClass(/\bactive\b/)
  await rows.nth(1).hover()
  // Checked on both sides of the scan. A hover lost along the way would leave
  // axe reading an ordinary row, and passing.
  const hovered = () => rows.nth(1).evaluate((row) => row.matches(':hover'))
  expect(await hovered()).toBe(true)

  const results = await analyse(page).analyze()
  expect(results.violations).toEqual([])
  expect(await hovered()).toBe(true)
})

test('a lap playing back has no accessibility violations', async ({ page }) => {
  await solveHairpin(page)
  await page.getByRole('button', { name: 'Watch the lap' }).click()
  const pause = page.getByRole('button', { name: 'Pause playback' })
  await expect(pause).toBeVisible()
  // Running, not just mounted: the clock has moved off zero.
  await expect(page.locator('.playback-clock strong')).not.toHaveText(/^0\.00\s/)

  const results = await analyse(page).analyze()
  expect(results.violations).toEqual([])
  // Text axe cannot measure goes under `incomplete`, not `violations`, so a
  // clean result can mean the bar was never read. It was not, while the event
  // labels were drawn off the canvas: axe counted them as covering the bar.
  // These two are the dim text on it, so they have to have been measured.
  const measured = results.passes
    .filter((rule) => rule.id === 'color-contrast')
    .flatMap((rule) => rule.nodes.map((node) => node.target.join(' ')))
  expect(measured).toEqual(expect.arrayContaining(['.playback-clock > small', '.playback-distance']))
  await expect(pause).toBeVisible()
})

test('a refused copy, an open section and the editing tools have no accessibility violations', async ({
  page,
}) => {
  await solveHairpin(page)
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('refused'))
  })
  await page.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(page.getByText(/Nothing was copied/)).toBeVisible()
  await page.getByText('How this lap was solved').click()
  await page.getByText('Grip, brakes and margin').click()
  await page.getByRole('button', { name: 'Edit track' }).click()
  await expect(page.locator('.control-point').first()).toBeVisible()

  const results = await analyse(page).analyze()
  expect(results.violations).toEqual([])
})

test('the phone layout has no accessibility violations, closed, open, or with a corner picked', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await expect(page.locator('.lap-figure strong')).toBeVisible()
  expect((await analyse(page).analyze()).violations).toEqual([])

  await page.locator('.corner-marker').first().click()
  await expect(page.locator('.map-readout')).toBeVisible()
  await page.getByRole('button', { name: /Import or edit a track/ }).click()
  await page.getByRole('button', { name: /Kart and driver/ }).click()
  await page.locator('#power').fill('900')
  await expect(page.locator('.run-bar.error')).toBeVisible()
  expect((await analyse(page).analyze()).violations).toEqual([])
})

test('the image calibration overlay has no accessibility violations', async ({ page }) => {
  await page.goto('./')
  await page.getByLabel('Import track image').setInputFiles({
    name: 'track.png',
    mimeType: 'image/png',
    buffer: TRACK_PNG,
  })
  await expect(page.getByText(/Image added/i)).toBeVisible()
  await page.getByRole('button', { name: 'Calibrate' }).click()
  const box = await page.getByRole('img', { name: /layout/ }).boundingBox()
  expect(box).toBeTruthy()
  await page.mouse.click(box!.x + box!.width * 0.25, box!.y + box!.height * 0.5)
  await page.mouse.click(box!.x + box!.width * 0.75, box!.y + box!.height * 0.5)
  await expect(page.getByLabel('Real distance between the marked points')).toBeVisible()

  const results = await analyse(page).analyze()
  expect(results.violations).toEqual([])
})

/**
 * Presses Tab until `target` has focus, and fails if it never does.
 *
 * Tab order is a cycle, so returning to the element focus started on means
 * every stop has been visited without reaching the target. The step cap only
 * matters when focus starts somewhere outside the cycle, such as the skip
 * link's target, and is well over the number of stops the page has.
 */
async function tabTo(page: Page, target: Locator) {
  const wanted = await target.elementHandle()
  const origin = await page.evaluateHandle(() => document.activeElement)
  const visited: string[] = []
  for (let step = 0; step < 200; step += 1) {
    await page.keyboard.press('Tab')
    const stop = await page.evaluate(
      ([wantedElement, originElement]) => {
        const element = document.activeElement
        // `getAttribute`, not `className`: on an SVG element `className` is an
        // SVGAnimatedString, which stringifies to "[object SVGAnimatedString]".
        const classes = element?.getAttribute('class')
        const name = element?.getAttribute('aria-label') ?? element?.textContent?.trim().slice(0, 24)
        return {
          reached: element === wantedElement,
          cycled: element === originElement,
          label: `${element?.tagName.toLowerCase()}${element?.id ? `#${element.id}` : ''}${
            classes ? `.${classes.split(/\s+/).join('.')}` : ''
          } "${name ?? ''}"`,
        }
      },
      [wanted, origin] as const,
    )
    if (stop.reached) return
    visited.push(stop.label)
    if (stop.cycled) break
  }
  throw new Error(`Tab never reached ${target}. It visited: ${visited.join(' -> ')}`)
}

test('Tab reaches the map tools, the braking table, Save, calibration and the point editor, and the skip link focuses the map', async ({
  page,
}) => {
  // Scrolling is smooth otherwise. Measured mid-scroll, the toolbar has not yet
  // risen to where it lands, so it could clear the header while the landing
  // does not.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Know where to brake.' })).toBeVisible()

  // The skip link is the first stop, and activating it puts focus on the
  // section it names, so the next Tab starts inside that section -- on a tool
  // the sticky header is not covering.
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to the track' })
  await expect(skip).toBeFocused()
  await skip.press('Enter')
  await expect(page.getByRole('region', { name: 'Track map' })).toBeFocused()
  const toolbar = page.getByRole('toolbar', { name: 'Map tools' })
  const firstTool = toolbar.getByRole('button', { name: 'Edit track', exact: true })
  await page.keyboard.press('Tab')
  await expect(firstTool).toBeFocused()
  const header = await page.getByRole('banner').boundingBox()
  const tool = await firstTool.boundingBox()
  expect(tool!.y).toBeGreaterThanOrEqual(header!.y + header!.height)

  // The table is worked from the keyboard too: a row, and both ways to take it.
  await tabTo(page, page.getByRole('button', { name: 'Watch the lap' }))
  await tabTo(page, page.getByRole('button', { name: 'Show corner 1 on the map' }))
  await page.keyboard.press('Enter')
  await expect(page.locator('.braking-table tbody tr').first()).toHaveClass(/\bactive\b/)
  await tabTo(page, page.getByRole('button', { name: 'Copy', exact: true }))
  await tabTo(page, page.getByRole('button', { name: 'Print', exact: true }))

  await tabTo(page, page.getByRole('button', { name: 'Save', exact: true }))

  // An image brings up the fields that calibrate it without the two-click
  // canvas gesture. The file picker it opens belongs to the browser, so the
  // file goes straight to the input once the button is shown to be reachable.
  await tabTo(page, page.getByRole('button', { name: 'Photo or map', exact: true }))
  await page.getByLabel('Import track image').setInputFiles({
    name: 'track.png',
    mimeType: 'image/png',
    buffer: TRACK_PNG,
  })
  await expect(page.getByText(/Image added/i)).toBeVisible()
  await tabTo(page, page.getByLabel('Known distance on the image'))
  await tabTo(page, page.getByLabel('That distance in real metres'))
  await tabTo(page, page.getByRole('button', { name: 'Set scale' }))

  // The point editor is closed by default; its fields are only reachable once
  // the keyboard has opened it.
  await tabTo(page, page.locator('summary', { hasText: 'Name and coordinates' }))
  await page.keyboard.press('Enter')
  await tabTo(page, page.getByRole('combobox', { name: 'Point', exact: true }))
  await tabTo(page, page.getByRole('spinbutton', { name: 'Point 1 · X' }))
  await tabTo(page, page.getByRole('spinbutton', { name: 'Point 1 · Y' }))
  await tabTo(page, page.getByRole('button', { name: 'Remove point 1' }))

  // Every editing tool, Calibrate included now that there is an image.
  for (const name of ['Drag points', 'Add point', 'Calibrate', 'Fit', 'Done']) {
    await tabTo(page, toolbar.getByRole('button', { name, exact: true }))
  }
})
