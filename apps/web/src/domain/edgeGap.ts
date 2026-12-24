import { resampleClosedSpline } from './engine/prepareTrack'
import { distance, pathLength } from './geometry'
import { KART_HALF_WIDTH_M } from './kartModel'
import { buildCanonicalTrackGeometry, matchCenterlineIndices } from './trackGeometry'
import type { Point, TrackInput } from './types'

/** Spacing of the points the gap is measured at, in metres. */
const MEASURE_SPACING_M = 0.5
const MIN_MEASURE_POINTS = 256
const MAX_MEASURE_POINTS = 4_000
/**
 * How far along the track to look for the nearest piece of edge, in metres each
 * way. Only the kart's own stretch of edge counts: where two parts of a circuit
 * run side by side, the far edge of the other one is not a limit on this one.
 */
const EDGE_REACH_M = 8

/** Shortfall that still rounds to the margin on screen, in metres. */
export const GAP_TOLERANCE_M = 0.005

/** Whether a finished line keeps the margin the driver asked for. */
export const keepsMargin = (gapM: number | null, safetyMarginM: number): boolean =>
  gapM !== null && safetyMarginM - gapM <= GAP_TOLERANCE_M

const measurePoints = (lengthM: number) =>
  Math.min(MAX_MEASURE_POINTS, Math.max(MIN_MEASURE_POINTS, Math.round(lengthM / MEASURE_SPACING_M)))

function squaredDistanceToSegment(point: Point, start: Point, end: Point): number {
  const edgeX = end.x - start.x
  const edgeY = end.y - start.y
  const offsetX = point.x - start.x
  const offsetY = point.y - start.y
  const lengthSquared = edgeX * edgeX + edgeY * edgeY
  const along =
    lengthSquared > 0 ? Math.max(0, Math.min(1, (offsetX * edgeX + offsetY * edgeY) / lengthSquared)) : 0
  return (offsetX - along * edgeX) ** 2 + (offsetY - along * edgeY) ** 2
}

/**
 * Smallest distance between the side of the kart and the edge of the track, in
 * metres, anywhere on the lap. Negative when the body would hang over the edge.
 *
 * Measured on the line between the solver's stations as well as at them, and
 * against the same edges the map draws. The solver only holds the margin at its
 * own stations, against a corridor it has smoothed: asked for 0.15 m on Adria,
 * it returns a line that hangs the kart over the edge. See `planRacingLine`.
 *
 * `null` when the line has too few points to be a lap.
 */
export function edgeGapM(line: Point[], track: TrackInput): number | null {
  if (line.length < 8 || track.centerline.length < 4) return null
  const lengthM = pathLength(line)
  if (!Number.isFinite(lengthM) || lengthM <= 0) return null
  const count = measurePoints(lengthM)
  const edges = buildCanonicalTrackGeometry(track, count)
  const kart = resampleClosedSpline(line, count)
  const stations = matchCenterlineIndices(edges.center, kart)
  const reach = Math.min(Math.floor(count / 2), Math.ceil((EDGE_REACH_M * count) / lengthM))
  let closest = Number.POSITIVE_INFINITY
  kart.forEach((point, index) => {
    for (let offset = -reach; offset < reach; offset += 1) {
      const from = (stations[index] + offset + count) % count
      const to = (from + 1) % count
      closest = Math.min(
        closest,
        squaredDistanceToSegment(point, edges.left[from], edges.left[to]),
        squaredDistanceToSegment(point, edges.right[from], edges.right[to]),
      )
    }
  })
  return Math.sqrt(closest) - KART_HALF_WIDTH_M
}

/**
 * How much finer than the measurement the guard cuts the edges. On the inside
 * of a tight corner the edge comes to a point, and the finer it is cut the
 * further that point reaches, so this side errs towards a wider berth.
 */
const GUARD_FINENESS = 2
/** How far a line may slide along the track before its nearest edge is another one, in metres. */
const GUARD_SLACK_M = 2

/**
 * The yes-or-no form of `edgeGapM`, for asking about a few points of a line at
 * a time: do they keep `clearanceM` between the kart's centre and the edge?
 *
 * `points` are where the line starts out, and say which stretch of edge belongs
 * to each of them. The question is then asked by index, with where that point
 * is now.
 */
export function createEdgeGuard(
  track: TrackInput,
  points: Point[],
  clearanceM: number,
): (index: number, x: number, y: number) => boolean {
  const lengthM = pathLength(points)
  const count = GUARD_FINENESS * measurePoints(lengthM)
  const edges = buildCanonicalTrackGeometry(track, count)
  const nearest = matchCenterlineIndices(edges.center, points, Math.ceil((2 * count) / points.length) + 8)
  const reach = Math.min(Math.floor(count / 2), Math.ceil(((EDGE_REACH_M + GUARD_SLACK_M) * count) / lengthM))
  const sides = [edges.left, edges.right].map((edge) => ({
    x: Float64Array.from(edge, (point) => point.x),
    y: Float64Array.from(edge, (point) => point.y),
    longestM: edge.reduce(
      (longest, point, index) => Math.max(longest, distance(point, edge[(index + 1) % count])),
      0,
    ),
  }))
  const limit = clearanceM * clearanceM
  // How far each point can go from where it started, in any direction, with no
  // edge in the way. Most of a line never leaves that circle.
  const freeM = points.map((point, index) => {
    let closest = Number.POSITIVE_INFINITY
    for (let step = -reach; step < reach; step += 1) {
      const from = (nearest[index] + step + count) % count
      const to = (from + 1) % count
      for (const edge of [edges.left, edges.right])
        closest = Math.min(closest, squaredDistanceToSegment(point, edge[from], edge[to]))
    }
    return Math.sqrt(closest) - clearanceM
  })

  const isClearOf = (edge: (typeof sides)[number], index: number, x: number, y: number) => {
    let step = 0
    while (step < 2 * reach) {
      const from = (nearest[index] - reach + step + count) % count
      const offsetX = x - edge.x[from]
      const offsetY = y - edge.y[from]
      const spareM = Math.sqrt(offsetX * offsetX + offsetY * offsetY) - clearanceM
      if (spareM < 0) return false
      // A piece of edge can use up no more than its own length of what is to
      // spare, so this many of them cannot matter.
      const beyond = Math.floor(spareM / edge.longestM)
      if (beyond >= 1) {
        step += beyond
        continue
      }
      const to = from + 1 === count ? 0 : from + 1
      const alongX = edge.x[to] - edge.x[from]
      const alongY = edge.y[to] - edge.y[from]
      const along = (offsetX * alongX + offsetY * alongY) / (alongX * alongX + alongY * alongY || 1)
      // The far end is the near end of the next piece.
      if (along > 0 && along < 1) {
        const awayX = offsetX - along * alongX
        const awayY = offsetY - along * alongY
        if (awayX * awayX + awayY * awayY < limit) return false
      }
      step += 1
    }
    return true
  }

  return (index, x, y) => {
    const { x: startX, y: startY } = points[index]
    const movedX = x - startX
    const movedY = y - startY
    const free = freeM[index]
    if (free > 0 && movedX * movedX + movedY * movedY < free * free) return true
    return isClearOf(sides[0], index, x, y) && isClearOf(sides[1], index, x, y)
  }
}
