import { createEdgeGuard, edgeGapM, keepsMargin } from '../edgeGap'
import { pathChannels, periodicCubicSpline } from '../engine/prepareTrack'
import { solveSpeedProfile } from '../engine/speedProfile'
import { catmullRomClosed, pathLength, resampleClosed } from '../geometry'
import { FRICTION_EXPONENT, KART_HALF_WIDTH_M, kartEnvelope, type KartEnvelope } from '../kartModel'
import { buildCanonicalTrackGeometry } from '../trackGeometry'
import type { KartInput, Point, ResultNote, TrackInput } from '../types'
import { createLapClock } from './lapClock'
import { createSplineLine, wrapIndex, type LineGrid } from './splineLine'

/**
 * Looks for a line that is faster than the smooth baseline, by trying.
 *
 * The line is a row of whole numbers (`splineLine.ts`). The search moves a few
 * of them, asks the clock for the lap time (`lapClock.ts`), and keeps the move
 * when the lap is quicker and the kart stays clear of the edge. When no move
 * helps any more it accepts moves that lose a few milliseconds, which gets it
 * out of corners it is stuck in, and goes back to the best line it has seen.
 *
 * It finds a fast line, not the fastest: ADR 0007 has the measurements and what
 * they do not show. It runs in the browser only and has no Python counterpart,
 * so it is not part of the parity contract of ADR 0005.
 */
export const LAP_TIME_SEARCH = 'browser-lap-time-search-v1'

/**
 * Distance between control points, in metres. The first with which the line can
 * follow the middle of the road is used, and that is 10 m on every circuit in
 * the list. The others are for corners tighter than a kart track has.
 */
const KNOT_SPACINGS_M = [10, 7, 5, 3.5, 2.5]
/** Distance between the points a trial is timed at, in metres. */
const STATION_SPACING_M = 1
/**
 * Distance between the points a trial's clearance is checked at, in metres.
 * Where the edge comes to a point, a line passing it at 0.85 m can come 9 mm
 * closer between two of these than at them, which the cushion below covers.
 */
const GUARD_SPACING_M = 0.25
/** Kept on top of the margin while searching, so the finished line measures inside it. */
const GUARD_CUSHION_M = 0.01
/** Distance between the points a finished line is judged at, in metres. */
export const JUDGE_SPACING_M = 0.5
/** Distance between the points of the curve those are picked from, in metres. */
const CURVE_SPACING_M = 0.05
/** Past this length the spacings above open up. No kart track comes near it. */
const MAX_LENGTH_M = 5_000

/** How far a control point moves in one trial, in steps of 5 cm: from 1.6 m down to one step. */
const DESCENT = [32, 16, 8, 4, 2, 1]
/** Control points moved along with it on each side, tapering off. */
const REACHES = [4, 2, 1, 0]
/**
 * The second phase: how many seconds a kept move may lose, with which steps,
 * and how many times round the lap.
 */
const LOOSENING: { slackS: number; steps: number[] }[] = [
  { slackS: 0.004, steps: [4, 2] },
  { slackS: 0.002, steps: [4, 2] },
  { slackS: 0.001, steps: [4, 2, 1] },
  { slackS: 0.0003, steps: [2, 1] },
]
const LOOSE_ROUNDS = 2
const FINISH = [2, 1]
/** A move has to gain this much, in seconds. Below it, rounding could decide. */
const WORTH_KEEPING_S = 1e-4
/** Times round the lap with one step size before moving on regardless. */
const MAX_ROUNDS = 30
/**
 * Trials in one search. A count and not a time, so a slow phone gives the same
 * line as a fast computer. The longest circuits in the list settle at about half
 * of it.
 */
export const MAX_TRIALS = 150_000

export interface LapTimeSearchRequest {
  track: TrackInput
  kart: KartInput
  /** The driver's own buffer to the edge, on top of half a kart. */
  safetyMarginM: number
  /** The line to beat, from whichever engine solved it. */
  baseline: Point[]
}

/** The best line so far. `lapTimeS` is from the search's own clock; the judge has the last word. */
export interface SearchProgress {
  lapTimeS: number
  trials: number
  /** The line itself, worked out when asked for. */
  path(): Point[]
}

export interface LineScore {
  /** The line at `JUDGE_SPACING_M`, which is what the two numbers were measured on. */
  path: Point[]
  lapTimeS: number
  edgeGapM: number | null
}

export interface LapTimeSearchResult {
  solver: typeof LAP_TIME_SEARCH
  /** Whether the line found takes the place of the baseline. When not, `reason` says why. */
  accepted: boolean
  baseline: LineScore
  /** `null` when there was no line to start from. */
  found: LineScore | null
  reason: ResultNote | null
  /** The found line as whole steps of 5 cm to the left of the centreline. */
  offsets: number[]
  trials: number
  /** `settled` when no move helped any more, `budget` at `MAX_TRIALS`, `stopped` from outside. */
  ended: 'settled' | 'budget' | 'stopped'
}

export interface LapTimeSearch {
  readonly best: SearchProgress
  /** Try up to `trials` more moves. False when the search is over. */
  advance(trials: number): boolean
  /** Judge the best line so far against the baseline. */
  finish(): LapTimeSearchResult
}

/**
 * Lap time and clearance of a line, on points close enough together that
 * neither depends on where the solver happened to put its own.
 *
 * The curve goes through the line's points as they are. `resampleClosedSpline`
 * would first move them onto the straight chords between them, which on a
 * baseline with a point every 3 m is up to 20 cm in a hairpin, and changes its
 * lap by up to 0.8%.
 */
export function judgeLine(line: Point[], track: TrackInput, envelope: KartEnvelope): LineScore {
  const smooth = periodicCubicSpline(line, Math.ceil(pathLength(line) / CURVE_SPACING_M))
  const path = resampleClosed(smooth, stationsFor(pathLength(smooth), JUDGE_SPACING_M))
  const { curvature, segmentLengths } = pathChannels(path)
  const { lapTimeS } = solveSpeedProfile(curvature, segmentLengths, envelope, {
    frictionExponent: FRICTION_EXPONENT,
  })
  return { path, lapTimeS, edgeGapM: edgeGapM(path, track) }
}

const stationsFor = (lengthM: number, spacingM: number) =>
  Math.max(64, Math.ceil(Math.min(lengthM, MAX_LENGTH_M) / spacingM))

/** Share of a move that a control point `away` from the middle of it gets. */
const taper = (away: number, reach: number) => 1 - Math.abs(away) / (reach + 1)

const pointsOf = ({ x, y }: LineGrid): Point[] => Array.from(x, (value, index) => ({ x: value, y: y[index] }))

/**
 * The centreline as a spline line, with the grids it is timed and guarded on,
 * or `null` when even the middle of the road is too close to the edge.
 */
function startingLine(track: TrackInput, safetyMarginM: number, stationSpacingM: number) {
  const lengthM = pathLength(catmullRomClosed(track.centerline))
  for (const spacingM of KNOT_SPACINGS_M) {
    const knots = Math.max(12, Math.round(Math.min(lengthM, MAX_LENGTH_M) / spacingM))
    const line = createSplineLine(buildCanonicalTrackGeometry(track, knots).center)
    const timed = line.grid(stationsFor(lengthM, stationSpacingM))
    const guarded = line.grid(stationsFor(lengthM, GUARD_SPACING_M))
    line.place(timed, 0, timed.count)
    line.place(guarded, 0, guarded.count)
    const isClear = createEdgeGuard(
      track,
      pointsOf(guarded),
      safetyMarginM + KART_HALF_WIDTH_M + GUARD_CUSHION_M,
    )
    if (guarded.x.every((x, index) => isClear(index, x, guarded.y[index])))
      return { line, timed, guarded, isClear }
  }
  return null
}

/**
 * A search that is run a slice at a time, so that whoever runs it can draw,
 * listen, or stop in between. How the slices are cut does not change the line.
 */
export function createLapTimeSearch(
  { track, kart, safetyMarginM, baseline }: LapTimeSearchRequest,
  { onImprovement, stationSpacingM = STATION_SPACING_M }: LapTimeSearchOptions = {},
): LapTimeSearch {
  const envelope = kartEnvelope(kart)
  const start = startingLine(track, safetyMarginM, stationSpacingM)
  if (!start) {
    const baselineScore = judgeLine(baseline, track, envelope)
    return {
      best: { lapTimeS: Number.POSITIVE_INFINITY, trials: 0, path: () => baseline },
      advance: () => false,
      finish: () => ({
        solver: LAP_TIME_SEARCH,
        accepted: false,
        baseline: baselineScore,
        found: null,
        reason: { key: 'search.keptNoRoom' },
        offsets: [],
        trials: 0,
        ended: 'settled',
      }),
    }
  }

  const { line, timed, guarded, isClear } = start
  const { knots, offsets } = line
  const clock = createLapClock(timed.x, timed.y, envelope)
  let trials = 0
  let bestS = clock.lapTimeS
  let bestOffsets = offsets.slice()

  /** The points of a grid that hang on the control points from `first` to `last`. */
  const span = ({ count }: LineGrid, first: number, last: number): [from: number, length: number] => {
    const from = Math.ceil(((first - 2) * count) / knots)
    const to = Math.ceil(((last + 2) * count) / knots)
    return [wrapIndex(from, count), Math.min(count, to - from)]
  }

  const before = new Int32Array(2 * Math.max(...REACHES) + 1)

  /**
   * Move the control points around `middle`, to the left when `side` is 1 and to
   * the right when it is -1, and keep that if the lap loses less than `slackS`.
   */
  const tryMove = (middle: number, reach: number, steps: number, side: number, slackS: number): boolean => {
    trials += 1
    for (let away = -reach; away <= reach; away += 1) {
      const knot = wrapIndex(middle + away, knots)
      before[away + reach] = offsets[knot]
      line.setOffset(knot, offsets[knot] + side * Math.round(steps * taper(away, reach)))
    }
    const [from, length] = span(timed, middle - reach, middle + reach)
    line.place(timed, from, length)
    if (clock.tryMove(from, length) < clock.lapTimeS + slackS) {
      const [guardFrom, guardLength] = span(guarded, middle - reach, middle + reach)
      line.place(guarded, guardFrom, guardLength)
      let clear = true
      for (let step = 0, index = guardFrom; clear && step < guardLength; step += 1) {
        clear = isClear(index, guarded.x[index], guarded.y[index])
        index = index + 1 === guarded.count ? 0 : index + 1
      }
      if (clear) {
        clock.keep()
        return true
      }
    }
    clock.undo()
    for (let away = -reach; away <= reach; away += 1)
      line.setOffset(wrapIndex(middle + away, knots), before[away + reach])
    line.place(timed, from, length)
    return false
  }

  const progress = (): SearchProgress => {
    const lapTimeS = bestS
    const at = bestOffsets
    return {
      lapTimeS,
      trials,
      path: () => {
        const drawn = createSplineLine(line.centre)
        at.forEach((steps, knot) => drawn.setOffset(knot, steps))
        const grid = drawn.grid(timed.count)
        drawn.place(grid, 0, grid.count)
        return pointsOf(grid)
      },
    }
  }
  const noteBest = () => {
    if (clock.lapTimeS >= bestS) return
    bestS = clock.lapTimeS
    bestOffsets = offsets.slice()
    onImprovement?.(progress())
  }

  // Generators, so that the search can be left after any trial and gone on with.

  /** Round and round with each step size until no move is worth keeping. */
  function* descend(sizes: number[]) {
    for (const steps of sizes)
      for (let round = 0; round < MAX_ROUNDS; round += 1) {
        let kept = 0
        for (const reach of REACHES)
          for (let knot = 0; knot < knots; knot += 1)
            for (const side of [1, -1]) {
              const better = tryMove(knot, reach, steps, side, -WORTH_KEEPING_S)
              if (better) {
                kept += 1
                noteBest()
              }
              yield
              if (better) break
            }
        if (kept === 0) break
      }
  }
  /** Every move in turn, kept unless it loses too much, with less and less allowed. */
  function* loosen() {
    for (const { slackS, steps: sizes } of LOOSENING)
      for (let round = 0; round < LOOSE_ROUNDS; round += 1)
        for (const steps of sizes)
          for (const reach of REACHES)
            for (let knot = 0; knot < knots; knot += 1)
              for (const side of (round + knot) % 2 === 0 ? [-1, 1] : [1, -1]) {
                if (tryMove(knot, reach, steps, side, slackS)) noteBest()
                yield
              }
  }
  function* moves() {
    yield* descend(DESCENT)
    yield* loosen()
    // Back to the best line, and make the most of it.
    bestOffsets.forEach((steps, knot) => line.setOffset(knot, steps))
    line.place(timed, 0, timed.count)
    clock.tryMove(0, timed.count)
    clock.keep()
    yield* descend(FINISH)
  }

  const running = moves()
  let settled = false
  return {
    get best() {
      return progress()
    },
    advance(more) {
      for (let done = 0; done < more && !settled && trials < MAX_TRIALS; done += 1)
        settled = running.next().done === true
      return !settled && trials < MAX_TRIALS
    },
    finish() {
      const scores = {
        baseline: judgeLine(baseline, track, envelope),
        found: judgeLine(progress().path(), track, envelope),
      }
      const reason = whyNot(scores.found, scores.baseline, safetyMarginM)
      return {
        solver: LAP_TIME_SEARCH,
        accepted: reason === null,
        ...scores,
        reason,
        offsets: [...bestOffsets],
        trials,
        ended: settled ? 'settled' : trials >= MAX_TRIALS ? 'budget' : 'stopped',
      }
    },
  }
}

/** Why a line found by the search may not take the place of the baseline, if it may not. */
export function whyNot(found: LineScore, baseline: LineScore, safetyMarginM: number): ResultNote | null {
  if (!keepsMargin(found.edgeGapM, safetyMarginM)) return { key: 'search.keptEdge' }
  if (!(found.lapTimeS < baseline.lapTimeS)) return { key: 'search.keptNotFaster' }
  return null
}

export interface LapTimeSearchOptions {
  /** Called with each line that is faster than all before it. */
  onImprovement?: (progress: SearchProgress) => void
  /** Only for measuring how much the answer depends on it. */
  stationSpacingM?: number
}

/** Run a search to its end, or until `shouldStop` says so, and judge what it found. */
export function searchLapTime(
  request: LapTimeSearchRequest,
  { shouldStop, ...options }: LapTimeSearchOptions & { shouldStop?: () => boolean } = {},
): LapTimeSearchResult {
  const search = createLapTimeSearch(request, options)
  while (!shouldStop?.() && search.advance(1)) {
    // Everything happens in `advance`.
  }
  return search.finish()
}
