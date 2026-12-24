import { describe, expect, it } from 'vitest'
import { pathChannels, resampleClosedSpline } from '../engine/prepareTrack'
import { solveSpeedProfile } from '../engine/speedProfile'
import { catmullRomClosed } from '../geometry'
import { FRICTION_EXPONENT, kartEnvelope } from '../kartModel'
import { DEFAULT_KART, KART_PRESETS, PRESETS, toKartInput } from '../presets'
import type { KartInput } from '../types'
import { createLapClock } from './lapClock'

const senior = toKartInput(KART_PRESETS.senior)

function lineOf(key: string, count: number) {
  const points = resampleClosedSpline(catmullRomClosed(PRESETS[key].centerline), count)
  return { x: Float64Array.from(points, (p) => p.x), y: Float64Array.from(points, (p) => p.y) }
}

/** The same lap from the solver the app uses, as the thing to agree with. */
function solved({ x, y }: { x: Float64Array; y: Float64Array }, kart: KartInput) {
  const { curvature, segmentLengths } = pathChannels(Array.from(x, (value, i) => ({ x: value, y: y[i] })))
  return solveSpeedProfile(curvature, segmentLengths, kartEnvelope(kart), {
    frictionExponent: FRICTION_EXPONENT,
    toleranceMps: 1e-12,
  }).lapTimeS
}

/** Push `count` stations from `first` on sideways, most in the middle. */
function bulge(line: { x: Float64Array; y: Float64Array }, first: number, count: number, metres: number) {
  const total = line.x.length
  for (let step = 0; step < count; step += 1) {
    const index = (first + step) % total
    const push = metres * Math.sin((Math.PI * (step + 1)) / (count + 1)) ** 2
    line.x[index] += push
    line.y[index] -= push / 2
  }
}

describe('the lap clock', () => {
  it.each([
    ['technical', DEFAULT_KART, 330],
    ['oval', senior, 290],
    ['larkhall', DEFAULT_KART, 1100],
    ['zuera', senior, 850],
  ])('gives %s the lap time solveSpeedProfile gives it', (key, kart, count) => {
    const line = lineOf(key, count)
    const clock = createLapClock(line.x, line.y, kartEnvelope(kart))
    // Within five billionths of a second.
    expect(clock.lapTimeS).toBeCloseTo(solved(line, kart), 8)
  })

  it('still agrees after hundreds of moves all round the lap, kept and undone', () => {
    const line = lineOf('voltaRedonda', 850)
    const clock = createLapClock(line.x, line.y, kartEnvelope(DEFAULT_KART))
    for (let move = 0; move < 400; move += 1) {
      const first = (move * 137) % 850
      const count = 1 + ((move * 31) % 90)
      const kept = { x: line.x.slice(), y: line.y.slice() }
      const was = clock.lapTimeS
      bulge(line, first, count, ((move % 7) - 3) * 0.02)
      const now = clock.tryMove(first, count)
      if (move % 20 === 0) expect(now, `move ${move}`).toBeCloseTo(solved(line, DEFAULT_KART), 8)
      if (move % 3 === 0) {
        clock.undo()
        line.x.set(kept.x)
        line.y.set(kept.y)
        expect(clock.lapTimeS).toBe(was)
      } else {
        clock.keep()
        expect(clock.lapTimeS).toBe(now)
      }
    }
    expect(clock.lapTimeS).toBeCloseTo(solved(line, DEFAULT_KART), 8)
  })

  it('notices when the only slow place on a lap goes, and what it held back everywhere', () => {
    // A circle wide enough to be flat out, with one dent in it.
    const count = 600
    const round = {
      x: Float64Array.from({ length: count }, (_, i) => 200 * Math.cos((2 * Math.PI * i) / count)),
      y: Float64Array.from({ length: count }, (_, i) => 200 * Math.sin((2 * Math.PI * i) / count)),
    }
    const dented = { x: round.x.slice(), y: round.y.slice() }
    bulge(dented, 580, 40, -4)
    const clock = createLapClock(dented.x, dented.y, kartEnvelope(DEFAULT_KART))
    expect(clock.lapTimeS).toBeCloseTo(solved(dented, DEFAULT_KART), 9)

    dented.x.set(round.x)
    dented.y.set(round.y)
    const flatOut = clock.tryMove(580, 40)
    const topSpeed = DEFAULT_KART.topSpeedKph / 3.6
    expect(flatOut).toBeCloseTo((count * 2 * 200 * Math.sin(Math.PI / count)) / topSpeed, 9)
    clock.keep()
    // And back again: the dent has to slow the lap by just as much.
    bulge(dented, 580, 40, -4)
    expect(clock.tryMove(580, 40)).toBeCloseTo(solved(dented, DEFAULT_KART), 8)
  })
})
