import { DEFAULT_KART } from '../domain/presets'
import { simulateInBrowser } from '../domain/simulator'
import { stationCountFor } from '../domain/stations'
import type { TrackInput } from '../domain/types'

/**
 * Made-up logger files. Nobody's real trace belongs in this repository, and a
 * made-up one comes with the right answer: how long the lap is, and how long it
 * took.
 */

/** Seeded, so that a file that fails today fails the same way tomorrow. */
export function randomFrom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** Normally distributed around 0, with a standard deviation of 1. */
export function normalFrom(seed: number): () => number {
  const random = randomFrom(seed)
  return () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
}

export interface LoggedPoint {
  lat: number
  lon: number
  timeS: number
}

/** Metres to degrees around a place with no circuit in it. */
export function logged(x: number, y: number, timeS: number): LoggedPoint {
  return { lat: -20 + y / 111_320, lon: -30 + x / (111_320 * Math.cos((20 * Math.PI) / 180)), timeS }
}

interface SessionOptions {
  /** Full laps between the way out of the pits and the way back in. */
  laps: number
  /** Points a second: 1 for a phone, 10 or 25 for a logger. */
  hz?: number
  /** Standard deviation of the error of every point, on each axis. */
  noiseM?: number
  /** Standard deviation of the slow wander every receiver has on top. */
  driftM?: number
  /** How long the kart stands in the pits, with the logger running, before and after. */
  parkedS?: number
  seed?: number
}

/**
 * A session from the pits to the pits: parked, out, some laps at the pace the
 * solver gives this track, each on a slightly different line, in, parked.
 */
export function drivenSession(
  track: TrackInput,
  { laps, hz = 10, noiseM = 0.5, driftM = 0.7, parkedS = 30, seed = 1 }: SessionOptions,
) {
  const normal = normalFrom(seed)
  const settings = { safetyMarginM: 0.15, sampleCount: stationCountFor(track) }
  const { samples, lapTimeS, trackLengthM } = simulateInBrowser({ track, kart: DEFAULT_KART, settings })

  /** Where the kart is some time into the lap, moved sideways. */
  const onTrack = (timeS: number, sidewaysM: number) => {
    const time = ((timeS % lapTimeS) + lapTimeS) % lapTimeS
    const later = samples.findIndex((sample) => sample.elapsedS > time)
    const index = (later < 0 ? samples.length : later) - 1
    const from = samples[index]
    const to = samples[(index + 1) % samples.length]
    const span = (index === samples.length - 1 ? lapTimeS : to.elapsedS) - from.elapsedS
    const ratio = (time - from.elapsedS) / span
    const dx = to.position.x - from.position.x
    const dy = to.position.y - from.position.y
    const length = Math.hypot(dx, dy)
    return {
      x: from.position.x + dx * ratio - (dy / length) * sidewaysM,
      y: from.position.y + dy * ratio + (dx / length) * sidewaysM,
    }
  }

  const points: LoggedPoint[] = []
  const wander = { x: 0, y: 0 }
  const keep = Math.exp(-1 / (hz * 20))
  let clock = 1_700_000_000
  const log = ({ x, y }: { x: number; y: number }) => {
    wander.x = wander.x * keep + normal() * driftM * Math.sqrt(1 - keep * keep)
    wander.y = wander.y * keep + normal() * driftM * Math.sqrt(1 - keep * keep)
    points.push(logged(x + wander.x + normal() * noiseM, y + wander.y + normal() * noiseM, clock))
    clock += 1 / hz
  }

  const pitM = 25
  const outS = 8
  const leavesAt = lapTimeS * 0.1
  // Short of one lap more, so that no line across the track is passed once too often.
  const entersAt = leavesAt + outS + lapTimeS * (laps + 0.8)
  for (let step = 0; step < parkedS * hz; step += 1) log(onTrack(leavesAt, pitM))
  for (let step = 0; step < outS * hz; step += 1)
    log(onTrack(leavesAt + step / hz, pitM * (1 - step / (outS * hz))))
  let lap = -1
  let swing = 0
  let phase = 0
  for (let time = leavesAt + outS; time < entersAt; time += 1 / hz) {
    if (Math.floor(time / lapTimeS) !== lap) {
      lap = Math.floor(time / lapTimeS)
      swing = normal() * 0.5
      phase = normal() * 3
    }
    log(onTrack(time, swing * Math.sin(phase + (4 * Math.PI * time) / lapTimeS)))
  }
  for (let step = 0; step < outS * hz; step += 1)
    log(onTrack(entersAt + step / hz, (pitM * step) / (outS * hz)))
  for (let step = 0; step < parkedS * hz; step += 1) log(onTrack(entersAt + outS, pitM))

  // The path of a lap, before anybody swung to either side of it.
  return { points, lapTimeS, lengthM: trackLengthM, path: samples.map(({ position }) => position) }
}

export function asGpx(points: LoggedPoint[], { times = true } = {}): string {
  const rows = points.map(({ lat, lon, timeS }) => {
    const time = times ? `<time>${new Date(timeS * 1000).toISOString()}</time>` : ''
    return `<trkpt lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}"><ele>12.0</ele>${time}</trkpt>`
  })
  return `<?xml version="1.0"?>\n<gpx version="1.1"><trk><name>Session</name><trkseg>\n${rows.join('\n')}\n</trkseg></trk></gpx>\n`
}
