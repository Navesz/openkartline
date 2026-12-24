import { useLayoutEffect, useState, type RefObject } from 'react'

interface Size {
  width: number
  height: number
}

/**
 * The size an element is drawn at, in CSS pixels, kept up to date.
 *
 * The map is drawn in metres and the chart in pixels, and both carry text and
 * marks that have to stay readable whatever they are scaled to. `fallback` is
 * for where nothing can be measured.
 *
 * Measured once before the first paint, and then by the observer. The observer
 * alone answers after that paint, and WebKit was seen to take a second over it:
 * a map with its numbers at half their size until then.
 */
export function useElementSize(ref: RefObject<Element | null>, fallback: Size): Size {
  const [size, setSize] = useState(fallback)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measured = ({ width, height }: Size) => {
      if (width > 0 && height > 0) setSize({ width, height })
    }
    measured(element.getBoundingClientRect())
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => measured(entry.contentRect))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return size
}
