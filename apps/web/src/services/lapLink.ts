import { CIRCUITS, circuitSlug } from '../domain/circuits'
import { LocalisedError } from '../domain/localisedError'
import {
  clonePoints,
  DEFAULT_KART,
  DEFAULT_MARGIN_M,
  DEFAULT_TRACK_KEY,
  KART_PRESETS,
  kartPresetKeyFor,
  PRESETS,
  toKartInput,
} from '../domain/presets'
import { stationCountFor } from '../domain/stations'
import type { KartInput, Point, TrackInput } from '../domain/types'
import { parseProject, toProject } from './projectFile'

/**
 * A lap in the part of the address after `#`, which browsers do not send.
 *
 * Two forms, of the same parameters. A shipped circuit goes by name, short
 * enough to type: `#track=adria&kart=senior`. Any other track carries its
 * points: `#check=…&line=…&name=…&turns=cw&width=8`. What equals the app's own
 * defaults is left out. The photo is never in it, nor is any time or date.
 *
 * docs/DATA_FORMATS.md is the reference, and ADR 0006 says why it is this way.
 */
export interface SharedLap {
  track: TrackInput
  kart: KartInput
  safetyMarginM: number
}

/**
 * Longer than any link this app writes, which 500 points with every decimal
 * keep under 14,000 characters. Checked before anything is decoded.
 */
export const MAX_FRAGMENT_CHARS = 16_384

const KART_FIELDS = {
  power: 'powerHp',
  chassis: 'kartMassKg',
  driver: 'driverMassKg',
  top: 'topSpeedKph',
  grip: 'gripCoefficient',
  brake: 'brakeDecelMps2',
} as const satisfies Record<string, keyof KartInput>

/** What a lap is made of. Any one of these makes a fragment ours; the skip link's `#workspace` has none. */
const LAP_NAMES = ['track', 'line', 'points', 'kart', ...Object.keys(KART_FIELDS), 'margin']
/** What only says more about a lap. */
const DETAIL_NAMES = ['name', 'turns', 'width', 'credit']
/** All that a link still short enough to type by hand has in it. */
const TYPED_NAMES = ['track', 'kart']

const corrupt = () => new LocalisedError({ key: 'share.linkDamaged' })

/** The name a preset goes by in an address. The Aurora circuit's key is not its name. */
const linkName = (key: string) => (key === 'technical' ? 'aurora' : circuitSlug(key))

const findKey = (keys: string[], name: string) =>
  keys.find((candidate) => linkName(candidate) === name.toLowerCase())

function keyNamed(keys: string[], name: string): string {
  const key = findKey(keys, name)
  if (key === undefined) throw new LocalisedError({ key: 'share.linkUnknownName' })
  return key
}

/** The circuit a link names, or why there is none to open. */
function circuitNamed(name: string | null): TrackInput {
  if (name === null) return PRESETS[DEFAULT_TRACK_KEY]
  const key = keyNamed([...Object.keys(PRESETS), ...Object.keys(CIRCUITS)], name)
  if (!(key in PRESETS)) throw new LocalisedError({ key: 'share.circuitNotFetched' })
  return PRESETS[key]
}

/**
 * Whether a fragment names a circuit whose shape has not been fetched yet.
 * Whoever reads it has to wait for `loadCircuits` first.
 */
export function namesUnfetchedCircuit(fragment: string): boolean {
  const name = new URLSearchParams(fragment.replace(/^#/, '').slice(0, MAX_FRAGMENT_CHARS)).get('track')
  const key = name === null ? undefined : findKey(Object.keys(CIRCUITS), name)
  return key !== undefined && !(key in PRESETS)
}

/** Base64's digits, in the order and with the two substitutes that addresses allow. */
const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

/**
 * Points in centimetres, each as its step from the one before, in the
 * variable-length digits source maps use: five bits to a character, and a sixth
 * that says there is more. A step of up to 5 m takes two characters.
 */
function encodeSteps(points: Point[]): string {
  let encoded = ''
  let previous = { x: 0, y: 0 }
  const add = (step: number) => {
    let rest = step < 0 ? -step * 2 + 1 : step * 2
    do {
      const more = rest >= 32
      encoded += DIGITS[(rest % 32) + (more ? 32 : 0)]
      rest = Math.floor(rest / 32)
    } while (rest > 0)
  }
  for (const point of points) {
    const at = { x: Math.round(point.x * 100), y: Math.round(point.y * 100) }
    add(at.x - previous.x)
    add(at.y - previous.y)
    previous = at
  }
  return encoded
}

function decodeSteps(encoded: string): Point[] {
  const steps: number[] = []
  let value = 0
  let scale = 1
  for (const character of encoded) {
    const digit = DIGITS.indexOf(character)
    if (digit < 0 || scale > Number.MAX_SAFE_INTEGER / 1024) throw corrupt()
    value += (digit % 32) * scale
    scale *= 32
    if (digit >= 32) continue
    steps.push(value % 2 ? -(value - 1) / 2 : value / 2)
    value = 0
    scale = 1
  }
  if (scale !== 1 || steps.length % 2) throw corrupt()
  const points: Point[] = []
  let x = 0
  let y = 0
  for (let index = 0; index < steps.length; index += 2) {
    x += steps[index]
    y += steps[index + 1]
    points.push({ x: x / 100, y: y / 100 })
  }
  return points
}

const isToTheCentimetre = ({ x, y }: Point) =>
  Math.round(x * 100) / 100 === x && Math.round(y * 100) / 100 === y

/**
 * Points with more decimals than a centimetre, as the numbers they are. A
 * project file may hold any, and rounding them would give whoever opens the
 * link another lap time than whoever sent it.
 */
function encodeExact(points: Point[]): string {
  const bytes = new DataView(new ArrayBuffer(points.length * 16))
  points.forEach(({ x, y }, index) => {
    bytes.setFloat64(index * 16, x, true)
    bytes.setFloat64(index * 16 + 8, y, true)
  })
  const text = String.fromCharCode(...new Uint8Array(bytes.buffer))
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function decodeExact(encoded: string): Point[] {
  let text: string
  try {
    text = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'))
  } catch {
    throw corrupt()
  }
  if (text.length % 16) throw corrupt()
  const bytes = new DataView(Uint8Array.from(text, (character) => character.charCodeAt(0)).buffer)
  return Array.from({ length: text.length / 16 }, (_, index) => ({
    x: bytes.getFloat64(index * 16, true),
    y: bytes.getFloat64(index * 16 + 8, true),
  }))
}

/**
 * FNV-1a over everything else we put in the link. One lost or changed character
 * would otherwise open as another track, and nothing on screen would say so.
 * What somebody else's tracker adds to the end is not ours to refuse.
 */
function checkOf(params: URLSearchParams): string {
  let hash = 0x811c9dc5
  for (const [name, value] of params) {
    if (!LAP_NAMES.includes(name) && !DETAIL_NAMES.includes(name)) continue
    for (const character of `${name}=${value};`)
      hash = Math.imul(hash ^ character.codePointAt(0)!, 0x01000193) >>> 0
  }
  return hash.toString(36)
}

/** The shipped circuit a track has the shape of, whatever else was changed about it. */
function presetShapedLike(track: TrackInput, presets: Record<string, TrackInput>): string | null {
  const same = Object.keys(presets).find((key) => {
    const { centerline } = presets[key]
    return (
      centerline.length === track.centerline.length &&
      centerline.every(
        ({ x, y }, index) => x === track.centerline[index].x && y === track.centerline[index].y,
      )
    )
  })
  return same ?? null
}

/** The fragment for a lap, without the `#`. */
export function lapFragment({ track, kart, safetyMarginM }: SharedLap, presets = PRESETS): string {
  const params = new URLSearchParams()
  const shape = presetShapedLike(track, presets)
  const drawn = shape === null ? null : presets[shape]
  if (shape === null) {
    const plain = track.centerline.every(isToTheCentimetre)
    params.set(plain ? 'line' : 'points', (plain ? encodeSteps : encodeExact)(track.centerline))
  } else {
    params.set('track', linkName(shape))
  }
  if (track.name !== drawn?.name) params.set('name', track.name)
  if (track.direction !== drawn?.direction)
    params.set('turns', track.direction === 'clockwise' ? 'cw' : 'ccw')
  if (track.widthM !== drawn?.widthM) params.set('width', String(track.widthM))
  // The credit goes where the shape goes: sending the link hands the shape on.
  // A circuit that goes by name has its own at the other end.
  if (track.attribution && !drawn?.attribution) params.set('credit', track.attribution)

  const kartKey = kartPresetKeyFor(kart)
  if (kartKey) params.set('kart', linkName(kartKey))
  else
    for (const [name, field] of Object.entries(KART_FIELDS))
      if (kart[field] !== DEFAULT_KART[field]) params.set(name, String(kart[field]))
  if (safetyMarginM !== DEFAULT_MARGIN_M) params.set('margin', String(safetyMarginM))
  if ([...params.keys()].every((name) => TYPED_NAMES.includes(name))) return params.toString()
  // First, so that a link cut anywhere after it still has it, and is refused.
  return `check=${checkOf(params)}&${params}`
}

/**
 * The lap a fragment holds, or `null` when it is not one of ours. Throws a
 * `LocalisedError` for one that is ours and cannot be opened.
 *
 * Whatever it says goes through the same reader as a project file, so a link
 * cannot bring in anything a file could not.
 */
export function readLapFragment(fragment: string): SharedLap | null {
  const text = fragment.replace(/^#/, '')
  if (!new RegExp(`(^|&)(${[...LAP_NAMES, 'check'].join('|')})=`).test(text)) return null
  if (text.length > MAX_FRAGMENT_CHARS) throw new LocalisedError({ key: 'share.linkTooLong' })
  const params = new URLSearchParams(text)

  const steps = params.get('line')
  const exact = params.get('points')
  const check = params.get('check')
  // A link typed by hand has none, and none is asked of it unless it has points.
  if (check === null ? steps !== null || exact !== null : check !== checkOf(params)) throw corrupt()
  let drawn: TrackInput
  if (steps === null && exact === null) {
    const preset = circuitNamed(params.get('track'))
    drawn = { ...preset, centerline: clonePoints(preset.centerline) }
  } else {
    drawn = {
      name: '',
      direction: 'clockwise',
      widthM: NaN,
      centerline: steps === null ? decodeExact(exact!) : decodeSteps(steps),
    }
  }

  const number = (name: string, otherwise: number) => {
    const value = params.get(name)
    return value === null ? otherwise : value.trim() ? Number(value) : NaN
  }
  const turns = params.get('turns')
  if (turns !== null && turns !== 'cw' && turns !== 'ccw') throw corrupt()
  const track: TrackInput = {
    ...drawn,
    name: params.get('name') ?? drawn.name,
    direction: turns === null ? drawn.direction : turns === 'cw' ? 'clockwise' : 'counterclockwise',
    widthM: number('width', drawn.widthM),
    // The licence of a listed circuit is not for a link to change.
    ...(params.has('credit') && !drawn.attribution ? { attribution: params.get('credit')! } : {}),
  }
  const kartName = params.get('kart')
  const kart =
    kartName === null
      ? { ...DEFAULT_KART }
      : toKartInput(KART_PRESETS[keyNamed(Object.keys(KART_PRESETS), kartName)])
  for (const [name, field] of Object.entries(KART_FIELDS)) kart[field] = number(name, kart[field])

  const settings = { safetyMarginM: number('margin', DEFAULT_MARGIN_M), sampleCount: stationCountFor(track) }
  const read = parseProject(JSON.stringify(toProject(track, kart, settings).project))
  return { track: read.track, kart: read.kart, safetyMarginM: read.settings.safetyMarginM }
}

/**
 * What the address bar may say about the lap on screen: the names of what was
 * picked from the app's own lists, and nothing somebody typed, drove or drew,
 * because an address ends up in the browser's history unasked. Empty for the
 * lap the app opens on, and for one those names do not describe.
 */
export function addressFragment(lap: SharedLap, presets = PRESETS): string {
  const fragment = lapFragment(lap, presets)
  const names = [...new URLSearchParams(fragment).keys()]
  if (names.some((name) => name !== 'track' && name !== 'kart')) return ''
  return fragment === `track=${linkName(DEFAULT_TRACK_KEY)}` ? '' : fragment
}
