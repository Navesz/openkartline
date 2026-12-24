import { expect, test, type Page } from '@playwright/test'

/**
 * Braking, coasting and throttle are red, amber and green -- the axis red-green
 * colour blindness runs along -- so the legend tells them apart by pattern as
 * well, and the lap chart by place. Both come out of the stylesheet and the
 * layout, which no unit test has; they are read here from the engines that draw
 * them.
 *
 * Patterns are compared with the colours taken out. Swatches in two different
 * colours differ as strings whatever their patterns, so comparing them whole
 * would pass with both drawn to the same pattern.
 */

/** The lengths in a computed `background-image`, which is its pattern without its colours. */
const lengthsOf = (backgroundImage: string) => backgroundImage.match(/-?[\d.]+(?:px|%)/g) ?? []

const swatch = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundImage)

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Know where to brake.' })).toBeVisible()
})

test('the legend draws each drive mode with its own pattern', async ({ page }) => {
  const brake = await swatch(page, '.canvas-legend .dot.brake')
  const coast = await swatch(page, '.canvas-legend .dot.coast')
  const throttle = await swatch(page, '.canvas-legend .dot.throttle')

  // Throttle is solid, as it is on the track.
  expect(throttle).toBe('none')
  expect(brake).toContain('repeating-linear-gradient')
  expect(coast).toContain('repeating-linear-gradient')
  expect(lengthsOf(brake).length).toBeGreaterThan(0)
  expect(lengthsOf(brake)).not.toEqual(lengthsOf(coast))
})

test('the lap chart tells the pedals apart without their colours', async ({ page }) => {
  await expect(page.getByRole('img', { name: /speed, throttle and brake/i })).toBeVisible()

  // Each pedal has a lane of its own, named at its left, and neither lane
  // reaches into the other or into the speed trace above them.
  const boxOf = async (selector: string) => {
    const box = await page.locator(selector).boundingBox()
    expect(box, selector).not.toBeNull()
    return { top: box!.y, bottom: box!.y + box!.height, left: box!.x }
  }
  const speed = await boxOf('.speed-line')
  const throttle = await boxOf('.throttle-line')
  const brake = await boxOf('.brake-line')
  expect(speed.bottom).toBeLessThan(throttle.top)
  expect(throttle.bottom).toBeLessThan(brake.top)

  for (const [name, lane] of [
    ['Throttle', throttle],
    ['Brake', brake],
  ] as const) {
    const label = await page.locator('.lap-chart text', { hasText: name }).boundingBox()
    const middle = label!.y + label!.height / 2
    expect(middle, name).toBeGreaterThan(lane.top)
    expect(middle, name).toBeLessThan(lane.bottom)
    expect(label!.x + label!.width, name).toBeLessThan(lane.left)
  }
})
