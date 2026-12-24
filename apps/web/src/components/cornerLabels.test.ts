import { describe, expect, it } from 'vitest'
import { lapCorners } from '../domain/corners'
import { distance } from '../domain/geometry'
import { DEFAULT_KART, KART_PRESETS, PRESETS, toKartInput } from '../domain/presets'
import { simulateInBrowser } from '../domain/simulator'
import { stationCountFor } from '../domain/stations'
import { placeCornerLabels, startLabelSide } from './cornerLabels'

const laps = Object.entries(PRESETS).flatMap(([key, track]) =>
  [DEFAULT_KART, toKartInput(KART_PRESETS.senior)].map((kart) => ({ key, track, kart })),
)

describe('where the corner numbers go', () => {
  it.each(laps)('on $key they cover neither the road nor each other', ({ track, kart }) => {
    const { samples } = simulateInBrowser({
      track,
      kart,
      settings: { safetyMarginM: 0.15, sampleCount: stationCountFor(track) },
    })
    const xs = track.centerline.map((point) => point.x)
    const ys = track.centerline.map((point) => point.y)
    // An 11 px number on a map 770 px wide and 480 px high, fitted to the track.
    const scale = Math.min(
      770 / (Math.max(...xs) - Math.min(...xs) + 28),
      480 / (Math.max(...ys) - Math.min(...ys) + 28),
    )
    const radius = 11 / scale
    const labels = placeCornerLabels(lapCorners(samples), samples, track.widthM / 2, radius)

    expect(labels.length).toBeGreaterThan(2)
    labels.forEach(({ position }, index) => {
      const toRoad =
        Math.min(...samples.map((sample) => distance(sample.center, position))) - track.widthM / 2
      expect(toRoad).toBeGreaterThan(radius * 0.7)
      for (const other of labels.slice(index + 1)) {
        expect(distance(other.position, position)).toBeGreaterThan(radius * 1.8)
      }
    })
  })

  it('has nowhere to put them without a lap', () => {
    expect(placeCornerLabels([], [], 4, 2)).toEqual([])
  })
})

describe('where the start is named', () => {
  const ends = { left: { x: 0, y: 4 }, right: { x: 0, y: -4 } }
  const road = Array.from({ length: 41 }, (_, index) => ({ x: index * 5 - 100, y: 0 }))
  const view = { x: -100, y: -60, width: 200, height: 120 }

  it('takes the end with more room around it', () => {
    const above = road.map((point) => ({ ...point, y: 24 }))
    expect(startLabelSide(ends, [...road, ...above], view, 4, 12, 6)).toBe('right')
    const below = road.map((point) => ({ ...point, y: -24 }))
    expect(startLabelSide(ends, [...road, ...below], view, 4, 12, 6)).toBe('left')
  })

  it('leaves the word out when it would fall off the map or on another road', () => {
    expect(startLabelSide(ends, road, { ...view, y: -14, height: 28 }, 4, 12, 6)).toBeNull()
  })
})
