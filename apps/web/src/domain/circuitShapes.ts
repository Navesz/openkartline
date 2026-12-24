/**
 * The shape of every real circuit, straight out of the files in
 * `examples/tracks/`, so there is no second copy of a circuit to fall behind.
 *
 * Only ever imported on demand, by `loadCircuits`: this module is the chunk that
 * keeps the outlines out of the first download.
 */
export interface CircuitFile {
  direction: string
  width_m: number
  attribution: string
  raw_centerline: number[][]
}

const files = import.meta.glob<CircuitFile>(
  ['../../../../examples/tracks/*.okl.json', '!**/circuito-aurora.okl.json'],
  { eager: true, import: 'track' },
)

/** By the name of the file, without its extension: `le-mans`. */
export const CIRCUIT_FILES: Record<string, CircuitFile> = Object.fromEntries(
  Object.entries(files).map(([path, track]) => [path.replace(/^.*\/|\.okl\.json$/g, ''), track]),
)
