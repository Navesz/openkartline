import { edgeGapM } from './edgeGap'
import { minimumBendingPath, type BendingDiagnostics } from './engine/minimumBending'
import { prepareTrackGeometry, type PreparedTrack } from './engine/prepareTrack'
import { KART_HALF_WIDTH_M } from './kartModel'
import { buildCanonicalTrackGeometry } from './trackGeometry'
import type { Point, ResultNote, SimulationSettings, TrackInput } from './types'

/** Default iterations of the minimum-bending optimizer, matching the engine schema. */
const DEFAULT_PATH_SMOOTHING_ITERATIONS = 20

/** Shortfall that still rounds to the margin on screen, in metres. */
const GAP_TOLERANCE_M = 0.005
/** Asked for on top of a shortfall, so the next attempt lands past the margin rather than on it. */
const GAP_OVERSHOOT_M = 0.01
/** The solver needs a corridor left between the two margins; the engine refuses a lap without one. */
const MIN_CORRIDOR_M = 0.06
const MAX_LINE_ATTEMPTS = 6

export interface PlannedLine {
  prepared: PreparedTrack
  path: Point[]
  diagnostics: BendingDiagnostics
  /** Margin the solver was given, half a kart included. At least what the user asked for. */
  engineMarginM: number
  /** What the finished line really leaves between the kart and the edge. */
  gapM: number | null
}

/**
 * Solve the racing line, and give the solver as much margin as it takes for the
 * finished line to keep the margin the user asked for.
 *
 * The solver holds a line's centre inside a smoothed corridor, at its stations.
 * Measured on the finished line, that lets the kart closer to the drawn edge
 * than the margin says on 30 of the 31 circuits listed on 2026-12-24, by 7 to
 * 76 cm. The solver itself is shared with the Python engine and stays as it is
 * (ADR 0005), so the correction is made to what it is asked: measure the gap,
 * add the shortfall to the margin, solve again. Two solves were enough for 25 of
 * them, and four for all.
 *
 * The line does not depend on the kart, only on the track and the margin, so
 * the last one is kept: typing a new power re-solves the speeds alone.
 */
export function planRacingLine(track: TrackInput, settings: SimulationSettings): PlannedLine {
  const question = [
    track.widthM,
    track.direction,
    settings.sampleCount,
    settings.safetyMarginM,
    settings.pathSmoothingIterations,
  ].join()
  const kept = lastLine.get(track.centerline)
  if (kept?.question === question) return kept.line
  const line = solveRacingLine(track, settings)
  lastLine.set(track.centerline, { question, line })
  return line
}

/** The last line solved for a centreline, dropped with the centreline itself. */
const lastLine = new WeakMap<Point[], { question: string; line: PlannedLine }>()

function solveRacingLine(track: TrackInput, settings: SimulationSettings): PlannedLine {
  const canonical = buildCanonicalTrackGeometry(track, settings.sampleCount)
  // The engine constrains the line's centre, so the margin it receives has to
  // include half a kart on top of the driver's own buffer — as in toApiRequest.
  const wantedMarginM = settings.safetyMarginM + KART_HALF_WIDTH_M
  const prepared = prepareTrackGeometry(canonical.left, canonical.right, track.direction, {
    sampleCount: settings.sampleCount,
    safetyMarginM: wantedMarginM,
  })
  const widestMarginM = (Math.min(...prepared.widths) - MIN_CORRIDOR_M) / 2
  const solve = (engineMarginM: number): PlannedLine => {
    const { path, diagnostics } = minimumBendingPath(prepared, {
      safetyMarginM: engineMarginM,
      iterations: settings.pathSmoothingIterations ?? DEFAULT_PATH_SMOOTHING_ITERATIONS,
    })
    return { prepared, path, diagnostics, engineMarginM, gapM: edgeGapM(path, track) }
  }

  let best = solve(wantedMarginM)
  let latest = best
  for (let attempt = 1; attempt < MAX_LINE_ATTEMPTS && latest.gapM !== null; attempt += 1) {
    const shortfallM = settings.safetyMarginM - latest.gapM
    if (shortfallM <= GAP_TOLERANCE_M) return latest
    const engineMarginM = Math.min(widestMarginM, latest.engineMarginM + shortfallM + GAP_OVERSHOOT_M)
    if (engineMarginM <= latest.engineMarginM) break
    latest = solve(engineMarginM)
    if (latest.gapM !== null && latest.gapM > best.gapM!) best = latest
  }
  return best
}

/**
 * Say so when the finished line is closer to the edge than the margin asks.
 *
 * Reported on the result rather than swallowed: the margin is the one number in
 * the app about not leaving the track.
 */
export function edgeGapNotes(gapM: number | null, safetyMarginM: number): ResultNote[] {
  if (gapM === null || safetyMarginM - gapM <= 2 * GAP_TOLERANCE_M) return []
  // Whole centimetres: a note is rendered in either language, and a decimal
  // point written here would stay a point in Portuguese.
  const centimetres = (metres: number) => Math.round(metres * 100)
  return gapM < 0
    ? [{ key: 'project.warningOverEdge', params: { overlap: centimetres(-gapM) } }]
    : [
        {
          key: 'project.warningEdgeGap',
          params: { gap: centimetres(gapM), margin: centimetres(safetyMarginM) },
        },
      ]
}
