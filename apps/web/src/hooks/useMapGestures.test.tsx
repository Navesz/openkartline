import { useRef, useState } from 'react'
import { fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MapArea } from '../components/cornerLabels'
import { CLOSEST_M, WIDEST_M, worldAt } from '../components/mapView'
import type { Point } from '../domain/types'
import { useMapGestures } from './useMapGestures'

/** A map of 200 by 100 m on a surface of 400 by 400 px: 2 px to the metre, with bands above and below. */
const FITTED: MapArea = { x: 0, y: 0, width: 200, height: 100 }
const SURFACE = { left: 0, top: 0, width: 400, height: 400 }
const HANDLES: Point[] = [
  { x: 50, y: 50 },
  { x: 60, y: 50 },
]

beforeEach(() => {
  Element.prototype.setPointerCapture = vi.fn()
})

interface Options {
  viewing?: boolean
  pans?: boolean
  handles?: Point[] | null
}

function setUp({ viewing = true, pans = true, handles = null }: Options = {}) {
  const spies = {
    onDrag: vi.fn<(index: number, to: Point, first: boolean) => void>(),
    onPress: vi.fn<(at: Point) => void>(),
    onTap: vi.fn<(at: Point, byTouch: boolean) => void>(),
  }
  const seen: { view: MapArea } = { view: FITTED }
  function Map() {
    const svgRef = useRef<SVGSVGElement>(null)
    const [view, setView] = useState(FITTED)
    const { handlers } = useMapGestures({
      svgRef,
      view,
      fitted: FITTED,
      onView: (next) => {
        seen.view = next
        setView(next)
      },
      viewing,
      pans,
      handles,
      ...spies,
    })
    return (
      <svg ref={svgRef} {...handlers}>
        <rect />
        <circle className="corner-marker" />
        {handles?.map((_, index) => (
          <circle key={index} data-point={index} />
        ))}
      </svg>
    )
  }
  const { container } = render(<Map />)
  const svg = container.querySelector('svg')!
  svg.getBoundingClientRect = () => ({ ...SURFACE, toJSON: () => ({}) }) as DOMRect
  const send =
    (type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel') =>
    (pointerId: number, clientX: number, clientY: number, target: Element = svg) =>
      fireEvent[type](target, {
        pointerId,
        clientX,
        clientY,
        pointerType: 'touch',
        isPrimary: pointerId === 1,
      })
  return {
    ...spies,
    svg,
    view: () => seen.view,
    down: send('pointerDown'),
    move: send('pointerMove'),
    up: send('pointerUp'),
    cancel: send('pointerCancel'),
  }
}

describe('two fingers on the map', () => {
  it('keep the place between them between them, and set the scale by how far apart they are', () => {
    const { down, move, view } = setUp()
    const held = worldAt(SURFACE, FITTED, { x: 150, y: 200 })
    down(1, 100, 200)
    down(2, 200, 200)
    // Twice as far apart, and the middle 40 px to the right and 30 px down.
    move(1, 90, 230)
    move(2, 290, 230)
    expect(view().width).toBeCloseTo(100, 9)
    expect(view().height).toBeCloseTo(50, 9)
    const under = worldAt(SURFACE, view(), { x: 190, y: 230 })
    expect(under.x).toBeCloseTo(held.x, 9)
    expect(under.y).toBeCloseTo(held.y, 9)
  })

  it('stop at the closest the map goes, and backing out ends at the whole track', () => {
    const { down, move, view } = setUp()
    down(1, 195, 200)
    down(2, 205, 200)
    move(2, 400, 200)
    expect(view().width).toBe(CLOSEST_M)
    move(2, 196, 200)
    expect(view()).toBe(FITTED)
  })

  it('may back out past the track while it is being edited, to draw outside it', () => {
    const { down, move, view } = setUp({ viewing: false })
    down(1, 100, 200)
    down(2, 300, 200)
    move(2, 180, 200)
    expect(view().width).toBeCloseTo(500, 9)
    move(2, 101, 200)
    expect(view().width).toBe(WIDEST_M)
  })

  it('leave the map to the finger that stays, from where it is', () => {
    const { down, move, up, view } = setUp()
    down(1, 100, 200)
    down(2, 200, 200)
    move(2, 300, 200)
    const zoomed = view()
    expect(zoomed.width).toBeCloseTo(100, 9)
    up(1, 100, 200)
    expect(view()).toEqual(zoomed)
    // 4 px to the metre now, so 40 px is 10 m.
    move(2, 340, 200)
    expect(view().x).toBeCloseTo(zoomed.x - 10, 9)
    expect(view().width).toBeCloseTo(100, 9)
  })

  it('are not a tap when they lift', () => {
    const { down, up, onTap } = setUp()
    down(1, 100, 200)
    down(2, 200, 200)
    up(2, 200, 200)
    up(1, 100, 200)
    expect(onTap).not.toHaveBeenCalled()
  })

  it('ignore a third, and any pointer that never came down', () => {
    const { down, move, view } = setUp()
    down(1, 100, 200)
    down(2, 200, 200)
    down(3, 350, 350)
    move(3, 10, 10)
    move(9, 10, 10)
    move(2, 300, 200)
    expect(view().width).toBeCloseTo(100, 9)
  })

  it('zoom from two control points without dragging either', () => {
    const { down, move, up, view, svg, onDrag } = setUp({ viewing: false, handles: HANDLES })
    const [a, b] = svg.querySelectorAll('[data-point]')
    down(1, 100, 200, a)
    down(2, 120, 200, b)
    move(2, 140, 200)
    up(1, 100, 200)
    up(2, 140, 200)
    expect(view().width).toBeCloseTo(100, 9)
    expect(onDrag).not.toHaveBeenCalled()
  })
})

describe('one finger on the map', () => {
  it('belongs to the page while the whole track is in view, and moves the map once it is not', () => {
    const { down, move, up, view } = setUp()
    down(1, 200, 200)
    move(1, 260, 200)
    up(1, 260, 200)
    expect(view()).toBe(FITTED)

    down(1, 100, 200)
    down(2, 200, 200)
    move(2, 300, 200)
    up(2, 300, 200)
    up(1, 100, 200)
    const zoomed = view()
    down(1, 200, 200)
    move(1, 240, 180)
    expect(view().x).toBeCloseTo(zoomed.x - 10, 9)
    expect(view().y).toBeCloseTo(zoomed.y - 5, 9)
  })

  it('is a tap when it lifts where it came down, and not when the page took it', () => {
    const { down, move, up, cancel, onTap } = setUp()
    down(1, 200, 200)
    move(1, 204, 203)
    up(1, 204, 203)
    expect(onTap).toHaveBeenCalledExactlyOnceWith({ x: 204, y: 203 }, true)

    down(1, 200, 200)
    move(1, 200, 215)
    up(1, 200, 200)
    down(1, 200, 200)
    cancel(1, 200, 200)
    expect(onTap).toHaveBeenCalledOnce()
  })

  it('leaves a press on a corner number to the click that follows', () => {
    const { down, up, svg, onTap } = setUp()
    const marker = svg.querySelector('.corner-marker')!
    down(1, 200, 200, marker)
    up(1, 200, 200, marker)
    expect(onTap).not.toHaveBeenCalled()
  })

  it('comes closer to the place tapped twice, and shows it all on the next two', () => {
    const { down, up, view, onTap } = setUp()
    const twice = () => {
      for (let tap = 0; tap < 2; tap += 1) {
        down(1, 300, 220)
        up(1, 300, 220)
      }
    }
    const place = worldAt(SURFACE, FITTED, { x: 300, y: 220 })
    twice()
    expect(view().width).toBeCloseTo(80, 9)
    expect(worldAt(SURFACE, view(), { x: 300, y: 220 }).x).toBeCloseTo(place.x, 9)
    twice()
    expect(view()).toBe(FITTED)
    // The first of each two is a tap like any other.
    expect(onTap).toHaveBeenCalledTimes(2)
  })

  it('drags the point nearest to it, though the area of another lies on top', () => {
    const { down, move, svg, onDrag } = setUp({ viewing: false, handles: HANDLES })
    // Down on the area of point 1, two metres from point 0.
    down(1, 104, 200, svg.querySelectorAll('[data-point]')[1])
    move(1, 104, 180)
    move(1, 104, 170)
    expect(onDrag.mock.calls.map(([index, , first]) => [index, first])).toEqual([
      [0, true],
      [0, false],
    ])
    expect(onDrag.mock.calls[0][1]).toEqual({ x: 52, y: 60 })
  })

  it('drags the nearest point with a mouse too, on a track with a point every few pixels', () => {
    const { svg, onDrag } = setUp({ viewing: false, handles: HANDLES })
    const mouse = { pointerId: 9, pointerType: 'mouse', clientY: 200 }
    // On the middle of point 0, under the area of point 1.
    fireEvent.pointerDown(svg.querySelectorAll('[data-point]')[1], { ...mouse, clientX: 100 })
    fireEvent.pointerMove(svg, { ...mouse, clientX: 102 })
    expect(onDrag).toHaveBeenCalledExactlyOnceWith(0, { x: 51, y: 50 }, true)
  })

  it('marks a place when it lifts and not when it lands, which may be half of a pinch', () => {
    const { down, up, onPress, onTap } = setUp({ viewing: false, pans: false })
    down(1, 200, 200)
    expect(onPress).not.toHaveBeenCalled()
    up(1, 200, 200)
    expect(onTap).toHaveBeenCalledOnce()
    expect(onPress).not.toHaveBeenCalled()
  })
})

describe('a scroll in the middle of a pinch', () => {
  it('is refused, and one finger scrolling is not', () => {
    const { svg } = setUp()
    const moved = (touches: number) => {
      const event = new Event('touchmove', { cancelable: true, bubbles: true })
      Object.defineProperty(event, 'touches', { value: { length: touches } })
      svg.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(moved(1)).toBe(false)
    expect(moved(2)).toBe(true)
  })
})
