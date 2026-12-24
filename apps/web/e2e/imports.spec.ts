import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { asGpx, drivenSession } from '../src/test/session'
import { OPENING, shippedTrack } from './tracks'
import { TRACK_PNG } from './fixtures'

const GPX_LAP = `<?xml version="1.0"?>
<gpx version="1.1" creator="openkartline-e2e">
  <trk><name>lap</name><trkseg>
    <trkpt lat="-22.5200" lon="-47.3900"></trkpt>
    <trkpt lat="-22.5180" lon="-47.3900"></trkpt>
    <trkpt lat="-22.5160" lon="-47.3920"></trkpt>
    <trkpt lat="-22.5160" lon="-47.3960"></trkpt>
    <trkpt lat="-22.5180" lon="-47.3980"></trkpt>
    <trkpt lat="-22.5200" lon="-47.3980"></trkpt>
    <trkpt lat="-22.5220" lon="-47.3960"></trkpt>
    <trkpt lat="-22.5220" lon="-47.3920"></trkpt>
    <trkpt lat="-22.5200" lon="-47.3900"></trkpt>
  </trkseg></trk>
</gpx>`

test('imports a background image, calibrates, and solves', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Know where to brake.' })).toBeVisible()

  await page.getByLabel('Import track image').setInputFiles({
    name: 'track.png',
    mimeType: 'image/png',
    buffer: TRACK_PNG,
  })
  await expect(page.getByText(/Image added/i)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Calibrate' })).toBeVisible()
  // Nothing is solved over an image without a scale, and the panel says why.
  await expect(page.getByText('The image has no scale yet. Set it with', { exact: false })).toBeVisible()
  const lap = page.locator('.lap-figure strong')
  const before = await lap.textContent()

  const svg = page.getByRole('img', { name: /layout/ })
  const box = await svg.boundingBox()
  expect(box).toBeTruthy()
  await page.getByRole('button', { name: 'Calibrate' }).click()
  await page.mouse.click(box!.x + box!.width * 0.25, box!.y + box!.height * 0.5)
  await page.mouse.click(box!.x + box!.width * 0.75, box!.y + box!.height * 0.5)
  await expect(page.getByLabel('Real distance between the marked points')).toBeVisible()
  await page.getByLabel('Real distance between the marked points').fill('100')
  await page.getByRole('button', { name: 'Apply scale' }).click()
  await expect(page.getByText(/Scale applied/i)).toBeVisible()

  // The scale sizes the picture, not the track, so the lap still stands, and
  // the points come out ready to be dragged onto the photo.
  await expect(page.getByText('The image has no scale yet. Set it with', { exact: false })).toBeHidden()
  await expect(lap).toHaveText(before!)
  await expect(page.getByRole('heading', { name: 'Estimated lap' })).toBeVisible()
  await expect(page.locator('.control-point').first()).toBeVisible()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save' }).click()
  const download = await downloadPromise
  const path = await download.path()
  expect(path).toBeTruthy()
  const saved = JSON.parse(readFileSync(path!, 'utf-8')) as {
    schema_version: string
    track: { background?: { image_data_url?: string; scale_m_per_px?: number } }
  }
  expect(saved.schema_version).toBe('0.2.0')
  expect(saved.track.background?.image_data_url).toMatch(/^data:image\//)
  expect(saved.track.background?.scale_m_per_px).toBeGreaterThan(0)
})

test('imports a GPX lap as a editable centerline', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
  await page.goto('./')
  await page.getByLabel('Import GPS track').setInputFiles({
    name: 'lap.gpx',
    mimeType: 'application/gpx+xml',
    buffer: Buffer.from(GPX_LAP, 'utf-8'),
  })
  await expect(page.getByText(/GPS imported/i)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Estimated lap' })).toBeVisible()
  await expect(page.locator('.lap-figure strong')).not.toHaveText(OPENING.lap)
  // The credit belonged to the shape the trace replaced.
  await expect(page.getByText(/OpenStreetMap contributors/)).toBeHidden()
})

test('imports a whole session, pits and all, as one lap beside the best one driven', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort())
  await page.goto('./')
  const { points, lapTimeS } = drivenSession(shippedTrack('castelo-branco'), { laps: 8 })
  await page.getByLabel('Import GPS track').setInputFiles({
    name: 'Castelo, second session.gpx',
    mimeType: 'application/gpx+xml',
    buffer: Buffer.from(asGpx(points)),
  })
  await expect(page.getByText(/^8 complete laps found in the GPS file/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Castelo, second session' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Estimated lap' })).toBeVisible()
  // The warning for a line that leaves the track, which kinks in the shape bring on.
  await expect(page.locator('.urgent-notes')).toHaveCount(0)

  await expect(page.getByRole('heading', { name: 'Your best of 8 laps' })).toBeVisible()
  const [minutes, seconds] = (await page.locator('.driven-lap strong').textContent())!.split(':').map(Number)
  expect(Math.abs(minutes * 60 + seconds - lapTimeS)).toBeLessThan(0.4)
  const length = (await page.locator('.lap-stats dd').first().textContent())!.replace(/[^\d]/g, '')
  expect(Math.abs(Number(length) / 1198 - 1)).toBeLessThan(0.02)

  // A phone drops a tab it is short of memory for, and loads it again later.
  const lap = await page.locator('.lap-figure strong').textContent()
  await page.waitForFunction(() => sessionStorage.getItem('okl.lap')?.includes('Castelo, second session'))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Castelo, second session' })).toBeVisible()
  await expect(page.locator('.lap-figure strong')).toHaveText(lap!)
  await expect(page.getByRole('heading', { name: 'Your best of 8 laps' })).toBeVisible()
  await expect(page).not.toHaveURL(/#./)
})
