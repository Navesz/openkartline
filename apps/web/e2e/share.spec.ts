import { expect, test, type Page } from '@playwright/test'
import { asGpx, drivenSession } from '../src/test/session'
import { OPENING, shippedTrack } from './tracks'

/** Collects what the page copies, on engines that keep the clipboard from a test. */
const watchClipboard = (page: Page) =>
  page.addInitScript(() => {
    const copied: string[] = []
    Object.assign(window, { copied })
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: (text: string) => {
          copied.push(text)
          return Promise.resolve()
        },
      },
    })
  })
const lastCopied = (page: Page) =>
  page.evaluate(() => (window as unknown as { copied: string[] }).copied.at(-1) ?? '')

/** What the person who gets the link has to see the same as the one who sent it. */
const onScreen = (page: Page) =>
  page.evaluate(() => ({
    lap: document.querySelector('.lap-figure strong')!.textContent,
    name: document.querySelector('.track-heading h2')!.textContent,
    table: document.querySelector('.braking-table tbody')!.textContent,
    road: document.querySelector('.road')!.getAttribute('d'),
    kart: ['power', 'top-speed', 'kart-mass', 'driver-mass', 'grip', 'braking', 'margin'].map(
      (id) => (document.getElementById(id) as HTMLInputElement).value,
    ),
  }))

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
})

test('a copied link opens the same track, kart and lap in a browser that never saw them', async ({
  page,
  browser,
}) => {
  await watchClipboard(page)
  await page.goto('./')
  // A track off a GPS file, with a point dragged and a kart typed in: nothing
  // about it is in the app the other person has.
  const { points } = drivenSession(shippedTrack('adria'), { laps: 3 })
  await page.getByLabel('Import GPS track').setInputFiles({
    name: 'Our track.gpx',
    mimeType: 'application/gpx+xml',
    buffer: Buffer.from(asGpx(points)),
  })
  await expect(page.getByText(/^3 complete laps found/)).toBeVisible()
  await page.getByRole('button', { name: 'Edit track' }).click()
  const box = (await page.locator('.control-point').nth(30).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 7.3, box.y + 2.9, { steps: 4 })
  await page.mouse.up()
  await page.locator('#driver-mass').fill('81.5')
  await page.getByText('Grip, brakes and margin').click()
  await page.locator('#margin').fill('0.3')
  await expect(page.getByRole('heading', { name: 'Estimated lap' })).toBeVisible()
  await expect(page.getByText(/^Lap solved in your browser/)).toBeVisible()
  const sent = await onScreen(page)

  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible()
  const link = await lastCopied(page)
  expect(link.length).toBeLessThan(4_000)
  // It went where the driver put it, and not into the address of this page.
  expect(new URL(page.url()).hash).toBe('')

  const elsewhere = await browser.newContext()
  const received = await elsewhere.newPage()
  await received.route('**/api/**', (route) => route.abort())
  const asked: string[] = []
  received.on('request', (request) => asked.push(`${request.url()} ${request.postData() ?? ''}`))
  await received.goto(link)
  await expect(received.locator('.lap-figure strong')).toBeVisible()
  expect(await onScreen(received)).toEqual(sent)
  await expect(received.locator('.driven-lap')).toHaveCount(0)

  // Nothing the page asked any server for has the track in it.
  const track = new URLSearchParams(new URL(link).hash.slice(1)).get('line')!
  expect(track.length).toBeGreaterThan(300)
  expect(asked.length).toBeGreaterThan(2)
  expect(asked.filter((request) => request.includes(track.slice(0, 40)))).toEqual([])
  await elsewhere.close()
})

test('a short link opens a circuit with a class of kart, and the address keeps up with the lists', async ({
  page,
}) => {
  await page.goto('./#track=adria&kart=senior')
  await expect(page.getByRole('img', { name: /Adria Karting Raceway layout/ })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Class' })).toHaveValue('senior')
  const lap = await page.locator('.lap-figure strong').textContent()

  await page.getByRole('combobox', { name: 'Circuit' }).selectOption('baltar')
  await expect(page).toHaveURL(/#track=baltar&kart=senior$/)
  await page.reload()
  await expect(page.getByRole('combobox', { name: 'Circuit' })).toHaveValue('baltar')

  // The same tab, with another link pasted over the address: nothing reloads.
  await page.evaluate(() => {
    window.location.hash = '#track=adria&kart=senior'
  })
  await expect(page.locator('.lap-figure strong')).toHaveText(lap!)
})

test('a link to a circuit that is still on its way shows that circuit first, not the example', async ({
  page,
}) => {
  // Held back for long enough to see whatever is drawn in the meantime.
  await page.route('**/circuitShapes*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600))
    await route.continue()
  })
  await page.addInitScript(() => {
    const names: string[] = []
    Object.assign(window, { names })
    new MutationObserver(() => {
      const name = document.querySelector('.track-heading h2')?.textContent
      if (name && names.at(-1) !== name) names.push(name)
    }).observe(document, { childList: true, subtree: true, characterData: true })
  })
  await page.goto('./#track=genk&kart=senior')
  await expect(page.getByRole('img', { name: /Karting Genk layout/ })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Class' })).toHaveValue('senior')
  expect(await page.evaluate(() => (window as unknown as { names: string[] }).names)).toEqual([
    'Karting Genk',
  ])
  await expect(page).toHaveURL(/#track=genk&kart=senior$/)
})

test('without the shapes, the app still opens and says which circuit it could not fetch', async ({
  page,
}) => {
  await page.route('**/circuitShapes*', (route) => route.abort())
  await page.goto('./#track=genk')
  await expect(page.locator('.run-bar.error')).toContainText('The circuit could not be fetched.')
  await expect(page.locator('.lap-figure strong')).toHaveText(OPENING.lap)

  await page.getByRole('combobox', { name: 'Circuit' }).selectOption('lonato')
  await expect(page.locator('.run-bar.error')).toContainText('South Garda Karting, Lonato could not be')
  await expect(page.getByRole('combobox', { name: 'Circuit' })).toHaveValue(OPENING.key)

  // The connection comes back, and so does the circuit, without a reload.
  await page.unroute('**/circuitShapes*')
  await page.getByRole('combobox', { name: 'Circuit' }).selectOption('lonato')
  await expect(page.getByRole('heading', { name: 'South Garda Karting, Lonato' })).toBeVisible()
})

for (const [kind, fragment] of [
  ['cut short', '#line=5_CAAAgBAAAgBgB&name=Half&turns=cw&width=8'],
  ['not base64 at all', '#line=%00%F0%9F%8F%81<img src=x onerror=alert(1)>&width=8&check=1'],
  ['oversized', `#line=${'gB'.repeat(200_000)}&check=1`],
  ['for a circuit there is none of', '#track=__proto__'],
  ['out of every limit', '#track=adria&power=1e300&margin=-5'],
]) {
  test(`a link that is ${kind} says so and opens on the example`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('dialog', () => errors.push('a dialog opened'))
    await page.goto(`./${fragment}`)
    await expect(page.locator('.run-bar.error')).toContainText('The lap in this link could not be opened.')
    await expect(page.getByRole('combobox', { name: 'Circuit' })).toHaveValue(OPENING.key)
    await expect(page.locator('.lap-figure strong')).toHaveText(OPENING.lap)
    await expect(page).not.toHaveURL(/#./)
    expect(errors).toEqual([])
  })
}
