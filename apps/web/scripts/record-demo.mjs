// Records the frames of docs/assets/openkartline-demo.gif out of the app itself:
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

mkdirSync(FRAMES_DIR, { recursive: true })
for (const name of readdirSync(FRAMES_DIR)) rmSync(resolve(FRAMES_DIR, name))

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.route('**/api/**', (route) => route.abort())
await page.clock.install()

const shown = []
let frames = 0
/** Lets the app run for so many frames, and photographs it after each. */
const film = async (count) => {
  for (let left = count; left > 0; left -= 1) {
    await page.clock.runFor(FRAME_MS)
    frames += 1
    await page.screenshot({ path: resolve(FRAMES_DIR, `frame-${String(frames).padStart(3, '0')}.png`) })
  }
}
const pick = async (key) => {
  await page.getByRole('combobox', { name: 'Circuit' }).selectOption(key)
  await page.clock.runFor(1)
  shown.push({
    circuit: await page.locator('.track-heading h2').textContent(),
    lap: await page.locator('.lap-figure strong').textContent(),
    corners: await page.locator('.braking-table tbody tr').count(),
  })
}

try {
  await page.goto(BASE_URL)
  await page.locator('.lap-figure strong').waitFor()
  // The other circuits have to arrive before time stops.
  await page.waitForTimeout(1000)
  await page.clock.pauseAt(Date.now() + 60_000)

  // The replay, at the fastest of its three speeds, over three circuits. Each is
  // solved as it is picked, and its lap starts from the beginning.
  await page.getByRole('button', { name: 'Watch the lap' }).click()
  await page.getByRole('button', { name: '3x' }).click()
  await pick('genk')
  await film(20)
  await pick('lonato')
  await film(20)
  await pick('leMans')
  await film(66)
} finally {
  await browser.close()
}
writeFileSync(resolve(FRAMES_DIR, 'shown.json'), `${JSON.stringify(shown, null, 2)}\n`)
console.log(`${frames} frames, ${(frames * FRAME_MS) / 1000} s, in ${FRAMES_DIR}`)
console.table(shown)
