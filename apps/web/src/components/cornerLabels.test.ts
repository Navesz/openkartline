import { describe, expect, it } from 'vitest'
import { lapCorners } from '../domain/corners'
import { distance } from '../domain/geometry'
import { DEFAULT_KART, KART_PRESETS, PRESETS, toKartInput } from '../domain/presets'
import { simulateInBrowser } from '../domain/simulator'
import { stationCountFor } from '../domain/stations'
import { pastTheLine, placeCornerLabels, startLabelSide } from './cornerLabels'

const laps = Object.entries(PRESETS).flatMap(([key, track]) =>
  [DEFAULT_KART, toKartInput(KART_PRESETS.senior)].flatMap((kart) =>
    [
      { screen: 'a desktop', width: 770, height: 480 },
      { screen: 'a phone', width: 368, height: 300 },
    ].map((map) => ({ key, track, kart, ...map })),
  ),
)

describe('where the corner numbers go', () => {
  it.each(laps)(
    'on $key, on $screen, they cover neither the road nor each other, and stay on the map',
    ({ track, kart, width, height }) => {
      const { samples } = simulateInBrowser({
        track,
        kart,
        settings: { safetyMarginM: 0.15, sampleCount: stationCountFor(track) },
      })
      // The whole track in view, as the map opens, with numbers 11 px across the radius.
      const xs = track.centerline.map((point) => point.x)
      const ys = track.centerline.map((point) => point.y)
      const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2
      const extent = (values: number[]) => Math.max(...values) - Math.min(...values) + 28
      const scale = Math.min(width / extent(xs), height / extent(ys))
      const radius = 11 / scale
      const area = {
        x: middle(xs) - width / scale / 2,
        y: middle(ys) - height / scale / 2,
        width: width / scale,
        height: height / scale,
      }
      const labels = placeCornerLabels(lapCorners(samples), samples, track.widthM / 2, radius, area)

      expect(labels.length).toBeGreaterThan(2)
      labels.forEach(({ position }, index) => {
        const toRoad =
          Math.min(...samples.map((sample) => distance(sample.center, position))) - track.widthM / 2
        expect(toRoad).toBeGreaterThan(radius * 0.7)
        expect(position.x - area.x).toBeGreaterThan(radius)
        expect(area.x + area.width - position.x).toBeGreaterThan(radius)
        expect(position.y - area.y).toBeGreaterThan(radius)
        expect(area.y + area.height - position.y).toBeGreaterThan(radius)
        for (const other of labels.slice(index + 1)) {
          expect(distance(other.position, position)).toBeGreaterThan(radius * 1.8)
        }
      })
    },
  )

  it('keep clear of the arrow and the word at the start line', () => {
    // Le Mans on a phone: number 3 went on top of the arrow beside "Start".
    const track = PRESETS.leMans
    const settings = { safetyMarginM: 0.15, sampleCount: stationCountFor(track) }
    const { samples } = simulateInBrowser({ track, kart: DEFAULT_KART, settings })
    const area = { x: -150, y: -190, width: 300, height: 380 }
    const radius = 7
    const free = placeCornerLabels(lapCorners(samples), samples, 4, radius, area)
    const mark = free[2].position
    const nearest = (labels: typeof free) =>
      Math.min(...labels.map((label) => distance(label.position, mark)))
    expect(nearest(free)).toBe(0)
    const kept = placeCornerLabels(lapCorners(samples), samples, 4, radius, area, [mark])
    expect(nearest(kept)).toBeGreaterThan(radius * 1.4)
  })

  it('has nowhere to put them without a lap', () => {
    expect(placeCornerLabels([], [], 4, 2, { x: 0, y: 0, width: 10, height: 10 })).toEqual([])
  })
})

describe('where the start is named', () => {
  it('goes on past the end of the line it is measured from', () => {
    expect(pastTheLine({ x: 0, y: 4 }, { x: 0, y: -4 }, [2, 5])).toEqual([
      { x: 0, y: 6 },
      { x: 0, y: 9 },
    ])
  })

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
