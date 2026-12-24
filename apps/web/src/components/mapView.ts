import type { Point } from '../domain/types'
import type { MapArea } from './cornerLabels'

/** The narrowest and the widest the map can be zoomed to, in metres. */
export const CLOSEST_M = 25
export const WIDEST_M = 600

/** A place in the window, in CSS pixels. */
export interface ScreenPoint {
  x: number
  y: number
}

export interface Surface {
  left: number
  top: number
  width: number
  height: number
}

export function fitPoints(points: Point[]): MapArea {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const width = Math.max(40, maxX - minX + 28)
  const height = Math.max(40, maxY - minY + 28)
  return { x: (minX + maxX - width) / 2, y: (minY + maxY - height) / 2, width, height }
}

/** What the surface shows: the view box, and the bands its shape leaves on either side. */
export function shownArea(view: MapArea, surface: { width: number; height: number }): MapArea {
  const scale = Math.min(surface.width / view.width, surface.height / view.height)
  const width = surface.width / scale
  const height = surface.height / scale
  return {
    x: view.x + (view.width - width) / 2,
    y: view.y + (view.height - height) / 2,
    width,
    height,
  }
}

/**
 * Where the view box really lands inside the surface.
 *
 * The surface is sized by the stylesheet and the view box by the track, so
 * their aspect ratios rarely agree. SVG settles that with the default
 * `preserveAspectRatio` -- `xMidYMid meet` -- one uniform scale, and the slack
 * split into equal bands on the longer side. Scaling each axis by its own
 * rect/view ratio instead, as the pointer mapping used to, stretched the pointer
 * across those bands. A point dragged near the top of the Aurora Circuit on a
 * 1280x720 desktop came to rest 14 px below the cursor, pan ran slower than the
 * hand along that axis, and a calibration span along it measured short.
 */
export function surfaceFrame(surface: Surface, view: { width: number; height: number }) {
  const scale = Math.min(surface.width / view.width, surface.height / view.height)
  return {
    /** CSS pixels per world metre, the same on both axes. */
    scale,
    left: surface.left + (surface.width - view.width * scale) / 2,
    top: surface.top + (surface.height - view.height * scale) / 2,
  }
}

/** Client coordinates to world metres, through the frame above. */
export function worldAt(surface: Surface, view: MapArea, at: ScreenPoint): Point {
  const frame = surfaceFrame(surface, view)
  return {
    x: view.x + (at.x - frame.left) / frame.scale,
    // Undo the render flip: the drawing group negates y, so moving the pointer
    // down the screen decreases world y.
    y: view.y + view.height - (at.y - frame.top) / frame.scale,
  }
}

/** The view of a given width that has a place in the world under a place on screen. */
export function viewWith(
  surface: Surface,
  view: MapArea,
  width: number,
  { world, screen }: { world: Point; screen: ScreenPoint },
): MapArea {
  const size = { width, height: (view.height * width) / view.width }
  const frame = surfaceFrame(surface, size)
  return {
    ...size,
    x: world.x - (screen.x - frame.left) / frame.scale,
    y: world.y - size.height + (screen.y - frame.top) / frame.scale,
  }
}
