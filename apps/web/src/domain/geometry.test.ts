import { describe, expect, it } from 'vitest'
import { pathLength, resampleClosed, segmentsIntersect, validateTrack } from './geometry'

const square = [
  { x: 0, y: 0 },
  { x: 20, y: 0 },
  { x: 20, y: 20 },
  { x: 0, y: 20 },
]

describe('track geometry', () => {
  it('resamples a closed path at an approximately uniform interval', () => {
    const samples = resampleClosed(square, 8)
    expect(samples).toHaveLength(8)
    expect(pathLength(samples)).toBeCloseTo(80, 4)
    expect(samples[1]).toEqual({ x: 10, y: 0 })
  })

  it('finds invalid and self-intersecting centerlines', () => {
    expect(validateTrack(square, 8)).toEqual([])
    expect(
      validateTrack(
        [
          { x: 0, y: 0 },
          { x: 20, y: 20 },
          { x: 0, y: 20 },
          { x: 20, y: 0 },
        ],
        8,
      ),
    ).toEqual(expect.arrayContaining([expect.objectContaining({ level: 'error' })]))
    expect(validateTrack(square, 0)).toEqual(
      expect.arrayContaining([expect.objectContaining({ note: { key: 'validation.widthPositive' } })]),
    )
  })
})

describe('validateTrack keeps scanning past a close pair', () => {
  // The scan used to `break` out of the outer loop on the first pair under 1 m
  // apart, which a single drag of one control point onto its neighbour
  // produces. A self-crossing lap then downgraded to a warning, `hasErrors`
  // stayed false, and the solver ran on a figure-eight corridor.
  const crossingWithAClosePair = [
    { x: 0, y: 0 },
    { x: 0.5, y: 0 },
    { x: 200, y: 200 },
    { x: 0, y: 200 },
    { x: 200, y: 0 },
  ]

  it('reports the close pair and the crossing together', () => {
    const issues = validateTrack(crossingWithAClosePair, 8)
    expect(issues).toContainEqual({
      level: 'warning',
      note: { key: 'validation.pointsTooClose', params: { a: 1, b: 2 } },
    })
    expect(issues).toContainEqual({
      level: 'error',
      note: { key: 'validation.selfIntersecting' },
    })
  })

  it('reports the close pair only once', () => {
    const allClose = [
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0.5, y: 0.5 },
      { x: 0, y: 0.5 },
    ]
    const warnings = validateTrack(allClose, 8).filter((issue) => issue.level === 'warning')
    expect(warnings).toHaveLength(1)
  })
})

describe('whether two segments cross', () => {
  const at = (x: number, y: number) => ({ x, y })

  it('says no for two stretches of one straight', () => {
    // Off the straights of Campillos and Zuera, to the centimetre. An end of one
    // is exactly in line with the other, and "in line" used to be read as "on
    // the right": both circuits were refused as laps that cross themselves.
    const pairs = [
      [at(-4.82, -114.04), at(2.83, -106.15), at(56.38, -50.92), at(64.03, -43.03)],
      [at(28.01, 14.85), at(19.02, 25.8), at(-7.95, 58.65), at(-16.94, 69.6)],
    ]
    for (const [a, b, c, d] of pairs) {
      expect(segmentsIntersect(a, b, c, d)).toBe(false)
      expect(segmentsIntersect(d, c, b, a)).toBe(false)
      const lap = [a, b, c, d, at(d.x + 60, d.y), at(d.x + 60, a.y - 40), at(a.x, a.y - 40)]
      expect(validateTrack(lap, 8)).toEqual([])
    }
    expect(segmentsIntersect(at(0, 0), at(10, 0), at(20, 0), at(30, 0))).toBe(false)
  })

  it('says yes for a crossing, a touch, and a road laid back over itself', () => {
    expect(segmentsIntersect(at(0, 0), at(10, 10), at(0, 10), at(10, 0))).toBe(true)
    expect(segmentsIntersect(at(0, 0), at(10, 0), at(5, 0), at(5, 8))).toBe(true)
    expect(segmentsIntersect(at(0, 0), at(10, 0), at(8, 0), at(3, 0))).toBe(true)
    expect(segmentsIntersect(at(0, 0), at(10, 0), at(5, 0.01), at(5, 8))).toBe(false)
  })
})
