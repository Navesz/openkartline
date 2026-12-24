import { describe, expect, it } from 'vitest'
import { cornerAt, lapCorners } from './corners'
import { closedModeRuns, pedalsAt } from './driveMode'
import { DEFAULT_KART, KART_PRESETS, PRESETS, toKartInput } from './presets'
import { simulateInBrowser } from './simulator'
import { stationCountFor } from './stations'
import type { DriveMode, LapSample } from './types'

/** A lap written as one letter per sample, with a speed for each. */
function lap(modes: string, speeds: number[]): LapSample[] {
  const names: Record<string, DriveMode> = { b: 'brake', c: 'coast', t: 'throttle' }
  return [...modes].map((letter, index) => {
    const position = { x: index, y: 0 }
    return {
      index,
      position,
      center: position,
      leftBoundary: position,
      rightBoundary: position,
      distanceM: index * 10,
      elapsedS: index,
      speedMps: speeds[index],
      throttle: 0,
      brake: 0,
      curvature: 0,
      mode: names[letter],
    }
  })
}

const summary = (samples: LapSample[]) =>
  lapCorners(samples).map((corner) => [
    corner.number,
    corner.brake?.distanceM ?? null,
    corner.apex.distanceM,
    corner.throttle?.distanceM ?? null,
  ])

const laps = Object.entries(PRESETS).flatMap(([key, track]) =>
  Object.entries({ default: DEFAULT_KART, senior: toKartInput(KART_PRESETS.senior) }).map(
    ([kartName, kart]) => ({
      name: `${key} with the ${kartName} kart`,
      result: () =>
        simulateInBrowser({
          track,
          kart,
          settings: { safetyMarginM: 0.15, sampleCount: stationCountFor(track) },
        }),
    }),
  ),
)

describe('the corners of a solved lap', () => {
  it.each(laps)('$name has one row for every braking zone drawn on the line', ({ result }) => {
    const { samples } = result()
    const zones = closedModeRuns(samples.map((sample) => sample.mode))
      .filter((run) => run.mode === 'brake')
      .map((run) => run.start)
      .sort((a, b) => a - b)
    const corners = lapCorners(samples)
    const listed = corners.flatMap((corner) => (corner.brake ? [corner.brake.sampleIndex] : []))

    expect(zones.length).toBeGreaterThan(2)
    expect(listed).toEqual(zones)
    expect(corners.map((corner) => corner.number)).toEqual(corners.map((_, index) => index + 1))
    for (const { brake, apex, throttle } of corners) {
      // The row has to read as one corner: arrive, slow down, leave.
      expect(brake!.speedMps).toBeGreaterThan(apex.speedMps)
      if (!throttle) continue
      expect(throttle.speedMps).toBeGreaterThanOrEqual(apex.speedMps)
      expect(samples[throttle.sampleIndex].mode).toBe('throttle')
    }
    // A corner has no throttle point for one reason: the kart brakes again first.
    const runs = closedModeRuns(samples.map((sample) => sample.mode)).filter((run) => run.mode !== 'coast')
    for (const { brake } of corners.filter((corner) => !corner.throttle)) {
      const at = runs.findIndex((run) => run.start === brake!.sampleIndex)
      expect(runs[(at + 1) % runs.length].mode).toBe('brake')
    }
  })

  it('lists all the braking zones of Adria, which used to show one', () => {
    const { samples } = simulateInBrowser({
      track: PRESETS.adria,
      kart: DEFAULT_KART,
      settings: { safetyMarginM: 0.15, sampleCount: stationCountFor(PRESETS.adria) },
    })
    expect(lapCorners(samples).filter((corner) => corner.brake).length).toBeGreaterThanOrEqual(9)
  })
})

describe('a kart held at its top speed', () => {
  it('has the throttle down, so the straight is not coasting and not a corner', () => {
    // An indoor rental tops out at 60 km/h and stays there for most of Volta
    // Redonda. The solver reports no throttle there, since there is no
    // acceleration left to ask for, and the map used to draw it as coasting.
    const kart = toKartInput(KART_PRESETS.rentalIndoor)
    const { samples } = simulateInBrowser({
      track: PRESETS.voltaRedonda,
      kart,
      settings: { safetyMarginM: 0.15, sampleCount: stationCountFor(PRESETS.voltaRedonda) },
    })
    const flatOut = samples.filter((sample) => sample.speedMps * 3.6 > kart.topSpeedKph - 0.1)
    expect(flatOut.length).toBeGreaterThan(50)
    expect(new Set(flatOut.map((sample) => sample.mode))).toEqual(new Set(['throttle', 'brake']))
    expect(lapCorners(samples).every((corner) => corner.brake && corner.throttle)).toBe(true)
  })

  it('still brakes, and still coasts below it', () => {
    expect(pedalsAt({ throttle: 0, brake: 0 }, 20, 20)).toEqual({ throttle: 1, brake: 0, mode: 'throttle' })
    expect(pedalsAt({ throttle: 0, brake: 0.6 }, 20, 20)).toEqual({ throttle: 0, brake: 0.6, mode: 'brake' })
    expect(pedalsAt({ throttle: 0, brake: 0.05 }, 18, 20)).toEqual({
      throttle: 0,
      brake: 0.05,
      mode: 'coast',
    })
    expect(pedalsAt({ throttle: 0.5, brake: 0 }, 18, 20).mode).toBe('throttle')
  })
})

describe('reading corners off the drive modes', () => {
  it('takes the slowest point between braking and throttle, throttle point included', () => {
    expect(summary(lap('ttbbbttt', [20, 22, 21, 17, 14, 12, 15, 18]))).toEqual([[1, 20, 50, 50]])
  })

  it('closes the lap: a corner across the line keeps its throttle point', () => {
    expect(summary(lap('btttttbb', [12, 14, 16, 18, 20, 22, 20, 15]))).toEqual([[1, 60, 0, 10]])
  })

  it('gives coasting its own row only when nobody brakes for that corner', () => {
    const lifted = lap('tttcctttbbccttt', [9, 9, 9, 8, 7, 8, 9, 9, 9, 6, 5, 4, 5, 6, 7])
    expect(summary(lifted)).toEqual([
      [1, null, 40, 50],
      [2, 80, 110, 120],
    ])
  })

  it('leaves the throttle point out when the kart brakes again first', () => {
    expect(summary(lap('ttbbccbbtt', [9, 9, 9, 8, 7, 7, 7, 5, 6, 8]))).toEqual([
      [1, 20, 40, null],
      [2, 60, 70, 80],
    ])
  })

  it('has no corners on a lap taken flat out', () => {
    expect(lapCorners(lap('tttt', [9, 9, 9, 9]))).toEqual([])
    expect(lapCorners([])).toEqual([])
  })

  it('finds the corner a sample is in, throttle point included', () => {
    const samples = lap('btttttbb', [12, 14, 16, 18, 20, 22, 20, 15])
    const corners = lapCorners(samples)
    const at = (index: number | null) => cornerAt(corners, index, samples.length)?.number ?? null
    expect([6, 7, 0, 1].map(at)).toEqual([1, 1, 1, 1])
    expect([2, 3, 5].map(at)).toEqual([null, null, null])
    expect(at(null)).toBeNull()

    // Two in a row with no throttle between them: each sample is in one.
    const twice = lap('ttbbccbbtt', [9, 9, 9, 8, 7, 7, 7, 5, 6, 8])
    const found = twice.map((_, index) => cornerAt(lapCorners(twice), index, twice.length)?.number ?? null)
    expect(found).toEqual([null, null, 1, 1, 1, 1, 2, 2, 2, null])
  })
})
