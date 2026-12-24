import { describe, expect, it } from 'vitest'
import { edgeGapM } from './edgeGap'
import { minimumBendingPath } from './engine/minimumBending'
import { prepareTrackGeometry, resampleClosedSpline } from './engine/prepareTrack'
import { pathLength } from './geometry'
import { KART_HALF_WIDTH_M } from './kartModel'
import { edgeGapNotes, planRacingLine } from './plannedLine'
import { DEFAULT_KART, PRESETS } from './presets'
import { simulateInBrowser } from './simulator'
import { stationCountFor } from './stations'
import { buildCanonicalTrackGeometry } from './trackGeometry'
import type { Point, TrackInput } from './types'

const presets = Object.entries(PRESETS)
const settingsFor = (track: TrackInput, safetyMarginM = 0.15) => ({
  safetyMarginM,
  sampleCount: stationCountFor(track),
})

/**
 * The distance from a line to the edges, the slow way: every point against
 * every segment. Written apart from `edgeGapM` so the two can disagree.
 */
function bruteForceClearance(line: Point[], track: TrackInput, count = 1600): number {
  const edges = buildCanonicalTrackGeometry(track, count)
  let closest = Number.POSITIVE_INFINITY
  for (const point of resampleClosedSpline(line, count)) {
    for (const edge of [edges.left, edges.right]) {
      for (let index = 0; index < edge.length; index += 1) {
        const start = edge[index]
        const end = edge[(index + 1) % edge.length]
        const dx = end.x - start.x
        const dy = end.y - start.y
        const along = ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy || 1)
        const ratio = Math.max(0, Math.min(1, along))
        closest = Math.min(
          closest,
          Math.hypot(point.x - start.x - ratio * dx, point.y - start.y - ratio * dy),
        )
      }
    }
  }
  return closest
}

describe('the margin on the finished line', () => {
  it.each(presets)(
    '%s keeps the kart 0.80 m from both edges, half a kart included',
    (_key, track) => {
      const line = planRacingLine(track, settingsFor(track))
      expect(bruteForceClearance(line.path, track)).toBeGreaterThanOrEqual(0.8)
      expect(line.gapM).toBeGreaterThanOrEqual(0.145)
      // The fast measurement only looks at the edge beside the kart. Cut as
      // finely, the slow one has to find the same closest place.
      const count = Math.round(pathLength(line.path) / 0.5)
      expect(line.gapM! + KART_HALF_WIDTH_M).toBeCloseTo(bruteForceClearance(line.path, track, count), 9)
      expect(edgeGapNotes(line.gapM, 0.15)).toEqual([])
    },
    30_000,
  )

  it('is what the solver alone does not do: on Adria it hangs the kart over the edge', () => {
    const track = PRESETS.adria
    const { sampleCount } = settingsFor(track)
    const asked = 0.15 + KART_HALF_WIDTH_M
    const edges = buildCanonicalTrackGeometry(track, sampleCount)
    const prepared = prepareTrackGeometry(edges.left, edges.right, track.direction, {
      sampleCount,
      safetyMarginM: asked,
    })
    const { path } = minimumBendingPath(prepared, { safetyMarginM: asked, iterations: 20 })
    expect(edgeGapM(path, track)).toBeLessThan(0)
  })

  it('follows a wider margin too', () => {
    const track = PRESETS.voltaRedonda
    expect(planRacingLine(track, settingsFor(track, 1)).gapM).toBeGreaterThanOrEqual(0.995)
  })

  it('keeps the line between solves that ask for the same one, and only those', () => {
    const track = PRESETS.oval
    const first = planRacingLine(track, settingsFor(track))
    expect(planRacingLine({ ...track, name: 'Renamed' }, settingsFor(track))).toBe(first)
    expect(planRacingLine({ ...track, widthM: 10 }, settingsFor(track))).not.toBe(first)
    expect(planRacingLine(track, settingsFor(track, 0.5))).not.toBe(first)
  })
})

describe('a margin the line could not keep', () => {
  // Folds back on itself with less room than half a road on the inside, so no
  // line in it can stay clear of the drawn edge.
  const tooTight: TrackInput = {
    name: 'Too tight',
    direction: 'counterclockwise',
    widthM: 9,
    centerline: [
      { x: 0, y: 0 },
      { x: 60, y: 0 },
      { x: 63, y: 3 },
      { x: 60, y: 6 },
      { x: 0, y: 6 },
      { x: -3, y: 3 },
    ],
  }

  it('is reported on the result, with the distance that was measured', () => {
    const result = simulateInBrowser({ track: tooTight, kart: DEFAULT_KART, settings: settingsFor(tooTight) })
    expect(result.edgeGapM).toBeLessThan(0.14)
    expect(result.warnings).toEqual(expect.arrayContaining(edgeGapNotes(result.edgeGapM, 0.15)))
    expect(edgeGapNotes(result.edgeGapM, 0.15)).toHaveLength(1)
  })

  it('says how close the line comes, or how far the kart hangs over', () => {
    expect(edgeGapNotes(0.06, 0.15)).toEqual([
      { key: 'project.warningEdgeGap', params: { gap: 6, margin: 15 } },
    ])
    expect(edgeGapNotes(-0.12, 0.15)).toEqual([{ key: 'project.warningOverEdge', params: { overlap: 12 } }])
    expect(edgeGapNotes(0.15, 0.15)).toEqual([])
    expect(edgeGapNotes(null, 0.15)).toEqual([])
  })

  it('has nothing to say about a line too short to be a lap', () => {
    expect(edgeGapM([{ x: 0, y: 0 }], PRESETS.oval)).toBeNull()
    expect(
      edgeGapM(
        Array.from({ length: 12 }, () => ({ x: 1, y: 1 })),
        PRESETS.oval,
      ),
    ).toBeNull()
  })
})
