import type { Point, ValidationIssue } from './types'

const EPSILON = 1e-8

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

/**
 * A place somebody pointed at or drove over, to the centimetre. That is finer
 * than a mouse or a GPS receiver, and it keeps a link to the track short.
 */
export const toCentimetre = ({ x, y }: Point): Point => ({
  x: Math.round(x * 100) / 100,
  y: Math.round(y * 100) / 100,
})

export function signedArea(points: Point[]): number {
  return (
    points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length]
      return sum + point.x * next.y - next.x * point.y
    }, 0) / 2
  )
}

/** Twice the area of a triangle, in m², below which its corners are in one line. */
const IN_LINE = 1e-9

/** Positive when `p` is to the left of the way from `a` to `b`, negative to the right. */
const sideOf = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)

const inTheBoxOf = (a: Point, b: Point, p: Point) =>
  p.x >= Math.min(a.x, b.x) - IN_LINE &&
  p.x <= Math.max(a.x, b.x) + IN_LINE &&
  p.y >= Math.min(a.y, b.y) - IN_LINE &&
  p.y <= Math.max(a.y, b.y) + IN_LINE

/**
 * Whether two segments cross or touch. The same test as the Python engine's.
 *
 * Points in one line need a case of their own. Asked only whether an end is to
 * the left or not, "exactly on the line" counts as "not", and two stretches of
 * the same straight, one after the other, came out as crossing: a lap with a
 * straight drawn point by point was refused as one that crosses itself.
 */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const cSide = sideOf(a, b, c)
  const dSide = sideOf(a, b, d)
  const aSide = sideOf(c, d, a)
  const bSide = sideOf(c, d, b)
  const apart = (one: number, other: number) =>
    (one > IN_LINE && other < -IN_LINE) || (one < -IN_LINE && other > IN_LINE)
  if (apart(cSide, dSide) && apart(aSide, bSide)) return true
  return (
    (Math.abs(cSide) <= IN_LINE && inTheBoxOf(a, b, c)) ||
    (Math.abs(dSide) <= IN_LINE && inTheBoxOf(a, b, d)) ||
    (Math.abs(aSide) <= IN_LINE && inTheBoxOf(c, d, a)) ||
    (Math.abs(bSide) <= IN_LINE && inTheBoxOf(c, d, b))
  )
}

export function validateTrack(points: Point[], widthM: number): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (points.length < 4) issues.push({ level: 'error', note: { key: 'validation.minPoints' } })
  if (!Number.isFinite(widthM) || widthM <= 0)
    issues.push({ level: 'error', note: { key: 'validation.widthPositive' } })
  if (points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
    issues.push({ level: 'error', note: { key: 'validation.invalidCoordinates' } })
  }
  if (points.length >= 4 && Math.abs(signedArea(points)) < 10) {
    issues.push({ level: 'error', note: { key: 'validation.noUsableArea' } })
  }
  // Report the first close pair once, but keep scanning: a short segment is a
  // warning, and stopping here let a genuinely self-crossing lap through as
  // merely "points too close" with Simulate still enabled.
  let reportedClosePair = false
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    if (!reportedClosePair && distance(a, b) < 1) {
      issues.push({
        level: 'warning',
        note: { key: 'validation.pointsTooClose', params: { a: i + 1, b: ((i + 1) % points.length) + 1 } },
      })
      reportedClosePair = true
    }
    for (let j = i + 2; j < points.length; j += 1) {
      if (i === 0 && j === points.length - 1) continue
      const c = points[j]
      const d = points[(j + 1) % points.length]
      if (segmentsIntersect(a, b, c, d)) {
        issues.push({ level: 'error', note: { key: 'validation.selfIntersecting' } })
        return issues
      }
    }
  }
  return issues
}

export function catmullRomClosed(points: Point[], samplesPerSegment = 12): Point[] {
  if (points.length < 4) return points.map((point) => ({ ...point }))
  const result: Point[] = []
  for (let i = 0; i < points.length; i += 1) {
    const p0 = points[(i - 1 + points.length) % points.length]
    const p1 = points[i]
    const p2 = points[(i + 1) % points.length]
    const p3 = points[(i + 2) % points.length]
    for (let step = 0; step < samplesPerSegment; step += 1) {
      const t = step / samplesPerSegment
      const t2 = t * t
      const t3 = t2 * t
      result.push({
        x:
          0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y:
          0.5 *
          (2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      })
    }
  }
  return result
}

export function resampleClosed(points: Point[], count: number): Point[] {
  if (points.length < 2) return points
  const distances = [0]
  for (let i = 0; i < points.length; i += 1) {
    distances.push(distances[i] + distance(points[i], points[(i + 1) % points.length]))
  }
  const total = distances[distances.length - 1]
  const result: Point[] = []
  let segment = 0
  for (let i = 0; i < count; i += 1) {
    const target = (total * i) / count
    while (segment < points.length - 1 && distances[segment + 1] < target) segment += 1
    const start = points[segment]
    const end = points[(segment + 1) % points.length]
    const segmentLength = Math.max(EPSILON, distances[segment + 1] - distances[segment])
    const ratio = (target - distances[segment]) / segmentLength
    result.push({ x: start.x + (end.x - start.x) * ratio, y: start.y + (end.y - start.y) * ratio })
  }
  return result
}

export function normalAt(points: Point[], index: number): Point {
  const previous = points[(index - 1 + points.length) % points.length]
  const next = points[(index + 1) % points.length]
  const length = Math.max(EPSILON, distance(previous, next))
  return { x: -(next.y - previous.y) / length, y: (next.x - previous.x) / length }
}

export function curvatureAt(points: Point[], index: number): number {
  const a = points[(index - 1 + points.length) % points.length]
  const b = points[index]
  const c = points[(index + 1) % points.length]
  const ab = distance(a, b)
  const bc = distance(b, c)
  const ca = distance(c, a)
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  return (2 * cross) / Math.max(EPSILON, ab * bc * ca)
}

export function pathLength(points: Point[]): number {
  return points.reduce((sum, point, index) => sum + distance(point, points[(index + 1) % points.length]), 0)
}
