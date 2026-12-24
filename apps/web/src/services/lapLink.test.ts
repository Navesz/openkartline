import { describe, expect, it } from 'vitest'
import { asGpx, drivenSession, randomFrom } from '../test/session'
import { parseGpsFile } from '../domain/gpx'
import { LocalisedError } from '../domain/localisedError'
import {
  DEFAULT_KART,
  DEFAULT_MARGIN_M,
  DEFAULT_TRACK_KEY,
  KART_PRESETS,
  PRESETS,
  toKartInput,
} from '../domain/presets'
import { simulateInBrowser } from '../domain/simulator'
import { stationCountFor } from '../domain/stations'
import type { KartInput, TrackInput } from '../domain/types'
import { INPUT_LIMITS } from '../domain/validation'
import { addressFragment, lapFragment, MAX_FRAGMENT_CHARS, readLapFragment, type SharedLap } from './lapLink'

const lapOn = (track: TrackInput, kart: KartInput = DEFAULT_KART): SharedLap => ({
  track,
  kart,
  safetyMarginM: DEFAULT_MARGIN_M,
})

/** A lap as JSON keeps it, which is without the sign of a zero. A shipped circuit has a `-0`. */
const kept = (lap: SharedLap): SharedLap => JSON.parse(JSON.stringify(lap)) as SharedLap

const timeOf = ({ track, kart, safetyMarginM }: SharedLap) =>
  simulateInBrowser({ track, kart, settings: { safetyMarginM, sampleCount: stationCountFor(track) } })
    .lapTimeS

/** What a rejected fragment is rejected with. */
function reasons(fragment: string): string[] {
  try {
    readLapFragment(fragment)
  } catch (error) {
    // Anything but a named reason would reach the reader as a stack trace.
    expect(error).toBeInstanceOf(LocalisedError)
    return (error as LocalisedError).notes.map((note) => ('key' in note ? note.key : note.text))
  }
  return []
}

/** A track nobody shipped, on a circle with a wobble, so that it never crosses itself. */
function ownTrack(points: number, decimals: number): TrackInput {
  const random = randomFrom(points + decimals)
  return {
    name: 'Kartódromo da Várzea, sentido invertido',
    direction: 'counterclockwise',
    widthM: 7.5,
    attribution: '© OpenStreetMap contributors · ODbL 1.0',
    centerline: Array.from({ length: points }, (_, index) => {
      const angle = (index / points) * 2 * Math.PI
      const radius = 180 + 20 * Math.sin(3 * angle) + random()
      const cut = (value: number) => Number(value.toFixed(decimals))
      return { x: cut(radius * Math.cos(angle)), y: cut(radius * Math.sin(angle)) }
    }),
  }
}

describe('a link to a shipped circuit', () => {
  it('is a name somebody could type', () => {
    expect(lapFragment(lapOn(PRESETS.adria, toKartInput(KART_PRESETS.senior)))).toBe(
      'track=adria&kart=senior',
    )
    expect(lapFragment(lapOn(PRESETS.voltaRedonda))).toBe('track=volta-redonda')
    expect(lapFragment(lapOn(PRESETS.fozDoIguacu))).toBe('track=foz-do-iguacu')
    // Nobody types a check, and nobody has to.
    expect(readLapFragment('track=adria&driver=82')).toEqual(
      kept(lapOn(PRESETS.adria, { ...DEFAULT_KART, driverMassKg: 82 })),
    )
  })

  it('keeps the credit of the circuit, whatever the link says about it', () => {
    const { attribution } = PRESETS.genk
    expect(attribution).toMatch(/OpenStreetMap/)
    for (const credit of ['', 'Mine'])
      expect(readLapFragment(`track=genk&credit=${credit}`)!.track.attribution).toBe(attribution)
    const renamed = { ...PRESETS.genk, attribution: 'Mine' }
    expect(lapFragment(lapOn(renamed))).toBe('track=genk')
    // A made-up one has none to lose.
    expect(readLapFragment('track=oval&credit=Mine')!.track.attribution).toBe('Mine')
  })

  it.each(Object.keys(PRESETS))('opens %s with every kart class as it was sent', (key) => {
    for (const kart of [DEFAULT_KART, ...Object.values(KART_PRESETS).map(toKartInput)]) {
      const lap = lapOn(PRESETS[key], kart)
      expect(readLapFragment(`#${lapFragment(lap)}`)).toEqual(kept(lap))
    }
  })

  it('carries what was changed about the circuit or the kart, and stays short', () => {
    const lap: SharedLap = {
      track: { ...PRESETS.baltar, name: 'Baltar ao contrário', widthM: 9.25, direction: 'clockwise' },
      kart: { ...DEFAULT_KART, powerHp: 15.5, gripCoefficient: 0.95 },
      safetyMarginM: 0.4,
    }
    const reversed = PRESETS.baltar.direction === 'clockwise' ? 'counterclockwise' : 'clockwise'
    lap.track.direction = reversed
    const fragment = lapFragment(lap)
    expect(fragment.length).toBeLessThan(120)
    expect(readLapFragment(fragment)).toEqual(kept(lap))
  })

  it('forgives how a name is typed, and what is left out', () => {
    expect(readLapFragment('#kart=Senior&track=Volta-Redonda')).toEqual(
      lapOn(PRESETS.voltaRedonda, toKartInput(KART_PRESETS.senior)),
    )
    expect(readLapFragment('#kart=senior')).toEqual(
      lapOn(PRESETS[DEFAULT_TRACK_KEY], toKartInput(KART_PRESETS.senior)),
    )
  })

  it('hands out a copy, so that editing the opened track leaves the shipped one alone', () => {
    const opened = readLapFragment('#track=oval')!
    opened.track.centerline[0].x = 999
    expect(PRESETS.oval.centerline[0].x).not.toBe(999)
  })
})

describe('a link to a track of your own', () => {
  it('gives the same track, kart and lap time to whoever opens it', () => {
    // Off a GPS session, not off a preset: those are round to ten centimetres,
    // which would hide a link that rounds.
    const { points } = drivenSession(PRESETS.adria, { laps: 3 })
    const { centerline, direction } = parseGpsFile('session.gpx', asGpx(points))
    const lap = lapOn(
      { name: 'Session 3', direction, widthM: 8, centerline },
      { ...DEFAULT_KART, driverMassKg: 81.5 },
    )
    const opened = readLapFragment(`#${lapFragment(lap)}`)!
    expect(opened).toEqual(kept(lap))
    expect(timeOf(opened)).toBe(timeOf(lap))
  })

  it('stays under 4 kB for 120 points, and well under when they are to the centimetre', () => {
    const plain = lapFragment(lapOn(ownTrack(120, 2)))
    expect(plain).toMatch(/&line=/)
    expect(plain.length).toBeLessThan(1_000)
    const exact = lapFragment(lapOn(ownTrack(120, 15)))
    expect(exact).toMatch(/&points=/)
    expect(exact.length).toBeLessThan(4_000)
  })

  it('keeps every decimal of a track that has more of them than a centimetre', () => {
    const lap = lapOn(ownTrack(60, 15))
    const opened = readLapFragment(lapFragment(lap))!
    expect(opened).toEqual(kept(lap))
    expect(timeOf(opened)).toBe(timeOf(lap))
  })

  it('fits the longest track there can be, whatever its name', () => {
    const lap = lapOn({
      ...ownTrack(INPUT_LIMITS.controlPointsMax, 15),
      name: '🏁'.repeat(INPUT_LIMITS.projectNameMax / 2),
    })
    const fragment = lapFragment(lap)
    expect(fragment.length).toBeLessThan(MAX_FRAGMENT_CHARS)
    expect(readLapFragment(fragment)).toEqual(kept(lap))
  })

  it('leaves the photo out, and says nothing about when it was made', () => {
    const track = {
      ...ownTrack(20, 2),
      background: {
        imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        imageWidthPx: 200,
        imageHeightPx: 100,
      },
    }
    const fragment = lapFragment(lapOn(track))
    expect(fragment).toBe(lapFragment(lapOn(ownTrack(20, 2))))
    expect([...new URLSearchParams(fragment).keys()]).toEqual([
      'check',
      'line',
      'name',
      'turns',
      'width',
      'credit',
    ])
    expect(readLapFragment(fragment)!.track).not.toHaveProperty('background')
  })
})

describe('a link that is not whole', () => {
  const whole = lapFragment(lapOn(ownTrack(40, 2)))
  /** A listed circuit with figures typed in: every one of them has a default to fall back on. */
  const typed = lapFragment({
    track: { ...PRESETS.genk, widthM: 10 },
    kart: { ...DEFAULT_KART, driverMassKg: 81.5 },
    safetyMarginM: 0.35,
  })

  it.each([
    ['with its points', whole],
    ['with typed figures', typed],
  ])('is refused wherever it was cut: %s', (_, link) => {
    // A messenger that ends the link early must not open as a shorter track, or
    // as the same one with a driver of 81 kg and no margin.
    expect(reasons(link)).toEqual([])
    for (let length = 'check='.length; length < link.length; length += 1)
      expect(reasons(link.slice(0, length)), `cut at ${length}`).toEqual(['share.linkDamaged'])
  })

  it('is refused with any one character changed', () => {
    for (let at = whole.indexOf('line=') + 'line='.length; at < whole.length; at += 7) {
      const other = whole[at] === 'A' ? 'B' : 'A'
      const changed = whole.slice(0, at) + other + whole.slice(at + 1)
      expect(reasons(changed), `changed at ${at}`).not.toEqual([])
    }
  })

  it('still opens when something was added after it', () => {
    expect(readLapFragment(`${whole}&fbclid=IwAR0abc`)).toEqual(kept(lapOn(ownTrack(40, 2))))
  })
})

describe('a hostile link', () => {
  /** A link with a check that matches, as anybody who reads this file can make. */
  const signed = (fields: Record<string, string>) => {
    const lap = lapFragment(lapOn(ownTrack(8, 2)))
    const params = new URLSearchParams(lap)
    for (const [name, value] of Object.entries(fields)) params.set(name, value)
    params.delete('check')
    let hash = 0x811c9dc5
    for (const [name, value] of params)
      for (const character of `${name}=${value};`)
        hash = Math.imul(hash ^ character.codePointAt(0)!, 0x01000193) >>> 0
    params.set('check', hash.toString(36))
    return params.toString()
  }

  it('is held to the limits of a project file', () => {
    expect(reasons(signed({}))).toEqual([])
    expect(reasons(signed({ width: '900' }))).toContain('validation.width')
    expect(reasons(signed({ width: 'Infinity' }))).toEqual(['project.invalidNumber'])
    expect(reasons(signed({ width: '' }))).toEqual(['project.invalidNumber'])
    expect(reasons(signed({ name: '' }))).toContain('validation.trackName')
    expect(reasons(signed({ name: 'x'.repeat(5_000) }))).toContain('validation.trackName')
    expect(reasons(signed({ line: '' }))).toEqual(['project.missingCenterline'])
    // Six hundred points on one spot, and one of them on the moon.
    expect(reasons(signed({ line: 'A'.repeat(1_200) }))).toContain('validation.controlPoints')
    expect(reasons(signed({ line: `${'g'.repeat(7)}BA`.repeat(4) }))).not.toEqual([])
    expect(reasons(signed({ line: 'g'.repeat(9_000) }))).toEqual(['share.linkDamaged'])
    expect(reasons(signed({ line: 'AAA' }))).toEqual(['share.linkDamaged'])
    expect(reasons(signed({ line: '%%%<script>' }))).toEqual(['share.linkDamaged'])
    expect(reasons(signed({ turns: 'left' }))).toEqual(['share.linkDamaged'])
    expect(reasons('track=adria&power=1e9')).toContain('validation.power')
    expect(reasons('track=adria&margin=-1')).toContain('validation.safetyMargin')
    expect(reasons('track=adria&grip=lots')).toEqual(['project.invalidNumber'])
  })

  it('cannot bring in points that are not numbers', () => {
    const lap = lapOn(ownTrack(4, 15))
    for (const value of [NaN, Infinity, -Infinity]) {
      const centerline = lap.track.centerline.map((point) => ({ ...point }))
      centerline[2].y = value
      const fragment = lapFragment({ ...lap, track: { ...lap.track, centerline } })
      expect(fragment).toMatch(/&points=/)
      expect(reasons(fragment)).toEqual(['project.invalidNumber'])
    }
  })

  it('names nothing but the circuits and classes there are', () => {
    // Read as a key of an object, each of these finds something on it.
    for (const name of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', '', 'nürburgring']) {
      expect(reasons(`track=${encodeURIComponent(name)}`), name).toEqual(['share.linkUnknownName'])
      expect(reasons(`kart=${encodeURIComponent(name)}`), name).toEqual(['share.linkUnknownName'])
    }
  })

  it('is refused on its length before it is decoded', () => {
    expect(reasons(`line=${'A'.repeat(MAX_FRAGMENT_CHARS)}`)).toEqual(['share.linkTooLong'])
    expect(reasons(`points=${'A'.repeat(2_000_000)}`)).toEqual(['share.linkTooLong'])
  })

  it('survives anything at all after the #', () => {
    const random = randomFrom(5)
    const alphabet = 'track=line&points%+-_/.,;:<>"\'{}[]()\\^`|~ \u0000é🏁0123456789'
    for (let round = 0; round < 3_000; round += 1) {
      const length = Math.floor(random() * 60)
      const noise = Array.from(
        { length },
        () => [...alphabet][Math.floor(random() * [...alphabet].length)],
      ).join('')
      reasons(`${['', 'line=', 'points=', 'track='][round % 4]}${noise}`)
    }
  })
})

describe('a fragment that is not a lap', () => {
  it('is left alone', () => {
    for (const fragment of ['', '#', '#workspace', '#name=x', '#:~:text=track', '#racetrack=1'])
      expect(readLapFragment(fragment), fragment).toBeNull()
  })
})

describe('what the address bar says by itself', () => {
  it('names what was picked from a list, and nothing that was typed, driven or drawn', () => {
    expect(addressFragment(lapOn(PRESETS[DEFAULT_TRACK_KEY]))).toBe('')
    expect(addressFragment(lapOn(PRESETS.adria))).toBe('track=adria')
    expect(addressFragment(lapOn(PRESETS[DEFAULT_TRACK_KEY], toKartInput(KART_PRESETS.junior)))).toBe(
      'track=le-mans&kart=junior',
    )
    expect(addressFragment(lapOn(PRESETS.adria, { ...DEFAULT_KART, driverMassKg: 82 }))).toBe('')
    expect(addressFragment({ ...lapOn(PRESETS.adria), safetyMarginM: 0.3 })).toBe('')
    expect(addressFragment(lapOn(ownTrack(12, 2)))).toBe('')
  })
})
