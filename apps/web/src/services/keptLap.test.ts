import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_KART, PRESETS } from '../domain/presets'
import { keepLap, keptLap, type KeptLap } from './keptLap'

const lap: KeptLap = {
  track: {
    name: 'Tuesday, second session',
    direction: 'clockwise',
    widthM: 9,
    centerline: PRESETS.oval.centerline.map(({ x, y }) => ({ x: x + 0.12, y })),
  },
  kart: { ...DEFAULT_KART, driverMassKg: 81.5 },
  safetyMarginM: 0.3,
  driven: { timeS: 61.4, laps: 7 },
}

afterEach(() => {
  vi.restoreAllMocks()
  window.sessionStorage.clear()
})

describe('the lap a tab is left with', () => {
  it('comes back whole, and is gone once it is let go', () => {
    expect(keptLap()).toBeNull()
    keepLap(lap)
    expect(keptLap()).toEqual(lap)
    keepLap(null)
    expect(keptLap()).toBeNull()
  })

  it('is kept nowhere that outlives the tab', () => {
    const before = { ...window.localStorage }
    keepLap(lap)
    expect({ ...window.localStorage }).toEqual(before)
  })

  it('is not brought back out of something else', () => {
    for (const stored of ['', '{', 'null', '{"project":{}}', '[]', '{"project":{"schema_version":"9"}}']) {
      window.sessionStorage.setItem('okl.lap', stored)
      expect(keptLap(), stored).toBeNull()
    }
    keepLap(lap)
    const kept = JSON.parse(window.sessionStorage.getItem('okl.lap')!) as { driven: unknown }
    for (const driven of [
      null,
      3,
      { timeS: -1, laps: 2 },
      { timeS: 60, laps: 0.5 },
      { timeS: '60', laps: 1 },
    ]) {
      window.sessionStorage.setItem('okl.lap', JSON.stringify({ ...kept, driven }))
      expect(keptLap()!.driven).toBeNull()
    }
  })

  it('stops nobody when the browser has no room or no storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    expect(() => keepLap(lap)).not.toThrow()
    expect(keptLap()).toBeNull()
  })
})
