import { describe, expect, it } from 'vitest'
import { drivenSession } from '../test/session'
import { MESSAGES } from '../i18n/messages'
import { translate } from '../i18n/translate'
import { parseGpsFile } from './gpx'
import { readCsv } from './gpsCsv'
import { PRESETS } from './presets'

const session = drivenSession(PRESETS.genk, { laps: 3 })
const startS = session.points[0].timeS
const rows = session.points.map(({ lat, lon, timeS }) => ({
  lat: lat.toFixed(7),
  lon: lon.toFixed(7),
  s: (timeS - startS).toFixed(1),
}))
type Row = (typeof rows)[number]
const file = (head: string[], row: (row: Row) => string) => [...head, ...rows.map(row)].join('\n')
const comma = (value: string) => value.replace('.', ',')

describe('a session in a CSV', () => {
  const timed: [string, string][] = [
    [
      'the time in the first column',
      file(['Time,Latitude,Longitude,Speed'], ({ s, lat, lon }) => `${s},${lat},${lon},50`),
    ],
    [
      'semicolons and decimal commas',
      file(['time;lat;lon'], ({ s, lat, lon }) => [s, lat, lon].map(comma).join(';')),
    ],
    [
      'quoted cells with decimal commas',
      file(['"time","lat","lon"'], ({ s, lat, lon }) =>
        [s, lat, lon].map((cell) => `"${comma(cell)}"`).join(),
      ),
    ],
    [
      'a preamble, a line of units, and rows without a position',
      file(
        [
          '\uFEFFSession,"Genk, dry"',
          'Driver,',
          '',
          'Timestamp (s),Lat acc (g),GPS Latitude (deg),GPS Longitude (deg)',
          's,g,deg,deg',
        ],
        ({ s, lat, lon }) => `${s},0.4,${lat},${lon}\n${s},0.5,,`,
      ),
    ],
    [
      'milliseconds, after the position',
      file(['lon\tlat\ttime_ms'], ({ s, lat, lon }) => `${lon}\t${lat}\t${Math.round(Number(s) * 1000)}`),
    ],
    [
      'a clock',
      file(['lat,lon,UTC time'], ({ s, lat, lon }) => {
        const minutes = Math.floor(Number(s) / 60)
        const seconds = (Number(s) - minutes * 60).toFixed(1).padStart(4, '0')
        return `${lat},${lon},14:${String(minutes).padStart(2, '0')}:${seconds}`
      }),
    ],
    [
      'whole dates',
      file(['lat,lon,timestamp'], ({ s, lat, lon }) =>
        [lat, lon, new Date((1_700_000_000 + Number(s)) * 1000).toISOString()].join(),
      ),
    ],
  ]

  it.each(timed)('is read whole with %s', (_, text) => {
    const { laps, driven, centerline } = parseGpsFile('session.csv', text)
    expect(laps).toBe(3)
    expect(Math.abs(driven!.timeS - session.lapTimeS)).toBeLessThan(0.3)
    // The same way up: a swapped pair of columns would mirror the track.
    expect(centerline).toEqual(
      parseGpsFile(
        'session.csv',
        file(['lat,lon'], ({ lat, lon }) => `${lat},${lon}`),
      ).centerline,
    )
  })

  it('may go without names when the position comes first', () => {
    const imported = parseGpsFile(
      'session.csv',
      file([], ({ lat, lon, s }) => `${lat},${lon},${s}`),
    )
    // Nothing says what the third column is, so there is no driven lap.
    expect(imported).toMatchObject({ laps: 3, driven: null })
  })

  it('has no driven lap when the clock counts something other than seconds', () => {
    const csv = file(['lat,lon,time'], ({ lat, lon, s }) => `${lat},${lon},${Number(s) * 1000}`)
    expect(parseGpsFile('session.csv', csv)).toMatchObject({ laps: 3, driven: null })
  })
})

describe('a CSV that does not say where the position is', () => {
  it.each([
    ['other names', file(['Y,X,time'], ({ lat, lon, s }) => `${lat},${lon},${s}`)],
    ['no names and the time first', file([], ({ s, lat, lon }) => `${s},${lat},${lon}`)],
    ['no names and dates first', file([], ({ s, lat, lon }) => `2026-12-24 10:00:${s},${lat},${lon}`)],
  ])('is refused with the names to use: %s', (_, text) => {
    expect(() => parseGpsFile('session.csv', text)).toThrow('imports.csvColumns')
  })

  it('is told which names those are, in both languages', () => {
    for (const locale of ['en', 'pt-BR'] as const)
      expect(translate(locale, 'imports.csvColumns')).toMatch(/"lat".*"lon".*"time"/)
    expect(MESSAGES['imports.csvColumns']).toBeDefined()
  })

  it('names the line that has no position on it', () => {
    expect(() => readCsv('lat,lon\n1,2\n1.0001,2\nabc,2', 10)).toThrow('imports.csvInvalidRow')
  })

  it('is not read for minutes when it is one endless line', () => {
    const started = performance.now()
    for (const cell of ['(', ',', '"', '[a'])
      expect(() => parseGpsFile('session.csv', cell.repeat(4_000_000))).toThrow(/^imports\./)
    expect(performance.now() - started).toBeLessThan(10_000)
  })
})
