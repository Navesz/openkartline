import { brakeAccelMps2, driveAccelMps2, type KartEnvelope } from '../kartModel'

/**
 * The lap time of a line that changes a little at a time.
 *
 * `solveSpeedProfile` answers for a whole lap and is asked once. A search asks
 * tens of thousands of times, each time about a line that moved in one place,
 * and moving one place changes the speeds only as far back as the braking for
 * it and as far on as the next corner. This keeps the last lap and works out
 * that stretch again.
 *
 * The physics is `kartModel`'s and the scheme is `solveSpeedProfile`'s: the
 * speed the grip allows, then what the engine can reach, then what the brakes
 * can lose. `lapClock.test.ts` holds the two to the same lap time.
 */
export interface LapClock {
  /** The lap time of the line as it was last kept. */
  readonly lapTimeS: number
  /**
   * The lap time with `count` stations from `first` on where `x` and `y` now
   * say. Nothing is settled until `keep` or `undo`.
   */
  tryMove(first: number, count: number): number
  keep(): void
  undo(): void
}

/** Curvature below which a station is on a straight, as in `solveSpeedProfile`. */
const STRAIGHT_1PM = 1e-10

/** One value per station: `now` is the trial, `kept` the last line kept. */
interface Channel {
  now: Float64Array
  kept: Float64Array
}

export function createLapClock(x: Float64Array, y: Float64Array, envelope: KartEnvelope): LapClock {
  const count = x.length
  const channels: Channel[] = []
  const channel = () => {
    const made = { now: new Float64Array(count), kept: new Float64Array(count) }
    channels.push(made)
    return made
  }
  const segmentM = channel()
  const curvature = channel()
  const ceiling = channel()
  /** Reachable under power from the corner before, whatever the brakes say. */
  const driven = channel()
  /** Low enough to brake for the corner after, whatever the engine says. */
  const braked = channel()
  const segmentS = channel()

  const wrap = (index: number) => (index < 0 ? index + count : index >= count ? index - count : index)

  const measure = (first: number, length: number) => {
    for (let step = 0, i = wrap(first); step < length; step += 1, i = i + 1 === count ? 0 : i + 1) {
      const next = i + 1 === count ? 0 : i + 1
      const dx = x[next] - x[i]
      const dy = y[next] - y[i]
      segmentM.now[i] = Math.sqrt(dx * dx + dy * dy)
    }
  }
  const bend = (first: number, length: number) => {
    for (let step = 0, i = wrap(first); step < length; step += 1, i = i + 1 === count ? 0 : i + 1) {
      const next = i + 1 === count ? 0 : i + 1
      const previous = i === 0 ? count - 1 : i - 1
      const inX = x[i] - x[previous]
      const inY = y[i] - y[previous]
      const outX = x[next] - x[i]
      const outY = y[next] - y[i]
      const chordX = x[next] - x[previous]
      const chordY = y[next] - y[previous]
      const kappa =
        Math.abs(2 * (inX * outY - inY * outX)) /
        (segmentM.now[previous] * segmentM.now[i] * Math.sqrt(chordX * chordX + chordY * chordY))
      curvature.now[i] = kappa
      ceiling.now[i] =
        kappa > STRAIGHT_1PM
          ? Math.min(envelope.topSpeedMps, Math.sqrt(envelope.maxLateralAccelMps2 / kappa))
          : envelope.topSpeedMps
    }
  }
  const drive = (from: number, to: number) => {
    const v = driven.now[from]
    const a = driveAccelMps2(v, v * v * curvature.now[from], envelope)
    driven.now[to] = Math.min(ceiling.now[to], Math.sqrt(v * v + 2 * a * segmentM.now[from]))
  }
  const brake = (from: number, to: number) => {
    const v = braked.now[to]
    const a = brakeAccelMps2(v, v * v * curvature.now[to], envelope)
    braked.now[from] = Math.min(ceiling.now[from], Math.sqrt(v * v + 2 * a * segmentM.now[from]))
  }
  const clock = (first: number, length: number): number => {
    let gained = 0
    for (let step = 0, i = wrap(first); step < length; step += 1) {
      const next = i + 1 === count ? 0 : i + 1
      const here = Math.min(driven.now[i], braked.now[i])
      const there = Math.min(driven.now[next], braked.now[next])
      const seconds = (2 * segmentM.now[i]) / (here + there)
      segmentS.now[i] = seconds
      gained += seconds - segmentS.kept[i]
      i = next
    }
    return gained
  }

  /**
   * The whole lap, from the slowest corner round to it again. Nothing before it
   * can make the kart slower there, so once round is enough in each direction.
   */
  const wholeLap = () => {
    let slowest = 0
    for (let i = 1; i < count; i += 1) if (ceiling.now[i] < ceiling.now[slowest]) slowest = i
    driven.now[slowest] = ceiling.now[slowest]
    braked.now[slowest] = ceiling.now[slowest]
    for (let step = 1; step < count; step += 1) {
      drive(wrap(slowest + step - 1), wrap(slowest + step))
      brake(wrap(slowest - step), wrap(slowest - step + 1))
    }
  }

  let lapTimeS = 0
  let trialS = 0
  let touchedFirst = 0
  let touchedCount = 0

  const copy = (from: 'now' | 'kept', to: 'now' | 'kept') => {
    for (const each of channels)
      for (let step = 0, i = wrap(touchedFirst); step < touchedCount; step += 1) {
        each[to][i] = each[from][i]
        i = i + 1 === count ? 0 : i + 1
      }
  }

  const tryWholeLap = () => {
    touchedFirst = 0
    touchedCount = count
    measure(0, count)
    bend(0, count)
    wholeLap()
    clock(0, count)
    trialS = 0
    for (let i = 0; i < count; i += 1) trialS += segmentS.now[i]
    return trialS
  }

  tryWholeLap()
  copy('now', 'kept')
  lapTimeS = trialS

  return {
    get lapTimeS() {
      return lapTimeS
    },
    tryMove(first, moved) {
      // The curvature at a station reads both neighbours, so one more on each side.
      const from = first - 1
      const length = moved + 2
      if (length + 4 > count) return tryWholeLap()
      measure(from, moved + 1)
      bend(from, length)
      let last = from + length
      let station = wrap(from - 1)
      for (let step = 0; ; step += 1) {
        const next = station + 1 === count ? 0 : station + 1
        drive(station, next)
        station = next
        if (step >= length && driven.now[next] === driven.kept[next]) break
        if (step >= count - 4) return tryWholeLap()
        last = Math.max(last, from + step + 1)
      }
      let start = from - 1
      station = wrap(from + length)
      for (let step = 0; ; step += 1) {
        const before = station === 0 ? count - 1 : station - 1
        brake(before, station)
        station = before
        if (step >= length && braked.now[before] === braked.kept[before]) break
        if (step >= count - 4) return tryWholeLap()
        start = Math.min(start, from + length - 1 - step)
      }
      // A segment's time reads the speed at both of its ends.
      touchedFirst = start - 1
      touchedCount = last - touchedFirst + 1
      if (touchedCount >= count) return tryWholeLap()
      if (touchedFirst < 0) touchedFirst += count
      trialS = lapTimeS + clock(touchedFirst, touchedCount)
      return trialS
    },
    keep() {
      copy('now', 'kept')
      lapTimeS = trialS
    },
    undo() {
      copy('kept', 'now')
    },
  }
}
