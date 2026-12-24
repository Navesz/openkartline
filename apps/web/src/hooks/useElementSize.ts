import { useEffect, useState, type RefObject } from 'react'

interface Size {
  width: number
  height: number
}

/**
 * The size an element is drawn at, in CSS pixels, kept up to date.
 *
 * The map is drawn in metres and the chart in pixels, and both carry text and
 * marks that have to stay readable whatever they are scaled to. `fallback` is
 * used until the first measurement, and for good where nothing can be measured.
 */
export function useElementSize(ref: RefObject<Element | null>, fallback: Size): Size {
  const [size, setSize] = useState(fallback)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) setSize({ width, height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return size
}
