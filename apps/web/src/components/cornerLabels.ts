import type { LapCorner } from '../domain/corners'
import { distance } from '../domain/geometry'
import type { LapSample, Point } from '../domain/types'

/** A rectangle of the map, in metres. */
export interface MapArea {
  x: number
  y: number
  width: number
  height: number
}

/** How far a point is inside an area, or how far outside, as a negative. */
const depthInside = (point: Point, area: MapArea) =>
  Math.min(point.x - area.x, area.x + area.width - point.x, point.y - area.y, area.y + area.height - point.y)

export interface CornerLabel {
  corner: LapCorner
  /** Where the number goes, beside the road. */
  position: Point
  /** The braking point, as a line across the road. */
  gate: [Point, Point]
}

/**
 * Which end of the start line has room for its name, or `null` for neither.
 *
 * `centre` is the road, `reachM` how far out the middle of the word sits, and
 * `needM` how much space it needs around it. A word that would land on another
 * piece of road, or past the edge of the view, is better left out: the
 * chequered line says the same thing.
 */
export function startLabelSide(
  ends: { left: Point; right: Point },
  centre: Point[],
  view: MapArea,
  halfWidthM: number,
  reachM: number,
  needM: number,
): 'left' | 'right' | null {
  const across = Math.max(1e-6, distance(ends.left, ends.right))
  const roomAt = (end: Point, other: Point) => {
    const word = {
      x: end.x + ((end.x - other.x) / across) * reachM,
      y: end.y + ((end.y - other.y) / across) * reachM,
    }
    return Math.min(depthInside(word, view), ...centre.map((point) => distance(point, word) - halfWidthM))
  }
  const left = roomAt(ends.left, ends.right)
  const right = roomAt(ends.right, ends.left)
  if (Math.max(left, right) < needM) return null
  return left >= right ? 'left' : 'right'
}

/** Points along the start line, carried on past one end of it, at these distances. */
export function pastTheLine(end: Point, other: Point, metres: number[]): Point[] {
  const across = Math.max(1e-6, distance(end, other))
  return metres.map((out) => ({
    x: end.x + ((end.x - other.x) / across) * out,
    y: end.y + ((end.y - other.y) / across) * out,
  }))
}

/** Where to try a number, in its own radii: how far out from the road, and how far along it. */
const OUT = [1.4, 2.6, 3.8, 5]
const ALONG = [0, -1.9, 1.9, -3.8, 3.8]

/**
 * Put each corner's number beside the road where its braking starts.
 *
 * Kart circuits fold back on themselves, so the free side of the road changes
 * from corner to corner. Each number tries the places above on both sides and
 * takes the first that is clear of every other piece of road, of the numbers
 * already placed, of the marks at the start line and of the edge of the map; when
 * none is, the clearest of them.
 *
 * `radiusM` is the size of a number at the current zoom, and `area` the map as
 * it is when the whole track is in view: against what is in view at the moment,
 * the numbers would change sides while the map is being dragged.
 */
export function placeCornerLabels(
  corners: LapCorner[],
  samples: LapSample[],
  halfWidthM: number,
  radiusM: number,
  area: MapArea,
  startMarks: Point[] = [],
): CornerLabel[] {
  const count = samples.length
  if (count < 3) return []
  const placed: Point[] = []
  return corners.map((corner) => {
    const anchor = corner.brake?.sampleIndex ?? corner.startIndex
    const { center, leftBoundary, rightBoundary } = samples[anchor]
    const before = samples[(anchor - 1 + count) % count].center
    const after = samples[(anchor + 1) % count].center
    const length = Math.max(1e-6, distance(before, after))
    const ahead = { x: (after.x - before.x) / length, y: (after.y - before.y) / length }
    // The outside of the corner first: that is where a brake board stands.
    const outside = samples[corner.apex.sampleIndex].curvature > 0 ? -1 : 1

    const candidates = OUT.flatMap((out) =>
      ALONG.flatMap((along) =>
        [outside, -outside].map((side) => {
          const aside = side * (halfWidthM + radiusM * out)
          return {
            x: center.x - ahead.y * aside + ahead.x * along * radiusM,
            y: center.y + ahead.x * aside + ahead.y * along * radiusM,
          }
        }),
      ),
    )
    const roomAt = (position: Point) =>
      Math.min(
        depthInside(position, area),
        ...samples.map((sample) => distance(sample.center, position) - halfWidthM),
        ...placed.map((other) => distance(other, position) - radiusM),
        // The arrow and the letters of the word are about half as big as a number.
        ...startMarks.map((mark) => distance(mark, position) - radiusM / 2),
      )
    let position = candidates[0]
    let room = roomAt(position)
    for (let index = 1; index < candidates.length && room < radiusM * 1.1; index += 1) {
      const candidate = roomAt(candidates[index])
      if (candidate > room) {
        room = candidate
        position = candidates[index]
      }
    }
    placed.push(position)
    return { corner, position, gate: [leftBoundary, rightBoundary] }
  })
}
