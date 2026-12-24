import { describe, expect, it } from 'vitest'
import { pathChannels } from '../engine/prepareTrack'
import type { Point } from '../types'
import { createSplineLine, OFFSET_STEP_M, wrapIndex } from './splineLine'

const RADIUS_M = 20
const circle = (count: number): Point[] =>
  Array.from({ length: count }, (_, index) => ({
    x: RADIUS_M * Math.cos((2 * Math.PI * index) / count),
    y: RADIUS_M * Math.sin((2 * Math.PI * index) / count),
  }))

function drawn(line: ReturnType<typeof createSplineLine>, count: number): Point[] {
  const grid = line.grid(count)
  line.place(grid, 0, count)
  return Array.from(grid.x, (x, index) => ({ x, y: grid.y[index] }))
}

describe('a line of whole steps', () => {
  it('passes through the centreline at every control point when nothing is moved', () => {
    const centre = [
      { x: 0, y: 0 },
      { x: 30, y: -4 },
      { x: 55, y: 10 },
      { x: 48, y: 33 },
      { x: 20, y: 41 },
      { x: -6, y: 22 },
    ]
    const points = drawn(createSplineLine(centre), 60)
    centre.forEach((point, knot) => {
      expect(points[knot * 10].x).toBeCloseTo(point.x, 10)
      expect(points[knot * 10].y).toBeCloseTo(point.y, 10)
    })
  })

  it('moves to the left of the way it runs, by the step', () => {
    // Anticlockwise, so left is inwards and the circle gets smaller.
    const line = createSplineLine(circle(24))
    for (let knot = 0; knot < 24; knot += 1) line.setOffset(knot, 40)
    const radii = drawn(line, 240).map(({ x, y }) => Math.hypot(x, y))
    // The control points move by exactly the step; the curve through them, held
    // tighter than its own polygon, by a little less.
    expect(Math.max(...radii)).toBeLessThan(RADIUS_M - 40 * OFFSET_STEP_M * 0.98)
    expect(Math.min(...radii)).toBeGreaterThan(RADIUS_M - 40 * OFFSET_STEP_M * 1.02)
  })

  it('has no jump in its curvature, whatever the offsets are', () => {
    const line = createSplineLine(circle(24))
    ;[30, -45, 60, 0, 12, -60].forEach((steps, index) => line.setOffset(3 * index, steps))
    // Halving the distance between points halves the largest step in curvature.
    // Across a jump it would stay the same.
    const largestStep = (count: number) => {
      const { curvature } = pathChannels(drawn(line, count))
      return Math.max(...curvature.map((value, i) => Math.abs(value - curvature[wrapIndex(i + 1, count)])))
    }
    expect(largestStep(4800) / largestStep(2400)).toBeLessThan(0.55)
  })

  it('places a stretch exactly as it places the whole line', () => {
    const line = createSplineLine(circle(24))
    const whole = line.grid(200)
    const parts = line.grid(200)
    line.setOffset(1, 25)
    line.setOffset(23, -13)
    line.place(whole, 0, 200)
    line.place(parts, 150, 120)
    line.place(parts, -130, 80)
    expect(parts.x).toEqual(whole.x)
    expect(parts.y).toEqual(whole.y)
  })
})
