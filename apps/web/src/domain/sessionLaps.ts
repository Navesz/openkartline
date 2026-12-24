import { distance, normalAt, resampleClosed } from './geometry'
import type { Point } from './types'

/** A logged position: where, and when in seconds if the file said. */
export interface TracePoint extends Point {
  timeS: number | null
}

export interface SessionLap {
  /** The path of the lap, from where it crosses its line, without repeating that point. */
  points: Point[]
  lengthM: number
  /** Line to line, by the logger's own clock, or `null` when the file has none. */
  timeS: number | null
}

/** Nothing shorter is a kart lap, so no return to a place counts before this. */
const MIN_LAP_M = 150
/** Between two stations of the trace, however densely it was logged. */
const STATION_M = 4
/** A kart that is still in the same place this much trace later is standing around. */
const LOITER_STATIONS = 10
/** Every lap goes at least this far from where it starts, even round the smallest track. */
const LEAST_REACH_M = 30
/** At most this many stations: past 100 km of trace they move further apart. */
const MAX_STATIONS = 25_000
/** A longer hop between two points is a pause in the recording, not a straight. */
const PAUSE_M = 60
/**
 * How far from its own earlier path a kart still counts as back in the same
 * place: a track's width, and the error of a phone.
 */
const SAME_PLACE_M = 9
/** cos 45°. Two passes in the same place but not the same way are two places. */
const SAME_WAY = Math.SQRT1_2
/** How far the lengths of two laps of one track may differ, as a fraction. */
const SAME_LENGTH = 0.05
/** Less trace than this driven twice is one lap with its ends overlapping. */
const LEAST_REPEAT_M = 32
/** Gates tried when looking for the line to cut at. */
const GATES = 160
/** A straight long enough for the direction across it to mean something. */
const GATE_STRAIGHT_M = 20
/** The end of a lap is led back to its start over this much road. */
const SEAM_M = 60
/**
 * Half of the stretch a logged position is steadied over, at the top speed of
 * the session. Shorter in the corners, where the kart is slower, which is where
 * a long one would cut them.
 */
const STEADY_M = 8
/** Past this many points to either side a file is a parked logger, not a fast one. */
const MOST_TO_A_SIDE = 60
/** A lap this much slower than the best one stopped somewhere, or went through the pits. */
const FLYING = 1.2

interface Station extends TracePoint {
  /** Distance along the trace. */
  s: number
  /** Direction of travel, a unit vector. */
  dx: number
  dy: number
}

const between = (from: TracePoint, to: TracePoint, ratio: number): TracePoint => ({
  x: from.x + (to.x - from.x) * ratio,
  y: from.y + (to.y - from.y) * ratio,
  timeS: from.timeS === null || to.timeS === null ? null : from.timeS + (to.timeS - from.timeS) * ratio,
})

/**
 * The value at 0 of the parabola that lies closest to values at whole steps
 * around it. A mean would pull every corner inwards; this follows the bend.
 */
function parabolaAtZero(steps: number[], values: number[]): number {
  let [n, s1, s2, s3, s4, v0, v1, v2] = [0, 0, 0, 0, 0, 0, 0, 0]
  steps.forEach((step, index) => {
    const square = step * step
    n += 1
    s1 += step
    s2 += square
    s3 += square * step
    s4 += square * square
    v0 += values[index]
    v1 += values[index] * step
    v2 += values[index] * square
  })
  const determinant = n * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s2 * s3) + s2 * (s1 * s3 - s2 * s2)
  return (v0 * (s2 * s4 - s3 * s3) - s1 * (v1 * s4 - v2 * s3) + s2 * (v1 * s3 - v2 * s2)) / determinant
}

/** How many points to either side make up the stretch a position is steadied over. */
function pointsToASide(trace: TracePoint[]): number {
  for (let step = 1; step <= Math.min(MOST_TO_A_SIDE, trace.length - 1); step += 1) {
    const hops = trace.slice(step).map((point, index) => distance(trace[index], point))
    // The fast end of the session, so that a long wait in the pits does not count.
    const fast = hops.sort((a, b) => a - b)[Math.floor(hops.length * 0.95)]
    if (fast >= STEADY_M) return step
  }
  return 0
}

/**
 * The trace without the jitter of a receiver that logs many times a second.
 *
 * Each position is read off the parabola through its neighbours. Left in, a
 * metre and a half of jitter at 25 points a second makes a zigzag half as long
 * again as the track, and that is what made a lap cross itself.
 */
function steadied(trace: TracePoint[]): TracePoint[] {
  const reach = pointsToASide(trace)
  if (reach < 2) return trace
  // A hop this long at this rate is a hole in the recording: nothing beyond it is a neighbour.
  const broken = trace.map((point, index) => index > 0 && distance(trace[index - 1], point) > STEADY_M)
  return trace.map((point, index) => {
    let from = index
    while (from > 0 && index - from < reach && !broken[from]) from -= 1
    let to = index
    while (to < trace.length - 1 && to - index < reach && !broken[to + 1]) to += 1
    if (to - from < 4) return point
    const near = trace.slice(from, to + 1)
    const steps = near.map((_, offset) => from + offset - index)
    return {
      ...point,
      x: parabolaAtZero(
        steps,
        near.map(({ x }) => x),
      ),
      y: parabolaAtZero(
        steps,
        near.map(({ y }) => y),
      ),
    }
  })
}

/** The middle of the points logged over each stretch of the given length. */
function averaged(trace: TracePoint[], stretchM: number): TracePoint[] {
  const middles: TracePoint[] = []
  let start = 0
  for (let index = 1; index <= trace.length; index += 1) {
    if (index < trace.length && distance(trace[start], trace[index]) < stretchM) continue
    const points = trace.slice(start, index)
    const mean = (value: (point: TracePoint) => number) =>
      points.reduce((sum, point) => sum + value(point), 0) / points.length
    middles.push({
      x: mean((point) => point.x),
      y: mean((point) => point.y),
      timeS: points.some((point) => point.timeS === null) ? null : mean((point) => point.timeS!),
    })
    start = index
  }
  return middles
}

/**
 * The trace as evenly spaced stations.
 *
 * Points closer together than the spacing are averaged, which is what keeps a
 * dense, noisy log from measuring longer than the track, and makes one place of
 * a kart parked with its logger running. A hop between sparse points is filled
 * in instead.
 */
function stationsOf(trace: TracePoint[]): Station[] {
  let loggedM = 0
  for (let index = 1; index < trace.length; index += 1)
    loggedM += Math.min(PAUSE_M, distance(trace[index - 1], trace[index]))
  const spacing = Math.max(STATION_M, loggedM / MAX_STATIONS)

  const stations: Station[] = []
  averaged(trace, spacing).forEach((to, index, points) => {
    const from = points[index - 1]
    const hop = from ? distance(from, to) : 0
    // A pause is left as one long step, which no lap can be cut across.
    const steps = hop > PAUSE_M ? 1 : Math.max(1, Math.round(hop / spacing))
    const s = stations.at(-1)?.s ?? 0
    for (let step = 1; step <= (from ? steps : 1); step += 1) {
      const ratio = step / steps
      stations.push({ ...(from ? between(from, to, ratio) : to), s: s + hop * ratio, dx: 0, dy: 0 })
    }
  })
  stations.forEach((station, index) => {
    const before = stations[Math.max(0, index - 1)]
    const after = stations[Math.min(stations.length - 1, index + 1)]
    const length = distance(before, after) || 1
    station.dx = (after.x - before.x) / length
    station.dy = (after.y - before.y) / length
  })
  return stations
}

/** The stations near a place, in the order they were driven, without comparing them all. */
function placeIndex(stations: Station[]) {
  const cells = new Map<string, number[]>()
  const cellOf = (value: number) => Math.floor(value / SAME_PLACE_M)
  stations.forEach((station, index) => {
    const key = `${cellOf(station.x)},${cellOf(station.y)}`
    const cell = cells.get(key)
    if (cell) cell.push(index)
    else cells.set(key, [index])
  })
  return (at: Station): number[][] => {
    const near: number[][] = []
    for (let column = -1; column <= 1; column += 1)
      for (let row = -1; row <= 1; row += 1) {
        const cell = cells.get(`${cellOf(at.x) + column},${cellOf(at.y) + row}`)
        if (cell) near.push(cell)
      }
    return near
  }
}

const samePlace = (a: Station, b: Station) =>
  distance(a, b) <= SAME_PLACE_M && a.dx * b.dx + a.dy * b.dy >= SAME_WAY

/** First position in a sorted list of station numbers that is at least `from` metres in. */
function firstFrom(cell: number[], stations: Station[], from: number): number {
  let low = 0
  let high = cell.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (stations[cell[middle]].s < from) low = middle + 1
    else high = middle
  }
  return low
}

/** Whether the kart is going somewhere: a parked logger wanders over one spot for as long as it is on. */
function isDriving(stations: Station[], index: number): boolean {
  const other = stations[index + LOITER_STATIONS] ?? stations[index - LOITER_STATIONS]
  return !!other && distance(other, stations[index]) > SAME_PLACE_M
}

/**
 * How far the kart drives, from each station, until it is back in the same place
 * going the same way. `null` where it never is.
 */
function returnDistances(
  stations: Station[],
  driving: boolean[],
  near: (at: Station) => number[][],
): (number | null)[] {
  return stations.map((station, index) => {
    let earliest: number | null = null
    if (!driving[index]) return null
    for (const cell of near(station)) {
      const start = firstFrom(cell, stations, station.s + MIN_LAP_M)
      // Capped, so that a file with thousands of points in one spot stays cheap.
      for (let position = start; position < Math.min(cell.length, start + 64); position += 1) {
        const other = stations[cell[position]]
        if (earliest !== null && other.s - station.s >= earliest) break
        if (samePlace(station, other)) earliest = other.s - station.s
      }
    }
    return earliest
  })
}

/** The distance most of the returns agree on, and how many of them do. */
function agreedLength(returns: (number | null)[]): { lengthM: number; count: number } | null {
  const sorted = returns.filter((value) => value !== null).sort((a, b) => a - b)
  let best: { from: number; to: number } | null = null
  let to = 0
  for (let from = 0; from < sorted.length; from += 1) {
    while (to < sorted.length && sorted[to] <= sorted[from] * (1 + SAME_LENGTH)) to += 1
    if (!best || to - from > best.to - best.from) best = { from, to }
  }
  return best && { lengthM: sorted[(best.from + best.to) >> 1], count: best.to - best.from }
}

interface Crossing extends TracePoint {
  s: number
  /** The first station past the line. */
  after: number
}

/** Every time the trace crosses the line drawn across the road at a station. */
function crossingsOf(gate: Station, stations: Station[], near: (at: Station) => number[][]): Crossing[] {
  const ahead = (point: Station) => (point.x - gate.x) * gate.dx + (point.y - gate.y) * gate.dy
  const crossings: Crossing[] = []
  for (const index of near(gate)
    .flat()
    .sort((a, b) => a - b)) {
    const from = stations[index]
    const to = stations[index + 1]
    if (!to || to.s - from.s > PAUSE_M || !samePlace(gate, from)) continue
    const before = ahead(from)
    const after = ahead(to)
    if (before > 0 || after <= 0) continue
    if (crossings.length && from.s - crossings[crossings.length - 1].s < MIN_LAP_M) continue
    const ratio = -before / (after - before)
    crossings.push({ ...between(from, to, ratio), s: from.s + (to.s - from.s) * ratio, after: index + 1 })
  }
  return crossings
}

/** How much the road turns around a station: 0 on a straight. */
function bendAt(stations: Station[], index: number): number {
  const reach = (step: number) => {
    let other = index
    while (stations[other + step] && Math.abs(stations[other].s - stations[index].s) < GATE_STRAIGHT_M)
      other += step
    return stations[other]
  }
  const before = reach(-1)
  const after = reach(1)
  return 1 - (before.dx * after.dx + before.dy * after.dy)
}

/** Two lap ends a kart's width apart, joined by easing the last stretch across. */
function closed(points: Point[], end: Point): Point[] {
  const gap = { x: points[0].x - end.x, y: points[0].y - end.y }
  let left = 0
  const eased = [...points]
  let next = end
  for (let index = points.length - 1; index > 0; index -= 1) {
    left += distance(points[index], next)
    if (left >= SEAM_M) break
    const share = 1 - left / SEAM_M
    const ease = share * share * (3 - 2 * share)
    eased[index] = { x: points[index].x + gap.x * ease, y: points[index].y + gap.y * ease }
    next = points[index]
  }
  return eased
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[(values.length - 1) >> 1]

/**
 * The laps of a session, cut at a line across a straight.
 *
 * Loggers record from the pits to the pits, and nothing in the file says where
 * a lap begins. What gives it away is that the trace runs over itself: from
 * nearly every point the kart is back in the same place, going the same way,
 * one lap length later. That length is the one most points agree on, which a
 * straight that runs beside another cannot fake.
 *
 * Empty when the trace does not repeat itself: one lap cut by hand, or no lap.
 */
export function splitLaps(trace: TracePoint[]): SessionLap[] {
  if (trace.length < 2) return []
  const stations = stationsOf(steadied(trace))
  const near = placeIndex(stations)
  const driving = stations.map((_, index) => isDriving(stations, index))
  const returns = returnDistances(stations, driving, near)
  const agreed = agreedLength(returns)
  if (!agreed) return []

  const { lengthM } = agreed
  const isLap = (metres: number) => Math.abs(metres - lengthM) <= lengthM * SAME_LENGTH
  const spacing = stations[stations.length - 1].s / (stations.length - 1)
  const drivenM = driving.filter(Boolean).length * spacing
  const repeatedM = agreed.count * spacing
  // After the first lap everything should be a repeat, but for the way in and
  // out of the pits. One full lap of repeats settles it whatever else there is.
  if (repeatedM < LEAST_REPEAT_M || (repeatedM < lengthM && repeatedM < (drivenM - lengthM) * 0.6)) return []

  const candidates = returns.flatMap((metres, index) => (metres !== null && isLap(metres) ? [index] : []))
  const stride = Math.max(1, Math.floor(candidates.length / GATES))
  let chosen: { laps: [Crossing, Crossing][]; bend: number } | null = null
  for (let position = 0; position < candidates.length; position += stride) {
    const index = candidates[position]
    const crossings = crossingsOf(stations[index], stations, near)
    const laps = crossings
      .slice(1)
      .map((crossing, lap): [Crossing, Crossing] => [crossings[lap], crossing])
      .filter(([from, to]) => isLap(to.s - from.s))
    const bend = bendAt(stations, index)
    if (
      !chosen ||
      laps.length > chosen.laps.length ||
      (laps.length === chosen.laps.length && bend < chosen.bend)
    )
      chosen = { laps, bend }
  }

  return (chosen?.laps ?? [])
    .map(([from, to]) => ({
      points: closed(
        [from, ...stations.slice(from.after, to.after)].map(({ x, y }) => ({ x, y })),
        to,
      ),
      lengthM: to.s - from.s,
      timeS: from.timeS === null || to.timeS === null ? null : to.timeS - from.timeS,
    }))
    .filter(({ points: [start, ...rest] }) => rest.some((point) => distance(start, point) > LEAST_REACH_M))
}

/** The laps nobody stopped on. One through the pits can be as long as any other. */
function flyingLaps(laps: SessionLap[]): SessionLap[] {
  const best = bestTimeS(laps)
  return best === null ? laps : laps.filter(({ timeS }) => timeS !== null && timeS <= best * FLYING)
}

/** How far to the left of a place, across a heading, a lap goes past it. `null` when it does not. */
function offsetAt(at: Point, left: Point, lap: Point[], progress: number): number | null {
  const reach = Math.ceil(lap.length / 10)
  const middle = Math.round(progress * lap.length)
  let nearest: { away: number; offset: number } | null = null
  for (let index = middle - reach; index <= middle + reach; index += 1) {
    const from = lap[(index + lap.length) % lap.length]
    const to = lap[(index + 1 + lap.length) % lap.length]
    const [dx, dy] = [to.x - from.x, to.y - from.y]
    const along = ((at.x - from.x) * dx + (at.y - from.y) * dy) / (dx * dx + dy * dy || 1)
    const ratio = Math.max(0, Math.min(1, along))
    const x = from.x + dx * ratio - at.x
    const y = from.y + dy * ratio - at.y
    const away = Math.hypot(x, y)
    if (!nearest || away < nearest.away) nearest = { away, offset: x * left.x + y * left.y }
  }
  return nearest && nearest.away <= SAME_PLACE_M ? nearest.offset : null
}

/**
 * The path most of the laps took: at every place round the track, the one with
 * as many laps to its left as to its right.
 *
 * One lap carries the wander the receiver had that minute, and whatever
 * happened on it. The middle of several has less of the first and none of the
 * second.
 */
export function middleLap(laps: SessionLap[]): Point[] {
  const flying = flyingLaps(laps)
  const typicalM = median(flying.map((lap) => lap.lengthM))
  const typical = flying.find((lap) => lap.lengthM === typicalM)!
  let path = resampleClosed(typical.points, Math.round(typicalM / STATION_M))
  // Twice: the second time, "left" is read off a path already better than one lap.
  for (let round = 0; round < 2; round += 1) {
    const start = path
    path = start.map((at, index) => {
      const left = normalAt(start, index)
      const offsets = flying
        .map(({ points }) => offsetAt(at, left, points, index / start.length))
        .filter((offset) => offset !== null)
        .sort((a, b) => a - b)
      const middle = offsets.length
        ? (offsets[(offsets.length - 1) >> 1] + offsets[offsets.length >> 1]) / 2
        : 0
      return { x: at.x + left.x * middle, y: at.y + left.y * middle }
    })
  }
  const steps = [-2, -1, 0, 1, 2]
  return path.map((_, index) => {
    const near = steps.map((step) => path[(index + step + path.length) % path.length])
    return {
      x: parabolaAtZero(
        steps,
        near.map(({ x }) => x),
      ),
      y: parabolaAtZero(
        steps,
        near.map(({ y }) => y),
      ),
    }
  })
}

/** The quickest lap by the logger's clock, or `null` when it kept none. */
export function bestTimeS(laps: SessionLap[]): number | null {
  const times = laps.flatMap((lap) => (lap.timeS !== null && lap.timeS > 0 ? [lap.timeS] : []))
  return times.length ? Math.min(...times) : null
}
