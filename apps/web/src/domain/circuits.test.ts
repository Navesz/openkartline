import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseProject } from '../services/projectFile'
import { CIRCUITS, circuitSlug } from './circuits'
import { catmullRomClosed, pathLength, segmentsIntersect } from './geometry'
import {
  DEFAULT_KART,
  DEFAULT_MARGIN_M,
  KART_PRESETS,
  PRESETS,
  toKartInput,
  widthIsEstimate,
} from './presets'
import { simulateInBrowser } from './simulator'
import { stationCountFor } from './stations'
import { buildCanonicalTrackGeometry } from './trackGeometry'
import { validateSimulationInput } from './validation'

const TRACKS_DIR = resolve(import.meta.dirname, '../../../../examples/tracks')
const fileOf = (key: string) => readFileSync(resolve(TRACKS_DIR, `${circuitSlug(key)}.okl.json`), 'utf-8')

interface Source {
  way: number
  published_length_m: number
  published_by: string
  direction_from: string
  note?: string
}
const sources = JSON.parse(readFileSync(resolve(TRACKS_DIR, 'sources.json'), 'utf-8')) as Record<
  string,
  Source
>

const circuits = Object.keys(CIRCUITS)

describe('the real circuits', () => {
  it('are the files in examples/tracks, one for one, with a source for each', () => {
    const files = readdirSync(TRACKS_DIR)
      .filter((name) => name.endsWith('.okl.json') && name !== 'circuito-aurora.okl.json')
      .map((name) => name.replace('.okl.json', ''))
      .sort()
    expect(circuits.map(circuitSlug).sort()).toEqual(files)
    expect(Object.keys(sources).sort()).toEqual(files)
  })

  it.each(circuits)('%s is what its project file says, name and credit included', (key) => {
    const { track } = parseProject(fileOf(key))
    expect(PRESETS[key]).toEqual(track)
    expect(track.attribution).toBe('© OpenStreetMap contributors · ODbL 1.0')
    // The map gives none, and the app says so for as long as it is this one.
    expect(widthIsEstimate(track)).toBe(true)
    expect(CIRCUITS[key].country).toMatch(/^[A-Z]{2}$/)
  })

  it.each(circuits)(
    '%s is as long as its owner or its federation says, within 5%%, or says why not',
    (key) => {
      const lengthM = pathLength(catmullRomClosed(PRESETS[key].centerline))
      const { published_length_m, note } = sources[circuitSlug(key)]
      const off = Math.abs(lengthM / published_length_m - 1)
      if (off > 0.05) expect(note, `${Math.round(lengthM)} m against ${published_length_m} m`).toBeTruthy()
      else expect(note).toBeUndefined()
    },
  )

  it.each(circuits)('%s has edges that never cross themselves, which the Python engine refuses', (key) => {
    // A point every 11 m or so was too coarse for one hairpin at Larkhall and
    // one at Campillos: the inside edge looped. Of the two engines only Python
    // looks for that, and only on the edge as it resamples it.
    const track = PRESETS[key]
    const { left, right } = buildCanonicalTrackGeometry(track, stationCountFor(track))
    for (const edge of [left, right])
      for (let i = 0; i < edge.length; i += 1)
        for (let j = i + 2; j < edge.length; j += 1) {
          if (i === 0 && j === edge.length - 1) continue
          if (segmentsIntersect(edge[i], edge[i + 1], edge[j], edge[(j + 1) % edge.length]))
            expect.fail(`segments ${i} and ${j} of ${edge.length} cross`)
        }
  })

  it.each(circuits)('%s solves with both reference karts and nothing to warn about', (key) => {
    const track = PRESETS[key]
    const settings = { safetyMarginM: DEFAULT_MARGIN_M, sampleCount: stationCountFor(track) }
    for (const kart of [DEFAULT_KART, toKartInput(KART_PRESETS.senior)]) {
      expect(validateSimulationInput(track, kart, settings)).toEqual([])
      const result = simulateInBrowser({ track, kart, settings })
      expect(result.solver).toBe('browser-minimum-bending-v1')
      expect(result.edgeGapM).toBeGreaterThan(DEFAULT_MARGIN_M - 0.006)
      expect(result.warnings.map((note) => 'key' in note && note.key)).not.toEqual(
        expect.arrayContaining([expect.stringMatching(/warning(EdgeGap|OverEdge|SolverFallback)/)]),
      )
      // Slower than a car and faster than a bicycle, all the way round.
      const averageKph = (result.trackLengthM / result.lapTimeS) * 3.6
      expect(averageKph).toBeGreaterThan(45)
      expect(averageKph).toBeLessThan(110)
    }
  })
})
