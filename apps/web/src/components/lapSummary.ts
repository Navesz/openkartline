import type { LapCorner } from '../domain/corners'
import type { KartInput, SimulationResult, TrackInput } from '../domain/types'
import type { FormatNumber, Translate } from '../i18n/context'
import { formatLapTime } from '../i18n/formatNumber'
import type { MessageKey } from '../i18n/messages'

/** Where the summary says it came from, so whoever receives it can make their own. */
const APP_URL = 'https://navesz.github.io/openkartline/'

interface LapSummaryInput {
  track: TrackInput
  kart: KartInput
  result: SimulationResult
  corners: LapCorner[]
}

/**
 * The braking table as plain text, for a phone note or a message.
 *
 * Every figure goes through the formatter the table uses, so the copy cannot
 * round a lap differently from the screen it was copied from.
 */
export function lapSummary(
  { track, kart, result, corners }: LapSummaryInput,
  t: Translate,
  n: FormatNumber,
): string {
  const rows = corners.map(({ number, brake, apex, throttle }) => {
    const parts = [
      brake ? t('results.copyBrake', { distance: n(brake.distanceM) }) : t('results.copyLift'),
      t('results.copyApex', { speed: n(apex.speedMps * 3.6) }),
      ...(throttle ? [t('results.copyThrottle', { distance: n(throttle.distanceM) })] : []),
    ]
    return `${number}. ${parts.join(', ')}`
  })
  return [
    track.name,
    t('results.copyLap', { time: formatLapTime(result.lapTimeS) }),
    t('results.copyStats', {
      length: n(result.trackLengthM),
      top: n(result.maxSpeedMps * 3.6),
      slowest: n(result.minSpeedMps * 3.6),
    }),
    kartLine(kart, t, n),
    '',
    ...(rows.length ? rows : [t('results.noCorners')]),
    '',
    t(distanceNote(track)),
    t('results.copyWarning', { url: APP_URL }),
    ...(track.attribution ? [track.attribution] : []),
  ].join('\n')
}

/** Where the distances in the table count from. */
export const distanceNote = (track: TrackInput): MessageKey =>
  track.attribution ? 'results.tableNoteMapped' : 'results.tableNote'

/** The kart a lap was solved for, in one line. */
export function kartLine(kart: KartInput, t: Translate, n: FormatNumber): string {
  return t('results.kartLine', {
    power: n(kart.powerHp, Number.isInteger(kart.powerHp) ? 0 : 1),
    mass: n(kart.kartMassKg + kart.driverMassKg),
    grip: n(kart.gripCoefficient, 2),
  })
}
