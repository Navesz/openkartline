import { describe, expect, it } from 'vitest'
import { kartEnvelope } from '../kartModel'
import { planRacingLine } from '../plannedLine'
import { DEFAULT_KART, DEFAULT_MARGIN_M, PRESETS } from '../presets'
import { stationCountFor } from '../stations'
import type { KartInput, TrackInput } from '../types'
import {
  createLapTimeSearch,
  judgeLine,
  LAP_TIME_SEARCH,
  MAX_TRIALS,
  searchLapTime,
  whyNot,
  type LapTimeSearchRequest,
  type SearchProgress,
} from './lapTimeSearch'

const requestFor = (track: TrackInput, kart: KartInput = DEFAULT_KART): LapTimeSearchRequest => ({
  track,
  kart,
  safetyMarginM: DEFAULT_MARGIN_M,
  baseline: planRacingLine(track, {
    safetyMarginM: DEFAULT_MARGIN_M,
    sampleCount: stationCountFor(track),
  }).path,
})

const aurora = requestFor(PRESETS.technical)

describe('what a search tells whoever is watching', () => {
  const seen: SearchProgress[] = []
  const result = searchLapTime(aurora, { onImprovement: (progress) => seen.push(progress) })

  it('is every faster line, in the order they were found', () => {
    expect(seen.length).toBeGreaterThan(50)
    for (let index = 1; index < seen.length; index += 1) {
      expect(seen[index].lapTimeS).toBeLessThan(seen[index - 1].lapTimeS)
      expect(seen[index].trials).toBeGreaterThan(seen[index - 1].trials)
    }
    expect(result.trials).toBeGreaterThanOrEqual(seen.at(-1)!.trials)
  })

  it('can be drawn at any time, also after the search has moved on', () => {
    const envelope = kartEnvelope(DEFAULT_KART)
    for (const progress of [seen[0], seen[40], seen.at(-1)!]) {
      // Its own clock runs on points 1 m apart, the judge on points half as far.
      expect(judgeLine(progress.path(), aurora.track, envelope).lapTimeS).toBeCloseTo(progress.lapTimeS, 1)
    }
  })

  it('ends in the line that is judged', () => {
    expect(judgeLine(seen.at(-1)!.path(), aurora.track, kartEnvelope(DEFAULT_KART))).toEqual(result.found)
    expect(result).toMatchObject({ solver: LAP_TIME_SEARCH, accepted: true, reason: null, ended: 'settled' })
  })
})

describe('the same input', () => {
  const offsets = searchLapTime(aurora).offsets

  it('gives the same line, however the work is sliced', () => {
    const sliced = createLapTimeSearch(aurora)
    let slice = 1
    while (sliced.advance(slice)) slice = (slice * 7) % 1009
    expect(sliced.finish().offsets).toEqual(offsets)
  })

  it('gives the line written down here, which another computer worked out', () => {
    // CI runs this on another system than the one it was written on. When the
    // search itself is changed the line changes, and this is to be replaced.
    expect(offsets.join(' ')).toBe(
      '-82 -9 13 90 -3 -92 38 53 31 18 -87 2 55 52 63 51 -44 -69 -55 -67 -45 -47 -38 -50 -64 -63 -60 -55 -57 -63 -64 -47 -47',
    )
  })

  it.each(['technical', 'voltaRedonda', 'foz'])(
    'gives the same line for %s when every number is off in its last digits',
    (key) => {
      // Math.hypot and the power operator are allowed to differ in the last
      // digit between browsers. This is a thousand times more than that.
      const track = PRESETS[key === 'foz' ? 'fozDoIguacu' : key]
      const request = requestFor(track)
      const noise = (index: number) => 1 + 1e-13 * Math.sin(index * 12.9898)
      const shaken = searchLapTime({
        ...request,
        kart: { ...request.kart, gripCoefficient: request.kart.gripCoefficient * (1 + 1e-13) },
        track: {
          ...track,
          centerline: track.centerline.map(({ x, y }, index) => ({
            x: x * noise(index),
            y: y * noise(index + 0.5),
          })),
        },
      })
      const plain = searchLapTime(request)
      expect(shaken.offsets).toEqual(plain.offsets)
      expect(shaken.trials).toBe(plain.trials)
    },
    60_000,
  )
})

describe('a search that does not run to its end', () => {
  it('can be stopped, and still answers with a line it has judged', () => {
    let asked = 0
    const stopped = searchLapTime(aurora, { shouldStop: () => (asked += 1) > 2000 })
    expect(stopped.ended).toBe('stopped')
    expect(stopped.trials).toBe(2000)
    expect(stopped.found!.lapTimeS).toBeLessThan(stopped.baseline.lapTimeS)
    expect(stopped.accepted).toBe(true)
  })

  it('keeps the baseline when it is stopped before it has beaten it', () => {
    const stopped = searchLapTime(aurora, { shouldStop: () => true })
    expect(stopped).toMatchObject({
      trials: 0,
      ended: 'stopped',
      accepted: false,
      reason: { key: 'search.keptNotFaster' },
    })
  })

  it('stops at a number of trials, not at a time', () => {
    // Four times the longest circuit there is, to have more to do than allowed.
    const { track } = requestFor(PRESETS.zuera)
    const huge = {
      ...track,
      centerline: track.centerline.map(({ x, y }) => ({ x: 4 * x, y: 4 * y })),
    }
    const result = searchLapTime(requestFor(huge))
    expect(result.trials).toBe(MAX_TRIALS)
    expect(result.ended).toBe('budget')
    expect(result.accepted).toBe(true)
  }, 120_000)
})

describe('a line that may not take the place of the baseline', () => {
  const { baseline, found } = searchLapTime(aurora, { shouldStop: stopAfter(3000) })

  it('is one that is not faster', () => {
    // The found line is the one to beat here, so there is nothing left to find.
    const again = searchLapTime({ ...aurora, baseline: found!.path }, { shouldStop: stopAfter(2000) })
    expect(again.accepted).toBe(false)
    expect(again.reason).toEqual({ key: 'search.keptNotFaster' })
    expect(whyNot({ ...found!, lapTimeS: baseline.lapTimeS }, baseline, 0.15)).toEqual({
      key: 'search.keptNotFaster',
    })
    expect(whyNot({ ...found!, lapTimeS: Number.NaN }, baseline, 0.15)).toEqual({
      key: 'search.keptNotFaster',
    })
  })

  it('is one that is faster but too close to the edge', () => {
    expect(whyNot({ ...found!, edgeGapM: 0.14 }, baseline, 0.15)).toEqual({ key: 'search.keptEdge' })
    expect(whyNot({ ...found!, edgeGapM: null }, baseline, 0.15)).toEqual({ key: 'search.keptEdge' })
    expect(whyNot(found!, baseline, 0.15)).toBeNull()
  })

  it('is any line on a track with no room for the margin', () => {
    // Folds back on itself with less room than half a road on the inside.
    const tooTight: TrackInput = {
      name: 'Too tight',
      direction: 'counterclockwise',
      widthM: 9,
      centerline: [
        { x: 0, y: 0 },
        { x: 60, y: 0 },
        { x: 63, y: 3 },
        { x: 60, y: 6 },
        { x: 0, y: 6 },
        { x: -3, y: 3 },
      ],
    }
    const request = requestFor(tooTight)
    const search = createLapTimeSearch(request)
    expect(search.advance(1000)).toBe(false)
    expect(search.best.path()).toBe(request.baseline)
    expect(search.finish()).toMatchObject({
      accepted: false,
      found: null,
      trials: 0,
      reason: { key: 'search.keptNoRoom' },
    })
  })
})

function stopAfter(trials: number) {
  let asked = 0
  return () => (asked += 1) > trials
}
