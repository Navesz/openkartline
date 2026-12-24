import type { DrivenLap } from '../domain/gpx'
import { stationCountFor } from '../domain/stations'
import type { SharedLap } from './lapLink'
import { parseProject, toProject } from './projectFile'

/**
 * The lap on screen, kept for a reload of this tab.
 *
 * In `sessionStorage` on purpose. It outlives a reload, and a phone that throws
 * a tab away to save memory and loads it again when somebody comes back to it.
 * It does not outlive the tab: an imported track or a body weight must not be
 * waiting for whoever opens the app next on a shared computer. To keep a lap for
 * longer there are the project file and the link, and both are asked for.
 */
const STORAGE_KEY = 'okl.lap'

export interface KeptLap extends SharedLap {
  /** What was driven on this track, which neither a link nor a project carries. */
  driven: DrivenLap | null
}

/** Keep a lap, or with `null` forget the one that was kept. */
export function keepLap(lap: KeptLap | null): void {
  try {
    if (!lap) {
      window.sessionStorage.removeItem(STORAGE_KEY)
      return
    }
    const { track, kart, safetyMarginM, driven } = lap
    const { project } = toProject(track, kart, { safetyMarginM, sampleCount: stationCountFor(track) })
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ project, driven }))
  } catch {
    // No room, or no storage at all in some private modes and embedded pages.
    // The lap is still on screen; a reload loses it, as it always did.
  }
}

/** The lap this tab was left with, or `null`. */
export function keptLap(): KeptLap | null {
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY)
    if (stored === null) return null
    const { project, driven } = JSON.parse(stored) as { project: unknown; driven: unknown }
    // Through the reader of project files, like everything else that comes in.
    const { track, kart, settings } = parseProject(JSON.stringify(project))
    return { track, kart, safetyMarginM: settings.safetyMarginM, driven: drivenIn(driven) }
  } catch {
    return null
  }
}

function drivenIn(value: unknown): DrivenLap | null {
  const { timeS, laps } = (value ?? {}) as Partial<Record<keyof DrivenLap, unknown>>
  return typeof timeS === 'number' && timeS > 0 && Number.isInteger(laps) && (laps as number) > 0
    ? { timeS, laps: laps as number }
    : null
}
