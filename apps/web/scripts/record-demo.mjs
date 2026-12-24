// Records the frames of the two moving pictures in the README out of the app
// itself: the desktop layout, and the phone layout for whoever reads it on one,
// where the desktop would be a smear 320 px wide.
//   pnpm --filter @openkartline/web build
//   pnpm --filter @openkartline/web preview --port 4173
//   node apps/web/scripts/record-demo.mjs
//   uv run --with pillow python scripts/build_demo_gif.py
//
// The page runs on a clock that this script moves, one frame at a time, so the
// replay in the GIF has the speed the app really plays it at, however busy the
// machine is that records it.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const FRAMES_DIR = resolve(import.meta.dirname, '../../../docs/assets/demo-frames')
const BASE_URL = process.env.DEMO_URL ?? 'http://localhost:4173'
/** 12.5 frames a second. A GIF counts in hundredths, so 12 or 15 would be rounded. */
const FRAME_MS = 80

/** What is filmed: how long each circuit is on screen, in frames. */
const FILMS = [
  {
    name: 'desktop',
    screen: { viewport: { width: 1440, height: 900 } },
    circuits: { genk: 20, lonato: 20, leMans: 66 },
  },
  {
    name: 'phone',
    // Short: the map, the lap time and the replay, without the table under them.
    screen: { viewport: { width: 390, height: 656 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    circuits: { genk: 40, leMans: 60 },
  },
]

const browser = await chromium.launch()
try {
  for (const { name, screen, circuits } of FILMS) {
    const dir = resolve(FRAMES_DIR, name)
    mkdirSync(dir, { recursive: true })
    for (const file of readdirSync(dir)) rmSync(resolve(dir, file))

    const page = await browser.newPage(screen)
    await page.route('**/api/**', (route) => route.abort())
    await page.clock.install()
    await page.goto(BASE_URL)
    await page.locator('.lap-figure strong').waitFor()
    // The other circuits have to arrive before time stops.
    await page.waitForTimeout(1000)
    await page.clock.pauseAt(Date.now() + 60_000)

    // The replay, at the fastest of its three speeds. Each circuit is solved as it
    // is picked, and its lap starts from the beginning.
    await page.getByRole('button', { name: 'Watch the lap' }).click()
    await page.getByRole('button', { name: '3x' }).click()
    const shown = []
    let frames = 0
    for (const [key, count] of Object.entries(circuits)) {
      await page.getByRole('combobox', { name: 'Circuit' }).selectOption(key)
      await page.clock.runFor(1)
      shown.push({
        circuit: await page.locator('.track-heading h2').textContent(),
        lap: await page.locator('.lap-figure strong').textContent(),
        corners: await page.locator('.braking-table tbody tr').count(),
      })
      for (let left = count; left > 0; left -= 1) {
        await page.clock.runFor(FRAME_MS)
        frames += 1
        await page.screenshot({ path: resolve(dir, `frame-${String(frames).padStart(3, '0')}.png`) })
      }
    }
    writeFileSync(resolve(dir, 'shown.json'), `${JSON.stringify(shown, null, 2)}\n`)
    console.log(`${name}: ${frames} frames, ${(frames * FRAME_MS) / 1000} s, in ${dir}`)
    console.table(shown)
    await page.close()
  }
} finally {
  await browser.close()
}
