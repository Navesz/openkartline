import type { Point } from '../types'
import { splineSecondDerivatives } from '../engine/prepareTrack'

/**
 * One step of a control point across the track, in metres. Finer than anyone
 * drives, and far coarser than the last digit of a sum, which is where two
 * computers may differ.
 */
export const OFFSET_STEP_M = 0.05

/** Points along the line, evenly spread over its control points. */
export interface LineGrid {
  readonly count: number
  readonly x: Float64Array
  readonly y: Float64Array
  /** The control point before each point, and the shares of the four around it. */
  readonly knot: Int32Array
  readonly share: Float64Array
}

/**
 * A closed line as a few whole numbers: how many steps each control point sits
 * to the left of the centreline.
 *
 * It is a uniform cubic B-spline in the plane, so its curvature has no jumps
 * and cannot go from one value to another in less than about one spacing of
 * the control points. That is what makes any set of offsets a line a kart can
 * be steered along. With every offset at zero it passes through the centreline
 * at each control point.
 */
export interface SplineLine {
  readonly knots: number
  /** Where the control points stand with every offset at zero. */
  readonly centre: Point[]
  readonly offsets: Int32Array
  setOffset(knot: number, steps: number): void
  grid(count: number): LineGrid
  /** Place `length` points of a grid from `first` on where the offsets say. */
  place(grid: LineGrid, first: number, length: number): void
}

export const wrapIndex = (index: number, count: number) => ((index % count) + count) % count

export function createSplineLine(centre: Point[]): SplineLine {
  const knots = centre.length
  // A cubic B-spline passes through y when its control points are y - y''/6.
  const bendX = splineSecondDerivatives(centre.map((point) => point.x))
  const bendY = splineSecondDerivatives(centre.map((point) => point.y))
  const baseX = Float64Array.from(centre, (point, index) => point.x - bendX[index] / 6)
  const baseY = Float64Array.from(centre, (point, index) => point.y - bendY[index] / 6)
  const leftX = new Float64Array(knots)
  const leftY = new Float64Array(knots)
  for (let knot = 0; knot < knots; knot += 1) {
    const before = wrapIndex(knot - 1, knots)
    const after = wrapIndex(knot + 1, knots)
    const alongX = baseX[after] - baseX[before]
    const alongY = baseY[after] - baseY[before]
    const length = Math.sqrt(alongX * alongX + alongY * alongY) || 1
    leftX[knot] = -alongY / length
    leftY[knot] = alongX / length
  }
  const controlX = baseX.slice()
  const controlY = baseY.slice()
  const offsets = new Int32Array(knots)

  return {
    knots,
    centre,
    offsets,
    setOffset(knot, steps) {
      offsets[knot] = steps
      controlX[knot] = baseX[knot] + OFFSET_STEP_M * steps * leftX[knot]
      controlY[knot] = baseY[knot] + OFFSET_STEP_M * steps * leftY[knot]
    },
    grid(count) {
      const grid = {
        count,
        x: new Float64Array(count),
        y: new Float64Array(count),
        knot: new Int32Array(count),
        share: new Float64Array(4 * count),
      }
      for (let index = 0; index < count; index += 1) {
        const position = (index * knots) / count
        const knot = Math.floor(position)
        const t = position - knot
        const back = 1 - t
        grid.knot[index] = knot
        grid.share[4 * index] = (back * back * back) / 6
        grid.share[4 * index + 1] = (3 * t * t * t - 6 * t * t + 4) / 6
        grid.share[4 * index + 2] = (3 * back * back * back - 6 * back * back + 4) / 6
        grid.share[4 * index + 3] = (t * t * t) / 6
      }
      return grid
    },
    place({ count, x, y, knot, share }, first, length) {
      let index = wrapIndex(first, count)
      for (let step = 0; step < length; step += 1) {
        const b = knot[index]
        const a = b === 0 ? knots - 1 : b - 1
        const c = b + 1 === knots ? 0 : b + 1
        const d = c + 1 === knots ? 0 : c + 1
        const at = 4 * index
        x[index] =
          controlX[a] * share[at] +
          controlX[b] * share[at + 1] +
          controlX[c] * share[at + 2] +
          controlX[d] * share[at + 3]
        y[index] =
          controlY[a] * share[at] +
          controlY[b] * share[at + 1] +
          controlY[c] * share[at + 2] +
          controlY[d] * share[at + 3]
        index = index + 1 === count ? 0 : index + 1
      }
    },
  }
}
