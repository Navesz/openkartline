import { describe, expect, it } from 'vitest'
import { edgeGapM } from '../edgeGap'
import { pathChannels, resampleClosedSpline } from '../engine/prepareTrack'
import { solveSpeedProfile } from '../engine/speedProfile'
import { pathLength } from '../geometry'
import { FRICTION_EXPONENT, kartEnvelope, WHEELBASE_M } from '../kartModel'
import { planRacingLine } from '../plannedLine'
import { DEFAULT_KART, DEFAULT_MARGIN_M, KART_PRESETS, PRESETS, toKartInput } from '../presets'
import { stationCountFor } from '../stations'
import type { KartInput, Point } from '../types'
import { JUDGE_SPACING_M, searchLapTime } from './lapTimeSearch'

const karts: [string, KartInput][] = [
  ['the kart the app opens with', DEFAULT_KART],
  ['a senior kart', toKartInput(KART_PRESETS.senior)],
]

const solve = (path: Point[], kart: KartInput) => {
  const { curvature, segmentLengths } = pathChannels(path)
  const profile = solveSpeedProfile(curvature, segmentLengths, kartEnvelope(kart), {
    frictionExponent: FRICTION_EXPONENT,
  })
  return { curvature, segmentLengths, ...profile }
}

/** How fast the front wheels have to turn to follow the line, at worst, in degrees a second. */
function fastestSteering(path: Point[], kart: KartInput) {
  const { curvature, segmentLengths, speed } = solve(path, kart)
  let fastest = 0
  for (let index = 0; index < path.length; index += 1) {
    const next = (index + 1) % path.length
    const after = (index + 2) % path.length
    const change = Math.abs(curvature[after] - curvature[index])
    const rate = (change / (segmentLengths[index] + segmentLengths[next])) * speed[next]
    fastest = Math.max(fastest, (rate * WHEELBASE_M * 180) / Math.PI)
  }
  return fastest
}

describe.each(karts)('with %s', (_name, kart) => {
  it.each(Object.entries(PRESETS))(
    '%s has a faster line than the baseline, inside the margin, that can be steered',
    (_key, track) => {
      const baseline = planRacingLine(track, {
        safetyMarginM: DEFAULT_MARGIN_M,
        sampleCount: stationCountFor(track),
      }).path
      const result = searchLapTime({ track, kart, safetyMarginM: DEFAULT_MARGIN_M, baseline })
      const found = result.found!

      expect(result.reason).toBeNull()
      expect(result.accepted).toBe(true)
      expect(result.ended).toBe('settled')
      // Every gain measured was over 6%. Under 5% something has changed.
      expect(found.lapTimeS).toBeLessThan(result.baseline.lapTimeS * 0.95)
      expect(pathLength(found.path) / found.path.length).toBeLessThanOrEqual(JUDGE_SPACING_M)

      // The judge interpolates the baseline its own way. Asked the way the rest
      // of the app resamples a line, the answer has to be the same.
      const resampled = (path: Point[]) =>
        solve(resampleClosedSpline(path, Math.round(pathLength(path) / JUDGE_SPACING_M)), kart).lapTimeS
      expect(resampled(found.path)).toBeLessThan(resampled(baseline) * 0.95)

      // The promise the app makes about the baseline, measured as it is there.
      expect(edgeGapM(found.path, track)).toBeGreaterThanOrEqual(DEFAULT_MARGIN_M - 0.005)

      // A driver turns the wheel at several times this without trying.
      expect(fastestSteering(found.path, kart)).toBeLessThan(25)
      // Control points 10 m apart are what keeps the line smooth.
      expect(pathLength(track.centerline) / result.offsets.length).toBeGreaterThan(9)
    },
    60_000,
  )
})
