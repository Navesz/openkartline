import { useSyncExternalStore } from 'react'

/**
 * A window with room for one column: a phone, either way up. The stylesheet
 * repeats this query where it lays that column out.
 *
 * Only on screen. A sheet of A4 is as narrow as a small tablet, and printing
 * must not rearrange the page behind the dialog.
 */
export const PHONE = 'screen and (max-width: 820px), screen and (max-height: 500px) and (pointer: coarse)'

// Absent in jsdom, where the page is then laid out for a desktop.
const query = () => (typeof window.matchMedia === 'function' ? window.matchMedia(PHONE) : null)

function subscribe(changed: () => void) {
  const list = query()
  list?.addEventListener('change', changed)
  return () => list?.removeEventListener('change', changed)
}

/**
 * Whether the page is laid out for a phone.
 *
 * For what the stylesheet cannot do: the order of the page, which has to be the
 * order of the document for Tab and for a screen reader to follow it, and the
 * forms that open and close.
 */
export function usePhone(): boolean {
  return useSyncExternalStore(subscribe, () => query()?.matches ?? false)
}
