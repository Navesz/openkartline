import { describe, expect, it } from 'vitest'
import { asGpx, drivenSession, logged, normalFrom, randomFrom, type LoggedPoint } from '../test/session'
import { catmullRomClosed, distance, normalAt, pathLength, resampleClosed, signedArea } from './geometry'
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

/** An imported centreline back where `logged` put the file it came from. */
function whereDriven({ centerline }: GpsTrack, points: LoggedPoint[]): Point[] {
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
  const lat = mean(points.map((point) => point.lat))
  const lon = mean(points.map((point) => point.lon))
  const cos = (degrees: number) => Math.cos((degrees * Math.PI) / 180)
  return centerline.map(({ x, y }) => ({
    x: x * (cos(20) / cos(lat)) + (lon + 30) * 111_320 * cos(20),
    y: y + (lat + 20) * 111_320,
  }))
}

/** How far the worst point of an outline is from a path. */
const farthestFrom = (path: Point[], outline: Point[]) =>
  Math.max(...outline.map((point) => Math.min(...path.map((other) => distance(point, other)))))

/** A session of points in metres, ten a second, with half a metre of error on each. */
function tenASecond(path: Point[], seed: number, startS = 0): LoggedPoint[] {
  const normal = normalFrom(seed)
  return path.map(({ x, y }, index) => logged(x + normal() * 0.5, y + normal() * 0.5, startS + index / 10))
}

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

  it('takes neither its shape nor its best time from a lap that went through the pits', () => {
    // One flying lap, and then in and out twice. A lap over a stop takes minutes
    // and leaves the track by 25 m, but is within 3% of the right length, and
    // here there are two of them to one that is good.
    const stints = [1, 0, 0].map((laps, index) =>
      drivenSession(PRESETS.genk, { laps, parkedS: 60, seed: index + 4 }),
    )
    let clockS = 0
    const session = stints.flatMap(({ points }) => {
      const stint = points.map((point) => ({ ...point, timeS: point.timeS - points[0].timeS + clockS }))
      clockS = stint.at(-1)!.timeS + 1
      return stint
    })
    const imported = gpsToTrack(session)
    expect(imported.laps).toBe(3)
    expect(Math.abs(imported.driven!.timeS - stints[0].lapTimeS)).toBeLessThan(0.4)
    expect(farthestFrom(stints[0].path, whereDriven(imported, session))).toBeLessThan(5)
  })

  it.each([
    [10, 1.5, 1],
    [25, 1.5, 1],
    [1, 2, 2],
  ])('keeps its shape at %i points a second with %f m of error on each', (hz, noiseM, driftM) => {
    // Read point by point, the first came in up to 5% too long, with the kart
    // over the edge, and the second as a lap that crossed itself.
    for (const key of ['genk', 'larkhall', 'voltaRedonda']) {
      const session = drivenSession(PRESETS[key], { laps: 5, hz, noiseM, driftM, seed: 7 })
      const imported = gpsToTrack(session.points)
      expect(imported.laps, key).toBe(5)
      expect(Math.abs(lengthOf(imported.centerline) / session.lengthM - 1), key).toBeLessThan(0.035)
      expect(farthestFrom(session.path, whereDriven(imported, session.points)), key).toBeLessThan(
        hz > 1 ? 3 : 6,
      )
      expect(solve(imported).edgeGapM, key).toBeGreaterThan(0.1)
    }
  })

  it('is drawn down the middle of its laps, not along any one of them', () => {
    // Four laps on the line, and one a car's length wide of it all the way round.
    const centre = centreOf('adria')
    const wide = centre.map((point, index) => {
      const left = normalAt(centre, index)
      return { x: point.x + left.x * 4, y: point.y + left.y * 4 }
    })
    const session = tenASecond([centre, wide, centre, centre, centre].flat(), 2)
    expect(farthestFrom(centre, whereDriven(gpsToTrack(session), session))).toBeLessThan(1.5)
  })

  it('gives an estimate that is quicker than the driver by as much as the app says', () => {
    // A driver at exactly the pace the app gives this kart here. What is left is
    // the import: the path driven is not the middle of the track. 7 s is what
    // the note beside the driven lap says, and 336 sessions came to 6.8.
    for (const key of ['speedsportz', 'leMans', 'newCastle', 'campillos', 'voltaRedonda'])
      for (const hz of [1, 10]) {
        const { points, lapTimeS } = drivenSession(PRESETS[key], { laps: 5, hz, seed: 2 })
        const quicker = lapTimeS - solve(gpsToTrack(points)).lapTimeS
        expect(quicker, `${key} at ${hz} Hz`).toBeGreaterThan(-0.5)
        expect(quicker, `${key} at ${hz} Hz`).toBeLessThan(7)
      }
  })

  it('is not cut at a hole in the recording', () => {
    // A lap up to a pause on the only straight, and another one after it. Cut
    // in the pause, where the road is straightest, each of them would have a
    // part of those five minutes in it, and no lap would be left to time.
    const straight = Array.from({ length: 80 }, (_, step) => ({ x: step * 1.5 - 60, y: 0 }))
    const arc = Array.from({ length: 280 }, (_, step) => {
      const angle = -Math.PI / 2 + Math.asin(0.6) + ((step + 0.5) / 280) * 2 * (Math.PI - Math.asin(0.6))
      return { x: 100 * Math.cos(angle), y: 80 + 100 * Math.sin(angle) }
    })
    const lap = [...straight, ...arc]
    const at = (path: Point[], startS: number) =>
      path.map(({ x, y }, index) => logged(x, y, startS + index / 10))
    const session = [
      ...at([...lap.slice(-1), ...lap, ...lap.slice(0, 20)], 0),
      ...at([...lap.slice(60), ...lap, ...lap.slice(0, 1)], 339),
    ]
    const { driven } = gpsToTrack(session)
    expect(Math.abs(driven!.timeS - lap.length / 10)).toBeLessThan(0.4)
  })

  it('has no step where a lap ends, when the receiver wandered in the meantime', () => {
    // Every lap is logged four metres further east than the one before, so each
    // of them ends four metres to one side of where it began.
    const centre = centreOf('voltaRedonda')
    const trace = [...centre, ...centre, ...centre, ...centre.slice(0, centre.length / 2)].map(
      ({ x, y }, index) => ({ x: x + (4 * index) / centre.length, y, timeS: null }),
    )
    const laps = splitLaps(trace)
    expect(laps).toHaveLength(3)
    for (const { points } of laps) {
      const heading = (from: number, to: number) => {
        const [a, b] = [points.at(from)!, points.at(to)!]
        return Math.atan2(b.y - a.y, b.x - a.x)
      }
      // Into the line, over it, and on. The lap is cut on a straight.
      for (const turn of [heading(-1, 1) - heading(-3, -1), heading(1, 3) - heading(-1, 1)])
        expect(Math.cos(turn)).toBeGreaterThan(0.97)
    }
  })

  it('is found where the road out and the road back are side by side', () => {
    // Two straights 8.5 m apart, one each way, with a loop at either end: from
    // most of the lap the kart is back in the same place long before it is round.
    const loop = (x: number, from: number) =>
      Array.from({ length: 24 }, (_, step) => {
        const angle = from - ((step + 1) * 2 * Math.PI * 0.86) / 25
        return { x: x + 9.5 * Math.cos(angle), y: 4.25 + 9.5 * Math.sin(angle) }
      })
    const straight = (y: number, back: boolean) =>
      Array.from({ length: 180 }, (_, step) => ({ x: back ? 270 - step * 1.5 : step * 1.5, y }))
    const lap = [
      ...straight(8.5, false),
      ...loop(278.5, Math.PI * 0.86),
      ...straight(0, true),
      ...loop(-8.5, -Math.PI * 0.14),
    ]
    const { laps, lengthM } = gpsToTrack(tenASecond([...lap, ...lap, ...lap.slice(0, lap.length / 2)], 6))
    expect(laps).toBe(2)
    expect(Math.abs(lengthM / pathLength(lap) - 1)).toBeLessThan(0.03)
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

  it('refuses laps that cross over themselves, and says what that can be', () => {
    // An eight, with one loop larger than the other: a bridge, or a receiver
    // that had lost its bearings. Either way no lap can be solved on it.
    const eight = Array.from({ length: 700 }, (_, index) => {
      const angle = (index * 2 * Math.PI) / 700
      const size = Math.cos(angle) > 0 ? 160 : 90
      return { x: size * Math.cos(angle), y: size * Math.sin(angle) * Math.cos(angle) }
    })
    expect(failure(tenASecond([eight, eight, eight].flat(), 8))).toBe('imports.lapCrosses')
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
