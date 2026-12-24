import { describe, expect, it } from 'vitest'
import { asGpx, drivenSession, logged, normalFrom, randomFrom, type LoggedPoint } from '../test/session'
import { catmullRomClosed, pathLength, resampleClosed, signedArea } from './geometry'
import { gpsToTrack, parseGpsFile, type GpsTrack } from './gpx'
import { DEFAULT_KART, PRESETS } from './presets'
import { splitLaps } from './sessionLaps'
import { simulateInBrowser } from './simulator'
import { stationCountFor } from './stations'
import type { Point, TrackInput } from './types'
import { validateSimulationInput } from './validation'

/** The centre of a shipped circuit every 1.6 m: a logger at 10 Hz and 58 km/h. */
function centreOf(key: string): Point[] {
  const smooth = catmullRomClosed(PRESETS[key].centerline, 20)
  return resampleClosed(smooth, Math.round(pathLength(smooth) / 1.6))
}

const lengthOf = (centerline: Point[]) => pathLength(catmullRomClosed(centerline))

/** The lap the app would show for an imported trace, or what is wrong with it. */
function solve({ centerline, direction }: GpsTrack) {
  const track: TrackInput = { name: 'Imported', widthM: 8, centerline, direction }
  const request = {
    track,
    kart: DEFAULT_KART,
    settings: { safetyMarginM: 0.15, sampleCount: stationCountFor(track) },
  }
  const errors = validateSimulationInput(track, DEFAULT_KART, request.settings).filter(
    (issue) => issue.level === 'error',
  )
  expect(errors).toEqual([])
  return simulateInBrowser(request)
}

describe('a session of several laps', () => {
  const cases = ['voltaRedonda', 'adria', 'casteloBranco', 'baltar', 'technical', 'hairpin'].flatMap((key) =>
    [3, 5, 8].map((laps) => [key, laps] as const),
  )

  it.each(cases)('comes in as one lap of %s out of %i', (key, laps) => {
    // Laid over each other with half a metre of error on every point, which is
    // what the whole-trace import refused: three laps as a centreline that
    // crosses itself, eight as a circuit longer than any for karts.
    const centre = centreOf(key)
    const normal = normalFrom(laps * 7)
    const trace = Array.from({ length: laps }, () => centre)
      .flat()
      .map(({ x, y }, index) => logged(x + normal() * 0.5, y + normal() * 0.5, index / 10))
    const imported = gpsToTrack(trace)

    const trueM = lengthOf(PRESETS[key].centerline)
    expect(Math.abs(lengthOf(imported.centerline) / trueM - 1)).toBeLessThan(0.02)
    expect(Math.abs(imported.lengthM / trueM - 1)).toBeLessThan(0.02)
    expect(imported.direction).toBe(signedArea(centre) > 0 ? 'counterclockwise' : 'clockwise')
    // The laps are counted at a line on a straight, and the file starts and
    // ends elsewhere on the lap, so the first and the last can be cut short.
    expect(imported.laps).toBeGreaterThanOrEqual(laps - 1)
    expect(imported.laps).toBeLessThanOrEqual(laps)

    const lap = solve(imported)
    expect(lap.solver).toBe('browser-minimum-bending-v1')
    expect(lap.edgeGapM).toBeGreaterThan(0.1)
  })

  it.each([1, 5, 10, 25])('is timed line to line at %i points a second, from the pits to the pits', (hz) => {
    for (const key of ['voltaRedonda', 'adria']) {
      const { points, lapTimeS, lengthM } = drivenSession(PRESETS[key], { laps: 5, hz, seed: hz })
      const { laps, driven, centerline } = parseGpsFile('session.gpx', asGpx(points))
      expect(laps).toBe(5)
      expect(driven!.laps).toBe(5)
      expect(Math.abs(driven!.timeS - lapTimeS)).toBeLessThan(0.4)
      // A point every 15 m cuts the corners a little, so not the 2% of the test above.
      expect(Math.abs(lengthOf(centerline) / lengthM - 1)).toBeLessThan(0.03)
    }
  })

  it('is found after ten minutes parked in the pits with the logger running', () => {
    const { points, lapTimeS } = drivenSession(PRESETS.voltaRedonda, { laps: 3, parkedS: 600, driftM: 2 })
    const { laps, driven } = gpsToTrack(points)
    expect(laps).toBe(3)
    expect(Math.abs(driven!.timeS - lapTimeS)).toBeLessThan(0.4)
  })

  it('takes neither its shape nor its best time from the lap that went through the pits', () => {
    // Two stints with a stop between them: the in-lap and the out-lap make one
    // lap of nearly the right length, and minutes long.
    const first = drivenSession(PRESETS.baltar, { laps: 2, parkedS: 60, seed: 4 })
    const second = drivenSession(PRESETS.baltar, { laps: 2, parkedS: 60, seed: 5 })
    const later = first.points.at(-1)!.timeS + 1 - second.points[0].timeS
    const session = [
      ...first.points,
      ...second.points.map((point) => ({ ...point, timeS: point.timeS + later })),
    ]
    const imported = gpsToTrack(session)
    expect(imported.laps).toBeGreaterThanOrEqual(4)
    expect(Math.abs(imported.driven!.timeS - first.lapTimeS)).toBeLessThan(0.4)
    expect(Math.abs(lengthOf(imported.centerline) / first.lengthM - 1)).toBeLessThan(0.02)
  })

  it('has no driven time when the file has none, or not for every point', () => {
    const { points } = drivenSession(PRESETS.voltaRedonda, { laps: 3 })
    expect(parseGpsFile('session.gpx', asGpx(points, { times: false }))).toMatchObject({
      laps: 3,
      driven: null,
    })
    const partly = points.map(({ lat, lon, timeS }, index) =>
      index % 2 ? { lat, lon } : { lat, lon, timeS },
    )
    expect(gpsToTrack(partly)).toMatchObject({ laps: 3, driven: null })
  })

  it('reads the same laps out of a CSV', () => {
    const { points } = drivenSession(PRESETS.voltaRedonda, { laps: 3 })
    const csv = ['lat,lon', ...points.map(({ lat, lon }) => `${lat.toFixed(7)},${lon.toFixed(7)}`)].join('\n')
    expect(parseGpsFile('session.csv', csv)).toMatchObject({ laps: 3, driven: null })
  })
})

describe('a file with one lap in it', () => {
  it('has its overlap trimmed, when it runs a little past its own start', () => {
    const centre = centreOf('voltaRedonda')
    const normal = normalFrom(3)
    const trace = [...centre, ...centre.slice(0, 80)].map(({ x, y }, index) =>
      logged(x + normal() * 0.5, y + normal() * 0.5, index / 10),
    )
    const imported = gpsToTrack(trace)
    expect(imported.laps).toBe(1)
    expect(
      Math.abs(lengthOf(imported.centerline) / lengthOf(PRESETS.voltaRedonda.centerline) - 1),
    ).toBeLessThan(0.02)
    solve(imported)
  })

  it('is left whole when it was cut by hand', () => {
    for (const key of Object.keys(PRESETS))
      expect(splitLaps(centreOf(key).map((point) => ({ ...point, timeS: null }))), key).toEqual([])
  })

  it('is timed from its first point to its last, and over the gap between them', () => {
    const centre = centreOf('voltaRedonda')
    // The last point is one step short of the first, at ten points a second.
    const imported = gpsToTrack(centre.map(({ x, y }, index) => logged(x, y, index / 10)))
    expect(imported.driven!.laps).toBe(1)
    expect(imported.driven!.timeS).toBeCloseTo(centre.length / 10, 1)

    // Half a straight missing is more than that can stand in for.
    const short = gpsToTrack(centre.slice(0, -30).map(({ x, y }, index) => logged(x, y, index / 10)))
    expect(short).toMatchObject({ laps: 1, driven: null })
  })

  it('is not taken for two when its road runs beside itself in the same direction', () => {
    // Two rounds of a spiral 7 m apart, then out and back round to the start:
    // for a third of the lap the kart is where it was, going the same way.
    const spiral = Array.from({ length: 420 }, (_, index) => {
      const angle = index * 0.03
      const grown = (angle / (2 * Math.PI)) * 7
      return { x: (60 + grown) * Math.cos(angle), y: (40 + grown) * Math.sin(angle), timeS: null }
    })
    expect(splitLaps(spiral)).toEqual([])
  })
})

describe('a file with no lap in it', () => {
  const failure = (points: LoggedPoint[]) => {
    try {
      gpsToTrack(points)
    } catch (error) {
      return (error as Error).message
    }
    return 'imported'
  }
  const normal = normalFrom(11)
  const near = (x: number, y: number, index: number) => logged(x + normal() * 0.5, y + normal() * 0.5, index)

  it('says so for a drive down the pit lane, one way or there and back', () => {
    const oneWay = Array.from({ length: 120 }, (_, index) => near(index * 1.5, 0, index))
    expect(failure(oneWay)).toBe('imports.noFullLap')
    const back = Array.from({ length: 240 }, (_, index) =>
      near((index < 120 ? index : 239 - index) * 1.5, index < 120 ? 0 : 4, index),
    )
    expect(failure(back)).toBe('imports.noLoop')
  })

  it('says so for a kart that never left its stand', () => {
    const parked = Array.from({ length: 5_000 }, (_, index) => near(normal() * 1.5, normal() * 1.5, index))
    expect(failure(parked)).toBe('imports.noLoop')
  })

  it('says there seem to be several laps when they do not lie over each other', () => {
    // Thirty metres further off every lap: a receiver nobody could cut laps from.
    const centre = centreOf('voltaRedonda')
    const adrift = [0, 1, 2, 3].flatMap((lap) =>
      centre.map(({ x, y }, index) => near(x + lap * 23, y + lap * 19, index)),
    )
    expect(failure(adrift)).toBe('imports.severalLaps')
  })

  it('answers for fifty thousand points anywhere, quickly', () => {
    const random = randomFrom(9)
    for (const spreadM of [10, 400, 1e6]) {
      const anywhere = Array.from({ length: 50_000 }, () => logged(random() * spreadM, random() * spreadM, 0))
      const started = performance.now()
      expect(failure(anywhere)).toMatch(/^imports\./)
      // 0.5 s at most where it was written; comparing every pair takes minutes.
      expect(performance.now() - started).toBeLessThan(10_000)
    }
  })
})
