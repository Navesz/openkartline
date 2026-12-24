import defaultCircuit from '../../../../examples/tracks/le-mans.okl.json' with { type: 'json' }
import type { MessageKey } from '../i18n/messages'
import { CIRCUITS, circuitSlug } from './circuits'
import type { CircuitFile } from './circuitShapes'
import type { KartInput, Point, TrackInput } from './types'

export const DEFAULT_KART: KartInput = {
  powerHp: 13,
  kartMassKg: 115,
  driverMassKg: 75,
  topSpeedKph: 82,
  gripCoefficient: 1.05,
  brakeDecelMps2: 7.5,
}

/** The driver's own buffer to the edge, on top of half a kart, in metres. */
export const DEFAULT_MARGIN_M = 0.15

/** The circuit the app opens on: a real one, so the first lap on screen is of a place. */
export const DEFAULT_TRACK_KEY = 'leMans'

/** How wide every circuit in the list is drawn, because the map does not say. */
export const MAPPED_WIDTH_M = 8

/** Whether a track that came from the map still has the width we gave it. */
export const widthIsEstimate = ({ attribution, widthM }: TrackInput) =>
  !!attribution && widthM === MAPPED_WIDTH_M

const circuitTrack = (key: string, file: CircuitFile): TrackInput => ({
  name: CIRCUITS[key].name,
  direction: file.direction === 'clockwise' ? 'clockwise' : 'counterclockwise',
  widthM: file.width_m,
  attribution: file.attribution,
  centerline: file.raw_centerline.map(([x, y]) => ({ x, y })),
})

/**
 * Every circuit whose shape is here. It starts with the made-up ones and the one
 * the app opens on, and `loadCircuits` replaces it with the full list, so read it
 * when it is needed and do not keep a copy. Components follow it with
 * `useCircuits`.
 */
export let PRESETS: Record<string, TrackInput> = {
  [DEFAULT_TRACK_KEY]: circuitTrack(DEFAULT_TRACK_KEY, defaultCircuit.track),
  technical: {
    name: 'Aurora Circuit',
    direction: 'clockwise',
    widthM: 8,
    centerline: [
      { x: 5, y: 50 },
      { x: 12, y: 23 },
      { x: 35, y: 8 },
      { x: 68, y: 7 },
      { x: 92, y: 21 },
      { x: 99, y: 43 },
      { x: 86, y: 59 },
      { x: 66, y: 52 },
      { x: 53, y: 65 },
      { x: 66, y: 83 },
      { x: 47, y: 96 },
      { x: 22, y: 89 },
      { x: 26, y: 69 },
    ],
  },
  oval: {
    name: 'Validation Oval',
    direction: 'clockwise',
    widthM: 9,
    centerline: [
      { x: 10, y: 50 },
      { x: 17, y: 25 },
      { x: 35, y: 12 },
      { x: 70, y: 12 },
      { x: 91, y: 27 },
      { x: 96, y: 50 },
      { x: 90, y: 73 },
      { x: 69, y: 87 },
      { x: 34, y: 87 },
      { x: 16, y: 74 },
    ],
  },
  hairpin: {
    name: 'Hairpin Complex',
    direction: 'counterclockwise',
    widthM: 7,
    centerline: [
      { x: 8, y: 76 },
      { x: 9, y: 25 },
      { x: 27, y: 10 },
      { x: 70, y: 10 },
      { x: 91, y: 23 },
      { x: 91, y: 43 },
      { x: 77, y: 50 },
      { x: 56, y: 43 },
      { x: 42, y: 50 },
      { x: 45, y: 69 },
      { x: 72, y: 78 },
      { x: 73, y: 92 },
      { x: 39, y: 94 },
      { x: 22, y: 83 },
    ],
  },
}

/**
 * Coherent kart categories, so the editor cannot be used to build a machine
 * that does not exist — 80 hp paired with an 82 km/h top speed was the failure
 * mode these replace.
 *
 * Power and class minimum weight are published figures (Rotax and IAME
 * datasheets, Motorsport UK 2026 yearbook, CIK-FIA technical regulations for
 * Superkart). Top speeds are engineering estimates, and every grip and braking
 * value is an estimate: nobody publishes them. Single-speed karts brake on the
 * rear axle only, which is why their braking sits well below their cornering
 * grip; KZ and Superkart add front brakes and close that gap.
 *
 * These want a review against the current season's regulations before anyone
 * treats them as authoritative. See docs/PHYSICS.md.
 */
export interface KartPreset extends KartInput {
  labelKey: MessageKey
}

export const KART_PRESETS: Record<string, KartPreset> = {
  rentalIndoor: {
    labelKey: 'presets.rentalIndoor.label',
    powerHp: 15,
    kartMassKg: 186,
    driverMassKg: 75,
    topSpeedKph: 60,
    gripCoefficient: 0.85,
    brakeDecelMps2: 6,
  },
  rentalOutdoor: {
    labelKey: 'presets.rentalOutdoor.label',
    powerHp: 12,
    kartMassKg: 159,
    driverMassKg: 75,
    topSpeedKph: 78,
    gripCoefficient: 0.95,
    brakeDecelMps2: 7,
  },
  cadete: {
    labelKey: 'presets.cadete.label',
    powerHp: 9.5,
    kartMassKg: 65,
    driverMassKg: 40,
    topSpeedKph: 88,
    gripCoefficient: 1.35,
    brakeDecelMps2: 9,
  },
  junior: {
    labelKey: 'presets.junior.label',
    powerHp: 23,
    kartMassKg: 85,
    driverMassKg: 60,
    topSpeedKph: 115,
    gripCoefficient: 1.5,
    brakeDecelMps2: 10,
  },
  senior: {
    labelKey: 'presets.senior.label',
    powerHp: 30,
    kartMassKg: 85,
    driverMassKg: 77,
    topSpeedKph: 120,
    gripCoefficient: 1.6,
    brakeDecelMps2: 11,
  },
  shifter: {
    labelKey: 'presets.shifter.label',
    powerHp: 50,
    kartMassKg: 95,
    driverMassKg: 85,
    topSpeedKph: 145,
    gripCoefficient: 1.7,
    brakeDecelMps2: 15,
  },
  superkart: {
    labelKey: 'presets.superkart.label',
    powerHp: 95,
    kartMassKg: 133,
    driverMassKg: 85,
    topSpeedKph: 175,
    gripCoefficient: 1.8,
    brakeDecelMps2: 18,
  },
}

/** Strip the presentation fields, leaving only what the solver models. */
export function toKartInput(preset: KartPreset): KartInput {
  const { labelKey, ...values } = preset
  void labelKey
  return values
}

const watching = new Set<() => void>()
let loading: Promise<void> | null = null

/** Told each time shapes arrive. Returns how to stop. */
export function watchCircuits(changed: () => void): () => void {
  watching.add(changed)
  return () => watching.delete(changed)
}

/**
 * Fetch the shapes of the real circuits, once. Rejects when they cannot be
 * fetched, and may then be asked again.
 */
export function loadCircuits(): Promise<void> {
  loading ??= import('./circuitShapes').then(
    ({ CIRCUIT_FILES }) => {
      const shapes = Object.keys(CIRCUITS)
        .filter((key) => !(key in PRESETS))
        .map((key) => [key, circuitTrack(key, CIRCUIT_FILES[circuitSlug(key)])])
      PRESETS = { ...PRESETS, ...Object.fromEntries(shapes) }
      watching.forEach((changed) => changed())
    },
    (error: unknown) => {
      loading = null
      throw error
    },
  )
  return loading
}

/**
 * Whether two tracks are the same circuit with a point or two moved, rather
 * than two circuits.
 *
 * Every edit keeps the points it does not touch as they were, and every loader
 * makes new ones, so a track that shares at least half of its points came from
 * the other by editing.
 */
export function sharesLayout(a: TrackInput, b: TrackInput): boolean {
  const points = new Set(a.centerline)
  const shared = b.centerline.filter((point) => points.has(point)).length
  return shared * 2 >= Math.max(a.centerline.length, b.centerline.length)
}

/**
 * The preset key a track currently matches, or `''` for one that is not a
 * preset any more -- imported, traced from GPS, edited away from it, or
 * carrying a background photo none of the presets ship with.
 *
 * Derived rather than remembered. The key used to be state the picker was told
 * about at each load, which undo and redo never reconciled: loading Technical,
 * loading Oval, then undoing gave back Technical's geometry under a picker
 * still reading "Oval".
 *
 * Every field is compared, not just the geometry. A track carrying a calibrated
 * satellite photo is not the preset it started from, since no preset ships
 * with one. Naming the preset anyway used to leave the picker one click from
 * throwing that photo away, when re-selecting a preset loaded a fresh copy with
 * no image; loading a preset now keeps the photo. `attribution` likewise -- a
 * circuit stripped of its ODbL credit is not the circuit the picker would be
 * naming.
 */
export function trackPresetKeyFor(track: TrackInput, presets = PRESETS): string {
  if (track.background) return ''
  const entry = Object.entries(presets).find(
    ([, preset]) =>
      preset.name === track.name &&
      preset.direction === track.direction &&
      preset.widthM === track.widthM &&
      preset.attribution === track.attribution &&
      preset.centerline.length === track.centerline.length &&
      preset.centerline.every(
        (point, index) => point.x === track.centerline[index].x && point.y === track.centerline[index].y,
      ),
  )
  return entry ? entry[0] : ''
}

/**
 * The preset key a kart currently matches, or `''` for a custom one.
 *
 * The picker was uncontrolled, so it went on naming a category after the
 * values under it had been edited away from it -- and after a project load
 * replaced them outright. Deriving the label from the values means it can only
 * say what is true.
 */
export function kartPresetKeyFor(kart: KartInput): string {
  const entry = Object.entries(KART_PRESETS).find(([, preset]) => sameKart(toKartInput(preset), kart))
  return entry ? entry[0] : ''
}

const sameKart = (a: KartInput, b: KartInput) =>
  a.powerHp === b.powerHp &&
  a.kartMassKg === b.kartMassKg &&
  a.driverMassKg === b.driverMassKg &&
  a.topSpeedKph === b.topSpeedKph &&
  a.gripCoefficient === b.gripCoefficient &&
  a.brakeDecelMps2 === b.brakeDecelMps2

/** Whether this is the kart the app opens with, which is an example and not a class. */
export const isExampleKart = (kart: KartInput) => sameKart(DEFAULT_KART, kart)

export const clonePoints = (points: Point[]): Point[] => points.map((point) => ({ ...point }))
