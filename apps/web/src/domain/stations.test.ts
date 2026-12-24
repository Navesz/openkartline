import { describe, expect, it } from 'vitest'
import { DEFAULT_KART, PRESETS } from './presets'
import { simulateInBrowser } from './simulator'
import { MIN_STATIONS, STATION_SPACING_M, stationCountFor } from './stations'
import { pathLength } from './geometry'
import { INPUT_LIMITS } from './validation'

const presets = Object.entries(PRESETS)

describe('how many stations a lap is solved with', () => {
  it('spaces them by distance on every shipped circuit, until the format has no more to give', () => {
    for (const [key, track] of presets) {
      const count = stationCountFor(track)
      const lengthM = pathLength(track.centerline)
      expect(count, key).toBeGreaterThanOrEqual(MIN_STATIONS)
      // Past 1500 m the format's 500 stations run out, and they open up to 3.3 m.
      if (count === INPUT_LIMITS.sampleCountMax) expect(lengthM / count, key).toBeLessThan(3.35)
      else expect(lengthM / count, key).toBeLessThanOrEqual(STATION_SPACING_M * 1.01)
    }
    // The long ones are where a fixed 200 fell short: 6.3 m apart on Adria.
    expect(stationCountFor(PRESETS.adria)).toBeGreaterThan(400)
  })

  it('stays inside what a project file and the engine accept', () => {
    const scaled = (factor: number) => ({
      ...PRESETS.adria,
      centerline: PRESETS.adria.centerline.map(({ x, y }) => ({ x: x * factor, y: y * factor })),
    })
    expect(stationCountFor(scaled(10))).toBe(INPUT_LIMITS.sampleCountMax)
    expect(stationCountFor(scaled(0.01))).toBe(MIN_STATIONS)
    expect(stationCountFor({ ...PRESETS.adria, centerline: [] })).toBe(MIN_STATIONS)
    expect(stationCountFor({ ...PRESETS.adria, centerline: [{ x: Number.NaN, y: 0 }] })).toBe(MIN_STATIONS)
    const broken = PRESETS.adria.centerline.map((point, index) => (index ? point : { x: Number.NaN, y: 0 }))
    expect(stationCountFor({ ...PRESETS.adria, centerline: broken })).toBe(MIN_STATIONS)
  })
})

describe('the lap time against the spacing', () => {
  /*
   * A bound on what is left, not a claim that the lap is exact. The oval is the
   * worst: it flips between two lines a third of a second apart. The setting
   * this replaced could move the same lap by a third of itself.
   */
  it.each(presets)(
    '%s moves by less than 2.5% when the stations are 15%% closer or further apart',
    (_key, track) => {
      const count = stationCountFor(track)
      const lapWith = (sampleCount: number) =>
        simulateInBrowser({ track, kart: DEFAULT_KART, settings: { safetyMarginM: 0.15, sampleCount } })
          .lapTimeS
      const lap = lapWith(count)
      for (const factor of [0.85, 1.15]) {
        const moved = Math.abs(lapWith(Math.round(count * factor)) - lap) / lap
        expect(moved).toBeLessThan(0.025)
      }
    },
    30_000,
  )
})
