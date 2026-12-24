// Draws the picture that goes with a shared link, out of the app itself, so the
// line, the numbers on it and the lap time are the ones it shows that day:
//   apps/web/public/share-card.png   1200x630, for the page (og:image)
//   docs/assets/social-preview.png   1280x640, for the repository settings
//
// Run it again after anything that moves the line or the lap time:
//   pnpm --filter @openkartline/web build
//   pnpm --filter @openkartline/web preview --port 4173
//   node apps/web/scripts/share-card.mjs
import { statSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const ROOT = resolve(import.meta.dirname, '../../..')
const BASE_URL = process.env.CARD_URL ?? 'http://localhost:4173'
// The one the app opens on, so the page behind the card shows the same thing.
const CIRCUIT = 'le-mans'

const CARDS = [
  { file: 'apps/web/public/share-card.png', width: 1200, height: 630 },
  { file: 'docs/assets/social-preview.png', width: 1280, height: 640 },
]

/**
 * Laid out at half the size and photographed at twice the resolution: the
 * numbers on the map are sized for a screen, and a card is looked at small.
 */
const STYLE = `
  html, body { overflow: hidden !important; background: #0e1110 !important }
  .app-shell > :not(main), main > :not(.workspace-grid), .workspace-grid > *, .visual-workspace > * { display: none !important }
  main { display: block !important }
  .workspace-grid { display: block !important; border: 0 !important; background: none !important }
  .workspace-grid > .visual-workspace { display: block !important; position: static !important; border: 0 !important }
  .visual-workspace > .track-stage {
    display: block !important; position: fixed !important; inset: 10px 0 10px 37% !important;
    width: auto !important; height: auto !important; border: 0 !important; background: none !important; overflow: visible !important;
  }
  .track-stage > :not(.track-svg) { display: none !important }
  .track-svg { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; overflow: visible !important }
  .start-line text { display: none }
  #card { position: fixed; inset: 0; color: #f3f5f2; font-family: var(--sans) }
  #card > * { position: absolute; left: 28px; margin: 0 }
  #card .brand { top: 24px; display: flex; align-items: center; gap: 8px; font: 700 16px/1 var(--figures) }
  #card h1 { top: 78px; font: 700 40px/1.05 var(--figures); letter-spacing: -.01em }
  #card .lap { bottom: 46px }
  #card .lap b { display: block; margin-bottom: 3px; font: 700 34px/1 var(--figures) }
  #card .lap span { font-size: 11.5px; color: #c5ccc7 }
  #card .credit { bottom: 20px; font-size: 8.5px; color: #969f99 }
`

const browser = await chromium.launch()
try {
  for (const { file, width, height } of CARDS) {
    const page = await browser.newPage({
      viewport: { width: width / 2, height: height / 2 },
      deviceScaleFactor: 2,
    })
    await page.goto(`${BASE_URL}/#track=${CIRCUIT}`, { waitUntil: 'networkidle' })
    await page.locator('.lap-figure strong').waitFor()
    await page.evaluate(() => {
      const text = (selector) => document.querySelector(selector).textContent
      const card = document.createElement('div')
      card.id = 'card'
      const add = (tag, className, ...children) => {
        const element = document.createElement(tag)
        element.className = className
        element.append(...children)
        card.append(element)
        return element
      }
      const mark = document.querySelector('.brand-mark svg').cloneNode(true)
      mark.setAttribute('width', '26')
      mark.setAttribute('height', '26')
      add('div', 'brand', mark, text('.brand strong'))
      add('h1', '', 'Know where', document.createElement('br'), 'to brake.')
      const time = document.createElement('b')
      time.textContent = text('.lap-figure strong')
      const place = document.createElement('span')
      place.textContent = `estimated lap, ${text('.track-heading h2')}`
      add('p', 'lap', time, place)
      add('p', 'credit', 'Track shape © OpenStreetMap contributors')
      document.body.append(card)
    })
    await page.addStyleTag({ content: STYLE })
    // The map fits itself to the size it is given, once it has been told.
    await page.waitForTimeout(500)
    const path = resolve(ROOT, file)
    await page.screenshot({ path })
    console.log(`${file}: ${width}x${height}, ${Math.round(statSync(path).size / 1024)} kB`)
    await page.close()
  }
} finally {
  await browser.close()
}
