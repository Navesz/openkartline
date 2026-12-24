import { pedalsAt, stabiliseDriveModes } from './driveMode'
import { edgeGapM } from './edgeGap'
import { curvatureAt, distance, normalAt, pathLength } from './geometry'
import {
  brakeAccelMps2,
  driveAccelMps2,
  FRICTION_EXPONENT,
  KART_HALF_WIDTH_M,
  kartEnvelope,
} from './kartModel'
import { pathChannels } from './engine/prepareTrack'
import { solveSpeedProfile } from './engine/speedProfile'
import { edgeGapNotes, planRacingLine } from './plannedLine'
import { racingLineOffsets } from './racingLine'
import { buildCanonicalTrackGeometry } from './trackGeometry'
import type { KartInput, LapSample, ResultNote, SimulationRequest, SimulationResult } from './types'

export function availableDriveAcceleration(
  speedMps: number,
  lateralAccelerationMps2: number,
  kart: KartInput,
): number {
  return driveAccelMps2(speedMps, lateralAccelerationMps2, kartEnvelope(kart))
}

export function availableBrakingAcceleration(
  lateralAccelerationMps2: number,
  kart: KartInput,
  speedMps = 0,
): number {
  return brakeAccelMps2(speedMps, lateralAccelerationMps2, kartEnvelope(kart))
}

/**
 * Browser pipeline equivalent to the Python engine: the same corridor
 * preparation, the same minimum-bending line optimizer, and the same iterative
 * speed-profile solver, ported module by module under `domain/engine/`.
 *
 * The input corridor is exactly the one `toApiRequest` would send to the local
 * API, so the demo and the engine solve identical geometry; the parity gate in
 * `engine/engineParity.test.ts` holds the two implementations together.
 */
function simulateWithMinimumBending(request: SimulationRequest): SimulationResult {
  const { track, kart, settings } = request
  const { prepared, path, diagnostics, gapM } = planRacingLine(track, settings)
  const { station, segmentLengths, heading, curvature } = pathChannels(path)
  const envelope = kartEnvelope(kart)
  const profile = solveSpeedProfile(curvature, segmentLengths, envelope, {
    frictionExponent: FRICTION_EXPONENT,
  })

  const samples: LapSample[] = path.map((position, index) => ({
    index,
    position,
    center: prepared.center[index],
    leftBoundary: prepared.left[index],
    rightBoundary: prepared.right[index],
    distanceM: station[index],
    elapsedS: profile.elapsed[index],
    speedMps: profile.speed[index],
    ...pedalsAt(
      { throttle: profile.throttle[index], brake: profile.brake[index] },
      profile.speed[index],
      envelope.topSpeedMps,
    ),
    curvature: curvature[index],
    headingRad: heading[index],
    longitudinalAccelMps2: profile.longitudinalAccel[index],
    lateralAccelMps2: profile.lateralAccel[index],
    frictionUtilization: profile.frictionUtilization[index],
  }))
  const stableModes = stabiliseDriveModes(samples.map((sample) => sample.mode))
  stableModes.forEach((mode, index) => {
    samples[index].mode = mode
  })

  const warnings: ResultNote[] = [
    { key: 'project.warningMvpEstimate' },
    ...(track.widthM < 5 ? [{ key: 'project.warningNarrowTrack' } as const] : []),
    ...(diagnostics.converged ? [] : [{ key: 'project.warningNotConverged' } as const]),
    ...edgeGapNotes(gapM, settings.safetyMarginM),
  ]
  return {
    source: 'browser',
    solver: 'browser-minimum-bending-v1',
    lapTimeS: profile.lapTimeS,
    trackLengthM: segmentLengths.reduce((sum, length) => sum + length, 0),
    maxSpeedMps: Math.max(...profile.speed),
    minSpeedMps: Math.min(...profile.speed),
    edgeGapM: gapM,
    samples,
    warnings,
  }
}

/**
 * Original anchor-heuristic browser solver, kept as the defensive fallback: if
 * the ported engine ever rejects a corridor the editor itself accepted, the
 * demo still answers with a driveable baseline instead of an error screen.
 */
function simulateWithAnchorHeuristic(request: SimulationRequest): SimulationResult {
  const { track, kart, settings } = request
  const canonical = buildCanonicalTrackGeometry(track, settings.sampleCount)
  const center = canonical.center
  // The line is the kart's centre, so half a kart never fits outside the edge.
  const halfUsableWidth = Math.max(0, track.widthM / 2 - KART_HALF_WIDTH_M - settings.safetyMarginM)
  const offsets = racingLineOffsets(center, halfUsableWidth)
  const line = center.map((point, index) => {
    const normal = normalAt(center, index)
    return { x: point.x + normal.x * offsets[index], y: point.y + normal.y * offsets[index] }
  })
  const curvature = line.map((_, index) => curvatureAt(line, index))
  const envelope = kartEnvelope(kart)
  const { topSpeedMps: topSpeed, maxLateralAccelMps2: maximumLateral } = envelope
  const speeds = curvature.map((value) =>
    Math.min(topSpeed, Math.sqrt(maximumLateral / Math.max(0.0005, Math.abs(value)))),
  )
  const segmentLengths = line.map((point, index) => distance(point, line[(index + 1) % line.length]))

  for (let pass = 0; pass < 6; pass += 1) {
    for (let index = 0; index < line.length; index += 1) {
      const next = (index + 1) % line.length
      const lateralAcceleration = speeds[index] ** 2 * Math.abs(curvature[index])
      const acceleration = driveAccelMps2(speeds[index], lateralAcceleration, envelope)
      speeds[next] = Math.min(
        speeds[next],
        Math.sqrt(speeds[index] ** 2 + 2 * acceleration * segmentLengths[index]),
      )
    }
    for (let index = line.length - 1; index >= 0; index -= 1) {
      const next = (index + 1) % line.length
      const lateralAcceleration = speeds[next] ** 2 * Math.abs(curvature[next])
      const brakingAvailable = brakeAccelMps2(speeds[next], lateralAcceleration, envelope)
      speeds[index] = Math.min(
        speeds[index],
        Math.sqrt(speeds[next] ** 2 + 2 * brakingAvailable * segmentLengths[index]),
      )
    }
  }

  let cumulative = 0
  const longitudinalAcceleration = speeds.map((speed, index) => {
    const next = (index + 1) % line.length
    return (speeds[next] ** 2 - speed ** 2) / Math.max(0.1, 2 * segmentLengths[index])
  })
  // Trapezoidal segment times, accumulated once so that the per-sample clock and
  // the reported lap time cannot drift apart.
  const segmentTimes = segmentLengths.map(
    (length, index) => length / Math.max(0.01, (speeds[index] + speeds[(index + 1) % line.length]) / 2),
  )
  let elapsed = 0
  const samples: LapSample[] = line.map((position, index) => {
    const acceleration = longitudinalAcceleration[index]
    const driveAvailable = driveAccelMps2(
      speeds[index],
      speeds[index] ** 2 * Math.abs(curvature[index]),
      envelope,
    )
    const next = (index + 1) % line.length
    const brakingAvailable = brakeAccelMps2(
      speeds[next],
      speeds[next] ** 2 * Math.abs(curvature[next]),
      envelope,
    )
    const throttle = acceleration > 0.08 ? Math.min(1, acceleration / Math.max(0.1, driveAvailable)) : 0
    const brake = acceleration < -0.08 ? Math.min(1, -acceleration / Math.max(0.1, brakingAvailable)) : 0
    const sample: LapSample = {
      index,
      position,
      center: center[index],
      leftBoundary: canonical.left[index],
      rightBoundary: canonical.right[index],
      distanceM: cumulative,
      elapsedS: elapsed,
      speedMps: speeds[index],
      ...pedalsAt({ throttle, brake }, speeds[index], topSpeed),
      curvature: curvature[index],
    }
    cumulative += segmentLengths[index]
    elapsed += segmentTimes[index]
    return sample
  })

  // Classify each sample first, then drop bands too short to be a real input.
  const stableModes = stabiliseDriveModes(samples.map((sample) => sample.mode))
  stableModes.forEach((mode, index) => {
    samples[index].mode = mode
  })

  const lapTimeS = segmentTimes.reduce((sum, time) => sum + time, 0)
  const gapM = edgeGapM(line, track)
  const warnings: ResultNote[] = [
    { key: 'project.warningMvpEstimate' },
    ...(track.widthM < 5 ? [{ key: 'project.warningNarrowTrack' } as const] : []),
    ...edgeGapNotes(gapM, settings.safetyMarginM),
  ]
  return {
    source: 'browser',
    solver: 'browser-point-mass-v1',
    lapTimeS,
    trackLengthM: pathLength(line),
    maxSpeedMps: Math.max(...speeds),
    minSpeedMps: Math.min(...speeds),
    edgeGapM: gapM,
    samples,
    warnings,
  }
}

export function simulateInBrowser(request: SimulationRequest): SimulationResult {
  try {
    return simulateWithMinimumBending(request)
  } catch (error) {
    // The ported engine mirrors the API's strictness; the demo must still
    // answer when an edge case slips past client-side validation. But the
    // answer comes from a different model -- measured 6.7% apart on the shipped
    // presets -- so it is marked here, at the failure, rather than inside the
    // heuristic, which is a legitimate solver in its own right.
    console.warn('Minimum-bending engine unavailable, using anchor heuristic:', error)
    const fallback = simulateWithAnchorHeuristic(request)
    return {
      ...fallback,
      warnings: [{ key: 'project.warningSolverFallback' }, ...fallback.warnings],
    }
  }
}
