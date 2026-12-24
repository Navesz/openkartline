import { describe, expect, it } from 'vitest'
import { createEdgeGuard, edgeGapM, keepsMargin } from './edgeGap'
import { KART_HALF_WIDTH_M } from './kartModel'
import { PRESETS } from './presets'
import { buildCanonicalTrackGeometry } from './trackGeometry'
import { normalAt } from './geometry'

describe('the guard and the measurement', () => {
  // Larkhall and Campillos have corners tight enough for the inside edge to
  // come to a point, which is where the two could disagree.
  it.each(['larkhall', 'campillos', 'oval'])('agree on lines all over the road of %s', (key) => {
    const track = PRESETS[key]
    const { center } = buildCanonicalTrackGeometry(track, 1200)
    const clearanceM = 0.15 + KART_HALF_WIDTH_M
    const isClear = createEdgeGuard(track, center, clearanceM)
    let clear = 0
    let refused = 0
    for (let shiftM = -track.widthM / 2; shiftM <= track.widthM / 2; shiftM += 0.25) {
      const line = center.map((point, index) => {
        const normal = normalAt(center, index)
        return { x: point.x + shiftM * normal.x, y: point.y + shiftM * normal.y }
      })
      const allClear = line.every(({ x, y }, index) => isClear(index, x, y))
      const gapM = edgeGapM(line, track)!
      // A yes from the guard is a promise. A no may be up to 2 cm too careful.
      if (allClear) expect(gapM, `${shiftM} m`).toBeGreaterThan(0.15 - 0.005)
      else expect(gapM, `${shiftM} m`).toBeLessThan(0.15 + 0.02)
      if (allClear) clear += 1
      else refused += 1
    }
    expect(clear).toBeGreaterThan(0)
    expect(refused).toBeGreaterThan(0)
  })

  it('call the margin kept until it is short by more than half a centimetre', () => {
    expect(keepsMargin(0.15, 0.15)).toBe(true)
    expect(keepsMargin(0.1451, 0.15)).toBe(true)
    expect(keepsMargin(0.1449, 0.15)).toBe(false)
    expect(keepsMargin(-0.2, 0)).toBe(false)
    expect(keepsMargin(null, 0)).toBe(false)
  })
})
