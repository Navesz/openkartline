import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import type { MapArea } from '../components/cornerLabels'
import { CLOSEST_M, surfaceFrame, viewWith, WIDEST_M, worldAt, type ScreenPoint } from '../components/mapView'
import { distance } from '../domain/geometry'
import type { Point } from '../domain/types'

/** A press that moves less than this is a tap, however unsteady the hand. */
const TAP_PX = 8
/** Two taps this close, in time and in place, are one double tap. */
const DOUBLE_TAP_MS = 400
const DOUBLE_TAP_PX = 30
/** How much closer a double tap comes. */
const DOUBLE_TAP_ZOOM = 2.5

/**
 * What the pointers on the map are doing, and which ones are doing it. Without
 * the pointer, a second finger landing on another control point took the drag
 * over, and both then steered the newly grabbed point while the first was
 * abandoned.
 */
type Gesture =
  | { kind: 'drag'; pointerId: number; index: number }
  | { kind: 'pan'; pointerId: number; from: ScreenPoint; view: MapArea }
  | { kind: 'pinch'; view: MapArea; world: Point; spreadPx: number }

interface MapGestures {
  svgRef: RefObject<SVGSVGElement | null>
  view: MapArea
  fitted: MapArea
  onView: (view: MapArea) => void
  /** Whether the map is only looked at: a finger then scrolls the page over it. */
  viewing: boolean
  /** Whether the ground can be dragged. Under the tools that mark a place, it cannot. */
  pans: boolean
  /** The points that can be dragged, if any. */
  handles: Point[] | null
  /** A dragged point, and whether this is the first move of the drag. */
  onDrag: (index: number, to: Point, first: boolean) => void
  /** A mouse button going down where there is nothing to drag. */
  onPress: (at: Point) => void
  /** A press that ended where it began. */
  onTap: (at: ScreenPoint, byTouch: boolean) => void
}

const place = (event: PointerEvent): ScreenPoint => ({ x: event.clientX, y: event.clientY })
const middle = (a: ScreenPoint, b: ScreenPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/**
 * Dragging, panning, pinching and tapping, with a mouse or with fingers.
 *
 * One finger on a map that is only being looked at belongs to the page, which
 * scrolls. Once the map is closer than the whole track, the finger moves the
 * map, since there is now somewhere to move it to. Two fingers always hold the
 * two places they came down on.
 */
export function useMapGestures({
  svgRef,
  view,
  fitted,
  onView,
  viewing,
  pans,
  handles,
  onDrag,
  onPress,
  onTap,
}: MapGestures) {
  const [gesture, setGesture] = useState<Gesture | null>(null)
  /** The fingers that are down, by pointer, where they are now. */
  const fingers = useRef(new Map<number, ScreenPoint>())
  const press = useRef<{ pointerId: number; at: ScreenPoint; still: boolean } | null>(null)
  const lastTap = useRef<{ at: ScreenPoint; timeMs: number } | null>(null)
  /** Whether the drag has moved its point yet. */
  const dragged = useRef(false)

  const closer = view.width < fitted.width * 0.99
  const widest = Math.max(WIDEST_M, fitted.width)

  // The stylesheet's `touch-action` keeps the browser's own zoom off the map,
  // and lets a finger scroll the page. Two fingers moving up together would
  // scroll it too, in the middle of a pinch, so that is refused here. React
  // cannot: it registers `touchmove` passively.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault()
    }
    svg.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => svg.removeEventListener('touchmove', onTouchMove)
  }, [svgRef])

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const surface = event.currentTarget.getBoundingClientRect()
    const at = place(event)
    const byTouch = event.pointerType === 'touch'
    if (byTouch) {
      // The first finger of a new gesture: forget any whose end was missed.
      if (event.isPrimary) fingers.current.clear()
      fingers.current.set(event.pointerId, at)
      if (fingers.current.size > 1) {
        press.current = null
        // A point already on the move keeps its finger, and a third finger is a palm.
        if (fingers.current.size > 2 || (gesture?.kind === 'drag' && dragged.current)) return
        const [a, b] = [...fingers.current.entries()]
        for (const [pointerId] of [a, b]) event.currentTarget.setPointerCapture(pointerId)
        setGesture({
          kind: 'pinch',
          view,
          world: worldAt(surface, view, middle(a[1], b[1])),
          spreadPx: distance(a[1], b[1]),
        })
        return
      }
    }
    press.current = { pointerId: event.pointerId, at, still: true }

    const target = event.target as Element
    // Capturing the pointer would send the click to the surface, so a press on
    // a corner's number is left alone, to become a click on it.
    if (target.closest('.corner-marker') && event.button !== 1) {
      press.current = null
      return
    }
    const handle = target.closest('[data-point]')?.getAttribute('data-point')
    if (handles && handle) {
      event.currentTarget.setPointerCapture(event.pointerId)
      // Under a finger the areas overlap, and the one drawn last is on top.
      const index = byTouch ? nearestTo(worldAt(surface, view, at), handles) : Number(handle)
      dragged.current = false
      setGesture({ kind: 'drag', pointerId: event.pointerId, index })
      return
    }
    if (event.button === 1 || pans) {
      if (byTouch && viewing && !closer) return
      event.currentTarget.setPointerCapture(event.pointerId)
      setGesture({ kind: 'pan', pointerId: event.pointerId, from: at, view })
      return
    }
    // With a finger this waits for the tap: the press may be half of a pinch.
    if (!byTouch) onPress(worldAt(surface, view, at))
  }

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const surface = event.currentTarget.getBoundingClientRect()
    const at = place(event)
    if (fingers.current.has(event.pointerId)) fingers.current.set(event.pointerId, at)
    if (press.current?.pointerId === event.pointerId && distance(press.current.at, at) > TAP_PX)
      press.current.still = false

    if (gesture?.kind === 'pinch') {
      const [a, b] = [...fingers.current.values()]
      if (!a || !b) return
      const width = (gesture.view.width * gesture.spreadPx) / Math.max(1, distance(a, b))
      // Backing out as far as the whole track is there means the whole track.
      if (viewing && width >= fitted.width) onView(fitted)
      else
        onView(
          viewWith(surface, gesture.view, Math.min(widest, Math.max(CLOSEST_M, width)), {
            world: gesture.world,
            screen: middle(a, b),
          }),
        )
    } else if (gesture?.kind === 'pan' && gesture.pointerId === event.pointerId) {
      const { scale } = surfaceFrame(surface, gesture.view)
      onView({
        ...gesture.view,
        x: gesture.view.x - (at.x - gesture.from.x) / scale,
        y: gesture.view.y + (at.y - gesture.from.y) / scale,
      })
    } else if (gesture?.kind === 'drag' && gesture.pointerId === event.pointerId) {
      onDrag(gesture.index, worldAt(surface, view, at), !dragged.current)
      dragged.current = true
    }
  }

  /** Also when the browser takes the finger to scroll the page, which is not a tap. */
  const endPress = (event: PointerEvent<SVGSVGElement>) => {
    fingers.current.delete(event.pointerId)
    if (gesture?.kind === 'pinch') {
      // The finger left behind goes on moving the map from where it is.
      const [left] = [...fingers.current.entries()]
      setGesture(left && closer ? { kind: 'pan', pointerId: left[0], from: left[1], view } : null)
      return
    }
    if (gesture?.pointerId === event.pointerId) setGesture(null)
  }

  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    endPress(event)
    const ended = press.current
    if (ended?.pointerId !== event.pointerId) return
    press.current = null
    if (!ended.still || gesture?.kind === 'drag') return
    const at = place(event)
    const byTouch = event.pointerType === 'touch'
    const twice =
      byTouch &&
      viewing &&
      lastTap.current !== null &&
      event.timeStamp - lastTap.current.timeMs < DOUBLE_TAP_MS &&
      distance(lastTap.current.at, at) < DOUBLE_TAP_PX
    lastTap.current = twice ? null : { at, timeMs: event.timeStamp }
    if (!twice) {
      onTap(at, byTouch)
      return
    }
    const surface = event.currentTarget.getBoundingClientRect()
    onView(
      closer
        ? fitted
        : viewWith(surface, view, Math.max(CLOSEST_M, fitted.width / DOUBLE_TAP_ZOOM), {
            world: worldAt(surface, view, at),
            screen: at,
          }),
    )
  }

  const onPointerCancel = (event: PointerEvent<SVGSVGElement>) => {
    endPress(event)
    press.current = null
  }

  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
    panning: gesture?.kind === 'pan',
    /** Whether the map shows less than the whole track. */
    closer,
  }
}

function nearestTo(at: Point, points: Point[]): number {
  let nearest = 0
  points.forEach((point, index) => {
    if (distance(at, point) < distance(at, points[nearest])) nearest = index
  })
  return nearest
}
