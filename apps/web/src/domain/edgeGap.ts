import { resampleClosedSpline } from './engine/prepareTrack'
import { pathLength } from './geometry'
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
  const count = Math.min(
    MAX_MEASURE_POINTS,
    Math.max(MIN_MEASURE_POINTS, Math.round(lengthM / MEASURE_SPACING_M)),
  )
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
