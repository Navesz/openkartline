import { catmullRomClosed, pathLength } from './geometry'
import type { TrackInput } from './types'
import { INPUT_LIMITS } from './validation'

/** Distance between two solver stations along the track, in metres. */
export const STATION_SPACING_M = 3

/**
 * Fewest stations a lap is solved with. It takes over below 480 m, where the
 * corners are tight enough for a 3 m chord to cut them: those circuits get
 * stations closer together, never further apart.
 */
export const MIN_STATIONS = 160

/**
 * How many stations to solve a track with.
 *
 * This used to be a field called "Samples", from 64 to 500, and moving it across
 * that range moved the lap time by 6% to 37% on the shipped circuits: the solver
 * stops at an iteration limit (ADR 0005), so where it stops depends on how
 * finely the track is cut. Spacing the stations by distance gives a track one
 * answer, and lets the answers for two tracks be compared.
 *
 * It does not make the number exact. `stations.test.ts` holds how far the lap
 * still moves when this spacing is varied.
 */
export function stationCountFor(track: TrackInput): number {
  const lengthM = track.centerline.length < 4 ? 0 : pathLength(catmullRomClosed(track.centerline))
  if (!Number.isFinite(lengthM)) return MIN_STATIONS
  return Math.min(
    INPUT_LIMITS.sampleCountMax,
    Math.max(MIN_STATIONS, Math.round(lengthM / STATION_SPACING_M)),
  )
}
