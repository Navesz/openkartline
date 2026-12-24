import { readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const WEB_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const page = new DOMParser().parseFromString(readFileSync(join(WEB_ROOT, 'index.html'), 'utf8'), 'text/html')
const tag = (name: string) =>
  page.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content') ?? ''

/** Where pages.yml publishes the app. */
const HOME = 'https://navesz.github.io/openkartline/'

describe('the card a messenger shows for a link', () => {
  it('says what the page is, and points at whole addresses', () => {
    for (const name of ['og:title', 'og:description', 'og:image:alt', 'og:site_name'])
      expect(tag(name), name).not.toBe('')
    expect(tag('og:url')).toBe(HOME)
    // A path of its own is left out of the card: only a whole address is followed.
    expect(tag('og:image')).toMatch(/^https:\/\//)
    expect(tag('twitter:card')).toBe('summary_large_image')
  })

  it('has a picture that is published with the page, of the size it says, and light', () => {
    const image = tag('og:image')
    expect(image.startsWith(HOME)).toBe(true)
    const path = join(WEB_ROOT, 'public', image.slice(HOME.length))
    const png = readFileSync(path)
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG')
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe('1200x630')
    expect(`${tag('og:image:width')}x${tag('og:image:height')}`).toBe('1200x630')
    // A messenger may leave a heavy picture out of its card, and each has its own limit.
    expect(statSync(path).size).toBeLessThan(300_000)
  })
})
