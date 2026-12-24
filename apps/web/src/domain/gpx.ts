import { distance, resampleClosed, segmentsIntersect, signedArea, toCentimetre } from './geometry'
import { readCsv, type LatLon } from './gpsCsv'
import { bestTimeS, middleLap, splitLaps, type TracePoint } from './sessionLaps'
import type { Direction, Point } from './types'
import { LocalisedError } from './localisedError'
import { INPUT_LIMITS } from './validation'

/** What the driver did, by the logger's clock. */
export interface DrivenLap {
  /** The best lap, line to line, in seconds. */
  timeS: number
  /** How many laps it is the best of. */
  laps: number
}

export interface GpsTrack {
  centerline: Point[]
  direction: Direction
  pointCountRaw: number
  lengthM: number
  /** Complete laps in the file. The centreline is the middle of the ones nobody stopped on. */
  laps: number
  /** `null` when the file has no times. */
  driven: DrivenLap | null
}

export const GPS_LIMITS = {
  /**
   * Read no further than this.
   *
   * `maxPointsRaw` bounds the parsed result, not the work done to reach it: the
   * whole file was decoded into a string and scanned before any point was
   * counted. A 50,000-point GPX with elevation and timestamps is around 7 MB,
   * so this admits any trace the point limit would accept and refuses the rest
   * before reading it -- the guard the project and image uploads already have.
   */
  uploadBytes: 16 * 1024 * 1024,
  maxPointsRaw: 50_000,
  /** RDP tolerance: sub-GPS-noise, so shape survives while jitter collapses. */
  simplifyToleranceM: 1.5,
  minTrackLengthM: 150,
  maxTrackLengthM: 5_000,
  /** A lap cut by hand may stop this short of its start, as a part of its length. */
  maxOpenShare: 0.25,
  /**
   * Least area enclosed per metre driven. The shipped circuits enclose 8 m² or
   * more; a run down the pit lane and back encloses the gap between the two.
   */
  minAreaPerMetre: 3,
  /**
   * Average speeds between which a lap time can be one, in m/s. A clock that
   * gives anything else counts something other than seconds.
   */
  minAverageMps: 2,
  maxAverageMps: 70,
} as const

/**
 * Track points from a GPX document: every `trkpt`, in document order.
 *
 * Text scan only — no DOMParser. GPX uploads are untrusted, and we only need
 * `lat`/`lon` on `<trkpt>` and the `<time>` inside it; feeding the whole file
 * into a parser would reinterpret user text as markup for no benefit.
 */
export function parseGpx(text: string): LatLon[] {
  if (!/<gpx\b/i.test(text) || !/<trkpt\b/i.test(text))
    throw new LocalisedError({ key: 'imports.gpxNoPoints' })
  const points: LatLon[] = []
  // Up to the next `<`, which XML does not allow inside a tag. Without that, a
  // file of tags that are never closed is read to its end once for each of them.
  const tagPattern = /<trkpt\b([^<>]*)>/gi
  const latPattern = /\blat\s*=\s*["']([^"']+)["']/i
  const lonPattern = /\blon\s*=\s*["']([^"']+)["']/i
  const timePattern = /<time>([^<]{1,80})<\/time>/i
  const tags: RegExpMatchArray[] = []
  for (const tag of text.matchAll(tagPattern)) {
    tags.push(tag)
    if (tags.length > GPS_LIMITS.maxPointsRaw) throw tooManyPoints('GPX')
  }
  tags.forEach((tag, index) => {
    const attrs = tag[1] ?? ''
    const lat = Number(attrs.match(latPattern)?.[1])
    const lon = Number(attrs.match(lonPattern)?.[1])
    // What belongs to a point is cut out before it is searched, so a file of
    // points without a time is still read once and not once per point.
    const from = tag.index! + tag[0].length
    const inside = text.slice(from, Math.min(tags[index + 1]?.index ?? text.length, from + MAX_POINT_CHARS))
    const time = inside.split('</trkpt', 1)[0].match(timePattern)
    const timeS = time ? Date.parse(time[1].trim()) / 1000 : NaN
    points.push(Number.isFinite(timeS) ? { lat, lon, timeS } : { lat, lon })
  })
  return validatedLatLon(points, 'GPX')
}

/**
 * How a lap out of a session is drawn: a point every 10 m, as the shipped
 * circuits are, and never fewer than 40.
 *
 * Evenly, and not with the fewest points that keep the shape, because those sit
 * on the outliers of a noisy trace and leave a kink at each. Over simulated
 * sessions with half a metre of noise, on the four real circuits, that made the
 * estimate 2% to 12% slower than on the true shape and often put the kart over
 * the edge. Even points keep it within 3% and on the track.
 */
const SESSION_POINT_SPACING_M = 10
const MIN_SESSION_POINTS = 40

/** How much of the text after a `<trkpt>` tag is searched for its time. */
const MAX_POINT_CHARS = 4_000

/** Track points from a CSV file; see `readCsv` for how its columns are found. */
export function parseCsvLatLon(text: string): LatLon[] {
  return validatedLatLon(readCsv(text, GPS_LIMITS.maxPointsRaw), 'CSV')
}

const tooManyPoints = (source: string) =>
  new LocalisedError({ key: 'imports.tooManyPoints', params: { source, limit: GPS_LIMITS.maxPointsRaw } })

function validatedLatLon(points: LatLon[], source: string): LatLon[] {
  if (points.length > GPS_LIMITS.maxPointsRaw) throw tooManyPoints(source)
  const usable = points.filter(
    (point) =>
      Number.isFinite(point.lat) &&
      Number.isFinite(point.lon) &&
      Math.abs(point.lat) <= 90 &&
      Math.abs(point.lon) <= 180,
  )
  if (usable.length < 8) throw new LocalisedError({ key: 'imports.notEnoughPoints', params: { source } })
  return usable
}

/**
 * Equirectangular projection around the track centroid. The angular distortion
 * over a ~1 km kart track is far below GPS noise (~1–3 m), and the local
 * Cartesian frame is exactly what the engine consumes.
 */
export function latLonToMetric(points: LatLon[]): Point[] {
  const meanLat = points.reduce((sum, point) => sum + point.lat, 0) / points.length
  const meanLon = points.reduce((sum, point) => sum + point.lon, 0) / points.length
  const metersPerDegree = 111_320
  const cosLat = Math.cos((meanLat * Math.PI) / 180)
  return points.map((point) => ({
    x: (point.lon - meanLon) * metersPerDegree * cosLat,
    y: (point.lat - meanLat) * metersPerDegree,
  }))
}

/** Perpendicular distance from `point` to the line through `start`–`end`. */
function lineDistance(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  if (length < 1e-12) return Math.hypot(point.x - start.x, point.y - start.y)
  return Math.abs(dy * point.x - dx * point.y + end.x * start.y - end.y * start.x) / length
}

/** Ramer–Douglas–Peucker over an open chain. */
export function simplifyRdp(points: Point[], toleranceM: number): Point[] {
  if (points.length <= 2) return points.map((point) => ({ ...point }))
  let farthestIndex = -1
  let farthestDistance = 0
  const first = points[0]
  const last = points[points.length - 1]
  for (let index = 1; index < points.length - 1; index += 1) {
    const candidate = lineDistance(points[index], first, last)
    if (candidate > farthestDistance) {
      farthestDistance = candidate
      farthestIndex = index
    }
  }
  if (farthestDistance <= toleranceM || farthestIndex < 0) return [first, last]
  const left = simplifyRdp(points.slice(0, farthestIndex + 1), toleranceM)
  const right = simplifyRdp(points.slice(farthestIndex), toleranceM)
  return [...left.slice(0, -1), ...right]
}

/**
 * Simplify a closed GPS trace. The ring is cut at its northernmost point (a
 * stable, noise-resistant anchor), simplified open, and re-closed without the
 * duplicate endpoint.
 */
export function simplifyClosedTrack(points: Point[], toleranceM: number): Point[] {
  let anchor = 0
  points.forEach((point, index) => {
    if (point.y > points[anchor].y) anchor = index
  })
  const opened = [...points.slice(anchor), ...points.slice(0, anchor), points[anchor]]
  return simplifyRdp(opened, toleranceM).slice(0, -1)
}

/** The trace as one lap: what a file cut to a single lap by hand holds. */
function wholeTrace(metric: Point[]): Point[] {
  // Walk against the last KEPT point, not the immediate predecessor. Comparing
  // with the predecessor drops every point of a uniformly dense trace, because
  // each one is individually within the threshold of the one before it, and the
  // whole lap collapses to a single point.
  const deduped: Point[] = []
  for (const point of metric) {
    const last = deduped[deduped.length - 1]
    if (!last || distance(point, last) > 0.25) deduped.push(point)
  }
  if (deduped.length > 1 && distance(deduped[0], deduped[deduped.length - 1]) < 5) {
    deduped.pop() // logger recorded the loop closing; the ring closes implicitly
  }
  return deduped
}

/** The time of a lap cut by hand, stretched over what is missing between its ends. */
function handCutTimeS(trace: TracePoint[], lengthM: number): number | null {
  const first = trace[0]
  const last = trace[trace.length - 1]
  if (first.timeS === null || last.timeS === null) return null
  const open = distance(first, last)
  if (open > lengthM * 0.02) return null
  const timeS = ((last.timeS - first.timeS) * lengthM) / (lengthM - open)
  return timeS > 0 ? timeS : null
}

/**
 * How often one lap cut by hand may cross itself. When its ends overlap it does
 * so once or twice, which can be put right by hand. Several laps laid over each
 * other cross all the way round, and "the centreline crosses itself" would not
 * say why.
 */
const HAND_CUT_CROSSINGS = 3

function crossesMoreThan(times: number, centerline: Point[]): boolean {
  if (centerline.length > INPUT_LIMITS.controlPointsMax) return true
  const count = centerline.length
  let crossings = 0
  for (let i = 0; i < count; i += 1)
    for (let j = i + 2; j < count; j += 1) {
      if (i === 0 && j === count - 1) continue
      if (segmentsIntersect(centerline[i], centerline[i + 1], centerline[j], centerline[(j + 1) % count]))
        crossings += 1
      if (crossings > times) return true
    }
  return false
}

/**
 * GPS trace to a track centerline: project, find the laps, take the middle of
 * them, and detect travel direction from the signed area (GPS loggers record
 * the direction actually driven).
 */
export function gpsToTrack(points: LatLon[]): GpsTrack {
  const trace: TracePoint[] = latLonToMetric(points).map((point, index) => ({
    ...point,
    timeS: points[index].timeS ?? null,
  }))
  const laps = splitLaps(trace)
  const ring = laps.length ? middleLap(laps) : wholeTrace(trace)
  const lengthM = ring.reduce(
    (sum, point, index) => sum + distance(point, ring[(index + 1) % ring.length]),
    0,
  )
  if (lengthM < GPS_LIMITS.minTrackLengthM)
    throw new LocalisedError({ key: 'imports.trackTooShort', params: { length: lengthM.toFixed(0) } })
  const openM = distance(ring[0], ring[ring.length - 1])
  if (!laps.length && openM > lengthM * GPS_LIMITS.maxOpenShare)
    throw new LocalisedError({ key: 'imports.noFullLap', params: { gap: openM.toFixed(0) } })
  if (Math.abs(signedArea(ring)) < lengthM * GPS_LIMITS.minAreaPerMetre)
    throw new LocalisedError({ key: 'imports.noLoop' })
  if (lengthM > GPS_LIMITS.maxTrackLengthM)
    throw new LocalisedError({ key: 'imports.trackTooLong', params: { length: (lengthM / 1000).toFixed(1) } })
  const centerline = (
    laps.length
      ? resampleClosed(ring, Math.max(MIN_SESSION_POINTS, Math.round(lengthM / SESSION_POINT_SPACING_M)))
      : simplifyClosedTrack(ring, GPS_LIMITS.simplifyToleranceM)
  ).map(toCentimetre)
  if (centerline.length < 4) throw new LocalisedError({ key: 'imports.simplifiedTooFewPoints' })
  if (!laps.length && crossesMoreThan(HAND_CUT_CROSSINGS, centerline))
    throw new LocalisedError({ key: 'imports.severalLaps' })
  // The laps are cut where they repeat, so nothing overlaps at the ends: this
  // one cannot be solved, and must not replace a lap that was.
  if (laps.length && crossesMoreThan(0, centerline)) throw new LocalisedError({ key: 'imports.lapCrosses' })
  const measuredS = laps.length ? bestTimeS(laps) : handCutTimeS(trace, lengthM)
  const averageMps = lengthM / (measuredS ?? NaN)
  const timeS =
    averageMps >= GPS_LIMITS.minAverageMps && averageMps <= GPS_LIMITS.maxAverageMps ? measuredS : null
  return {
    centerline,
    direction: signedArea(centerline) > 0 ? 'counterclockwise' : 'clockwise',
    pointCountRaw: points.length,
    lengthM,
    laps: Math.max(1, laps.length),
    driven: timeS === null ? null : { timeS, laps: Math.max(1, laps.length) },
  }
}

/** Pick the parser from the file extension, defaulting to GPX. */
export function parseGpsFile(name: string, text: string): GpsTrack {
  // Checked here as well as before the read, so the bound holds for any caller
  // rather than only for the one that happens to look at `File.size` first.
  if (new TextEncoder().encode(text).byteLength > GPS_LIMITS.uploadBytes)
    throw new LocalisedError({
      key: 'imports.gpsTooLarge',
      params: { limit: GPS_LIMITS.uploadBytes / 1024 / 1024 },
    })
  const lower = name.toLowerCase()
  const points = lower.endsWith('.csv') ? parseCsvLatLon(text) : parseGpx(text)
  return gpsToTrack(points)
}
