import { useSyncExternalStore } from 'react'
import { PRESETS, watchCircuits } from '../domain/presets'
import type { TrackInput } from '../domain/types'

/** The circuits whose shapes are here, as they are on this render. */
export function useCircuits(): Record<string, TrackInput> {
  return useSyncExternalStore(watchCircuits, () => PRESETS)
}
