import { LocalisedError } from './localisedError'

/** A place on Earth as a file gives it, in degrees. */
export interface LatLon {
  lat: number
  lon: number
  /** Seconds, counted from anywhere, when the file says. */
  timeS?: number
}

/** Loggers put a few lines about the session above the names of the columns. */
const HEADER_WITHIN_LINES = 60
/** A line longer than this names nothing. */
const HEADER_CHARS = 10_000
/** No kart track is this many degrees across: 0.2 is 22 km of latitude. */
const WIDEST_TRACE_DEG = 0.2

/** Words that say which receiver or unit, and not which quantity. */
const FILLER = /\b(gps|gnss|position|pos|decimal|degrees|deg|wgs84|utc|unix|seconds|sec|s|ms)\b/g
const LATITUDE = ['lat', 'latitude']
const LONGITUDE = ['lon', 'lng', 'long', 'longitude']
/** Best first. "Lap time" is not one of them: it starts again every lap. */
const TIME = ['timestamp', 'time', 'date time', 'datetime', 'elapsed time', 'elapsed', '']

/** "GPS Latitude (deg)" is "latitude", and "Lat acc" stays "lat acc". */
const quantity = (name: string) =>
  name
    .toLowerCase()
    .replace(/\([^()]*\)|\[[^[\]]*\]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(FILLER, ' ')
    .replace(/ +/g, ' ')
    .trim()

/** The cells of a line, with whatever is between quotes kept in one piece. */
function cellsOf(line: string, separator: string): string[] {
  if (!line.includes('"')) return line.split(separator).map((cell) => cell.trim())
  const cells = ['']
  let quoted = false
  for (const character of line) {
    if (character === '"') quoted = !quoted
    else if (character === separator && !quoted) cells.push('')
    else cells[cells.length - 1] += character
  }
  return cells.map((cell) => cell.trim())
}

/** Half of the world writes 51,5 where the other half writes 51.5. */
const numberOf = (cell: string | undefined) =>
  cell ? Number(/^[+-]?\d+,\d+$/.test(cell) ? cell.replace(',', '.') : cell) : NaN

/** Seconds out of a count, a clock such as 14:03:21.5, or a whole date. */
function secondsOf(cell: string | undefined, inMilliseconds: boolean): number {
  if (!cell) return NaN
  const count = numberOf(cell)
  // A count past the year 5000 in seconds is today in milliseconds.
  if (!Number.isNaN(count)) return inMilliseconds || count > 1e11 ? count / 1000 : count
  const clock = cell.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2}(?:[.,]\d+)?)$/)
  if (clock) return Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + numberOf(clock[3])
  return Date.parse(cell) / 1000
}

interface Columns {
  lat: number
  lon: number
  time: number
  timeInMilliseconds: boolean
}

/** Which column holds what, by the names on a line, or `null` when that line does not say. */
function columnsNamedBy(cells: string[]): Columns | null {
  const names = cells.map(quantity)
  const lat = names.findIndex((name) => LATITUDE.includes(name))
  const lon = names.findIndex((name) => LONGITUDE.includes(name))
  if (lat < 0 || lon < 0) return null
  const time = TIME.map((name) =>
    cells.findIndex((cell, index) => names[index] === name && /time|stamp|elapsed|unix|utc/i.test(cell)),
  ).find((index) => index >= 0)
  return {
    lat,
    lon,
    time: time ?? -1,
    timeInMilliseconds: time !== undefined && /\bms\b|millis/i.test(cells[time].replaceAll('_', ' ')),
  }
}

/**
 * Track points from a CSV file.
 *
 * The columns are found by name, wherever they are. Without a line of names the
 * first two have to be latitude and longitude: guessing at any other order would
 * bring in a track that is mirrored, and nothing on screen would say so.
 */
export function readCsv(text: string, mostPoints: number): LatLon[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const separatorOf = (line: string) => (line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',')
  const unknown = () => new LocalisedError({ key: 'imports.csvColumns' })

  let columns: Columns | null = null
  let header = -1
  for (let index = 0; index < Math.min(lines.length, HEADER_WITHIN_LINES) && !columns; index += 1) {
    const line = lines[index]
    if (line.length <= HEADER_CHARS) columns = columnsNamedBy(cellsOf(line, separatorOf(line)))
    if (columns) header = index
  }
  const named = columns !== null
  const {
    lat: latAt,
    lon: lonAt,
    time: timeAt,
    timeInMilliseconds,
  } = columns ?? {
    lat: 0,
    lon: 1,
    time: -1,
    timeInMilliseconds: false,
  }

  const points: LatLon[] = []
  let separator = ''
  for (let index = header + 1; index < lines.length && points.length <= mostPoints; index += 1) {
    const line = lines[index]
    if (!line.trim()) continue
    separator ||= named ? separatorOf(lines[header]) : separatorOf(line)
    const cells = cellsOf(line, separator)
    const lat = numberOf(cells[latAt])
    const lon = numberOf(cells[lonAt])
    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      // Under the names there may be a line of units, and a logger that writes
      // down other sensors too leaves the position empty between two of them.
      if (named && (!points.length || (!cells[latAt] && !cells[lonAt]))) continue
      if (!points.length) throw unknown()
      throw new LocalisedError({ key: 'imports.csvInvalidRow', params: { line: index + 1 } })
    }
    const timeS = timeAt < 0 ? NaN : secondsOf(cells[timeAt], timeInMilliseconds)
    points.push(Number.isFinite(timeS) ? { lat, lon, timeS } : { lat, lon })
  }
  if (!named && !couldBeOneTrack(points)) throw unknown()
  return points
}

/** Whether the first two columns can have been a latitude and a longitude after all. */
function couldBeOneTrack(points: LatLon[]): boolean {
  const spread = (values: number[]) =>
    values.reduce((most, value) => Math.max(most, value), -Infinity) -
    values.reduce((least, value) => Math.min(least, value), Infinity)
  return (
    points.length < 2 ||
    (spread(points.map(({ lat }) => lat)) < WIDEST_TRACE_DEG &&
      spread(points.map(({ lon }) => lon)) < WIDEST_TRACE_DEG &&
      points.every(({ lat, lon }) => Math.abs(lat) <= 90 && Math.abs(lon) <= 180))
  )
}
