import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseProject } from '../src/services/projectFile'
import type { TrackInput } from '../src/domain/types'

/** The circuit the app opens on, and the lap it opens with. */
export const OPENING = { key: 'leMans', name: 'Le Mans Karting International', lap: '1:23.02', points: 120 }

/** A shipped circuit, from its own file. The tests run in Node, where nothing fetches the app's list. */
export function shippedTrack(slug: string): TrackInput {
  const path = resolve(import.meta.dirname, `../../../examples/tracks/${slug}.okl.json`)
  return parseProject(readFileSync(path, 'utf-8')).track
}
