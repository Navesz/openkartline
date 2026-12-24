import { closedModeRuns } from './driveMode'
import type { LapSample } from './types'

/** A place on the lap: where it is and how fast the kart is there. */
export interface LapPoint {
  sampleIndex: number
  /** Distance from the start line along the racing line, in metres. */
  distanceM: number
  speedMps: number
}

/**
 * One row of the braking table: everything a driver does for one corner.
 *
 * "Corner" is what the lap says, not what the map shows. A bend taken flat out
 * is not one, and two bends joined by a single braking zone are one.
 */
export interface LapCorner {
  /** Position in the lap, counted from the start line, starting at 1. */
  number: number
  /** Where the brakes go on, or `null` where lifting off is enough. */
  brake: LapPoint | null
  /** The slowest point of the corner. */
  apex: LapPoint
  /** Where the throttle goes back on, or `null` if the next braking comes first. */
  throttle: LapPoint | null
  /** First sample of the corner, and how many it spans up to the throttle point. */
  startIndex: number
  sampleSpan: number
}

/**
 * The corners of a lap, read off the drive modes that colour the line.
 *
 * Every braking zone on the map gives exactly one row, because both come from
 * `sample.mode`. The table used to come from the solver's own markers, which
 * are taken before the modes are stabilised, then cut to twelve events of any
 * kind, then cut again to ten: Adria showed one of its nine braking points.
 */
export function lapCorners(samples: LapSample[]): LapCorner[] {
  const count = samples.length
  const runs = closedModeRuns(samples.map((sample) => sample.mode))
  if (runs.length < 2) return []
  const pointAt = (index: number): LapPoint => {
    const sample = samples[index % count]
    return { sampleIndex: index % count, distanceM: sample.distanceM, speedMps: sample.speedMps }
  }

  const corners: Omit<LapCorner, 'number'>[] = []
  runs.forEach((run, position) => {
    const previous = runs[(position - 1 + runs.length) % runs.length]
    const next = runs[(position + 1) % runs.length]
    // Coasting is its own corner only when it stands alone between two spells of
    // throttle. Next to a braking zone it belongs to that zone.
    const liftOnly = run.mode === 'coast' && previous.mode === 'throttle' && next.mode === 'throttle'
    if (run.mode !== 'brake' && !liftOnly) return

    let sampleSpan = run.length
    let after = next
    if (after.mode === 'coast') {
      sampleSpan += after.length
      after = runs[(position + 2) % runs.length]
    }
    const throttle = after.mode === 'throttle' ? pointAt(run.start + sampleSpan) : null

    // Up to and including the throttle point: the kart is slowest right where
    // it stops slowing down, and that is often the sample the throttle opens on.
    let apex = run.start
    for (let step = 1; step <= sampleSpan; step += 1) {
      const index = (run.start + step) % count
      if (samples[index].speedMps < samples[apex].speedMps) apex = index
    }
    corners.push({
      brake: run.mode === 'brake' ? pointAt(run.start) : null,
      apex: pointAt(apex),
      throttle,
      startIndex: run.start,
      sampleSpan,
    })
  })
  return corners
    .sort((a, b) => a.startIndex - b.startIndex)
    .map((corner, index) => ({ number: index + 1, ...corner }))
}

/**
 * The corner a sample falls in, from its braking point to its throttle point,
 * or `null` between corners.
 */
export function cornerAt(
  corners: LapCorner[],
  sampleIndex: number | null,
  sampleCount: number,
): LapCorner | null {
  if (sampleIndex === null || sampleCount <= 0) return null
  return (
    corners.find(({ startIndex, sampleSpan, throttle }) => {
      const into = (sampleIndex - startIndex + sampleCount) % sampleCount
      // Without a throttle point, the sample after the corner opens the next one.
      return throttle ? into <= sampleSpan : into < sampleSpan
    }) ?? null
  )
}
