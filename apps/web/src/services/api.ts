import { pedalsAt, stabiliseDriveModes } from '../domain/driveMode'
import { edgeGapM } from '../domain/edgeGap'
import { curvatureAt } from '../domain/geometry'
import {
  DRIVETRAIN_EFFICIENCY,
  FRICTION_EXPONENT,
  KART_HALF_WIDTH_M,
  kartEnvelope,
} from '../domain/kartModel'
import { LocalisedError } from '../domain/localisedError'
import { edgeGapNotes, planRacingLine } from '../domain/plannedLine'
import { simulateInBrowser } from '../domain/simulator'
import { buildCanonicalTrackGeometry, matchCenterlineIndices } from '../domain/trackGeometry'
import type { LapSample, ResultNote, SimulationRequest, SimulationResult } from '../domain/types'

const API_BASE = import.meta.env.VITE_API_URL ?? '/api'
const REQUEST_TIMEOUT_MS = 4_000

/**
 * The engine refused the request or could not solve it.
 *
 * A `LocalisedError`, so it names its messages instead of rendering them. This
 * adapter used to take the translator and build the sentence as it threw, and
 * the run bar then held that sentence as text: after the language toggle it
 * stayed in the language that was on screen when the engine answered.
 */
export class ScientificSimulationError extends LocalisedError {
  constructor(notes: ResultNote[]) {
    super(notes)
    this.name = 'ScientificSimulationError'
  }
}

async function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

function isAvailabilityFailure(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'AbortError')
  )
}

/**
 * The `VITE_API_URL` that builds a page with no engine behind it.
 *
 * The GitHub Pages demo is static files: nothing answers at `/api`, so the
 * probe on load, and again on every window focus, only ever put a 404 for
 * `/api/health` in the console. Unset still means `/api`, which the dev and
 * preview servers proxy to the local Python service.
 */
export const NO_ENGINE_API_URL = 'none'

export async function checkApiHealth(): Promise<boolean> {
  // Read at call time rather than beside API_BASE so a test can stub it. In a
  // build, Vite replaces it with the literal either way.
  if (import.meta.env.VITE_API_URL === NO_ENGINE_API_URL) return false
  try {
    const response = await fetchWithTimeout(`${API_BASE}/health`)
    return response.ok
  } catch {
    return false
  }
}

interface ValidationEntry {
  loc?: unknown
  msg?: unknown
}

/**
 * Turn a FastAPI validation body into one note per readable entry, naming the
 * field that was rejected. `loc` is a path like
 * `["body", "kart", "max_accel_mps2"]`; the leading `body` carries no meaning
 * for a user, and the message that follows comes from the server, so it stays
 * in the server's language.
 */
function validationDetail(detail: unknown): ResultNote[] {
  if (!Array.isArray(detail)) return []
  return (detail as unknown[]).flatMap((candidate): ResultNote[] => {
    // A `null` here used to throw reading `.loc`, and the catch around the
    // JSON parse swallowed it, so one malformed entry cost the user every
    // sibling message and the bare "HTTP 422" came back.
    if (!candidate || typeof candidate !== 'object') return []
    const entry = candidate as ValidationEntry
    const path = Array.isArray(entry.loc) ? entry.loc.filter((part) => part !== 'body').join('.') : ''
    const message = typeof entry.msg === 'string' ? entry.msg : ''
    if (path) return [{ key: 'app.engineFieldRejected', params: { field: path, reason: message } }]
    return message ? [{ text: message }] : []
  })
}

export async function runSimulation(
  request: SimulationRequest,
  preferApi: boolean,
): Promise<SimulationResult> {
  if (!preferApi) return simulateInBrowser(request)

  const body = JSON.stringify(toApiRequest(request, engineMarginFor(request)))
  let response: Response
  try {
    response = await fetchWithTimeout(`${API_BASE}/v1/simulations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
  } catch (error) {
    if (isAvailabilityFailure(error)) return simulateInBrowser(request)
    throw error
  }
  if (!response.ok) {
    // 429 means the bounded local compute slots are busy, not that the request
    // is wrong. The deterministic browser solver is the intended relief valve,
    // so use it instead of surfacing a transient capacity error.
    if (response.status === 429) return simulateInBrowser(request)
    let detail: ResultNote[] = []
    try {
      const payload = (await response.json()) as { detail?: unknown }
      // A FastAPI validation body is a list of {type, loc, msg, input}; only the
      // request-size middleware answers with a plain string. Reading just the
      // string meant every 422 reached the user as a bare "HTTP 422" with no
      // field and no bound.
      if (typeof payload.detail !== 'string') detail = validationDetail(payload.detail)
      else if (payload.detail) detail = [{ text: payload.detail }]
    } catch {
      // The HTTP status remains the authoritative error when the body is not JSON.
    }
    throw new ScientificSimulationError(
      detail.length ? detail : [{ key: 'app.engineHttpError', params: { status: response.status } }],
    )
  }
  return fromApiResult((await response.json()) as ApiResult, request)
}

interface ApiPoint {
  x_m: number
  y_m: number
}
interface ApiSample {
  s_m: number
  x_m: number
  y_m: number
  curvature_1pm: number
  speed_mps: number
  elapsed_time_s: number
  throttle: number
  brake: number
  heading_rad?: number
  longitudinal_accel_mps2?: number
  lateral_accel_mps2?: number
  friction_utilization?: number
}
interface ApiResult {
  engine_version: string
  status: { state: 'success' | 'invalid_input' | 'numerical_failure'; message: string; code?: string }
  validation: { errors: { message: string }[]; warnings: { message: string }[] }
  summary: null | { track_length_m: number; lap_time_s: number; min_speed_mps: number; max_speed_mps: number }
  samples: ApiSample[]
  assumptions: string[]
  warnings: string[]
}

/**
 * The margin to send the engine so that its finished line keeps the user's.
 *
 * Worked out in the browser: the two solvers agree to roundoff, so the margin
 * that corrects one corrects the other, and the engine is asked once instead of
 * once per attempt. When the browser cannot solve the track the engine still
 * gets its say, with the margin as the user typed it.
 */
function engineMarginFor({ track, settings }: SimulationRequest): number | undefined {
  try {
    return planRacingLine(track, settings).engineMarginM
  } catch {
    return undefined
  }
}

export function toApiRequest(
  request: SimulationRequest,
  // The engine keeps the line's centre inside the corridor, so half a kart
  // has to be part of the margin it is given.
  engineMarginM: number = request.settings.safetyMarginM + KART_HALF_WIDTH_M,
) {
  const { track, kart, settings } = request
  const canonical = buildCanonicalTrackGeometry(track, settings.sampleCount)
  const envelope = kartEnvelope(kart)
  const asApiPoints = (points: { x: number; y: number }[]): ApiPoint[] =>
    points.map((point) => ({ x_m: point.x, y_m: point.y }))
  return {
    track: {
      schema_version: '1.0',
      name: track.name,
      coordinate_system: 'local_cartesian_m',
      direction: track.direction,
      closed: true,
      left_boundary: asApiPoints(canonical.left),
      right_boundary: asApiPoints(canonical.right),
    },
    kart: {
      schema_version: '1.0',
      name: 'Kart personalizado',
      total_mass_kg: envelope.totalMassKg,
      power_hp: kart.powerHp,
      top_speed_mps: envelope.topSpeedMps,
      max_accel_mps2: envelope.maxAccelMps2,
      max_brake_mps2: envelope.maxBrakeMps2,
      max_lateral_accel_mps2: envelope.maxLateralAccelMps2,
      drivetrain_efficiency: DRIVETRAIN_EFFICIENCY,
    },
    settings: {
      schema_version: '1.0',
      sample_count: settings.sampleCount,
      safety_margin_m: engineMarginM,
      friction_exponent: FRICTION_EXPONENT,
    },
  }
}

/**
 * Collect the engine's notes without repeating any of them.
 *
 * `simulation.py` seeds its `warnings` list from the geometry validation and
 * then appends to it, so the two arrive overlapping; spreading both listed
 * every geometry warning twice and inflated the count in the panel heading.
 *
 * Non-convergence is deliberately NOT mapped to the browser's own key. The
 * engine already states it, and more precisely -- it names the termination
 * reason, where the browser's string is generic -- so adding the key produced
 * two sentences about convergence, one translated and one not, saying the same
 * thing. One accurate untranslated note beats two.
 *
 * Making both solvers say this identically would mean the client building the
 * whole sentence from `path_diagnostics.termination_reason` and the engine no
 * longer sending its prose. That is an API change, not an adapter change.
 */
function engineNotes(result: ApiResult): ResultNote[] {
  const notes: ResultNote[] = []
  const seen = new Set<string>()
  for (const text of [
    ...result.validation.warnings.map((issue) => issue.message),
    ...result.warnings,
    ...result.assumptions,
  ]) {
    if (seen.has(text)) continue
    seen.add(text)
    notes.push({ text })
  }
  return notes
}

export function fromApiResult(result: ApiResult, request: SimulationRequest): SimulationResult {
  if (result.status.state !== 'success' || !result.summary || !result.samples.length) {
    const reasons = result.validation.errors.map((issue) => issue.message).join(' ')
    // The engine's own wording, when it gave any, cannot be re-rendered; only
    // the sentence this app writes for silence can.
    const said = reasons || result.status.message
    throw new ScientificSimulationError([said ? { text: said } : { key: 'app.engineIncomplete' }])
  }
  const canonical = buildCanonicalTrackGeometry(request.track, result.samples.length)
  const stations = matchCenterlineIndices(
    canonical.center,
    result.samples.map((sample) => ({ x: sample.x_m, y: sample.y_m })),
  )
  const { topSpeedMps } = kartEnvelope(request.kart)
  const gapM = edgeGapM(
    result.samples.map((sample) => ({ x: sample.x_m, y: sample.y_m })),
    request.track,
  )
  return {
    source: 'api',
    solver: `engine-${result.engine_version}`,
    lapTimeS: result.summary.lap_time_s,
    trackLengthM: result.summary.track_length_m,
    maxSpeedMps: result.summary.max_speed_mps,
    minSpeedMps: result.summary.min_speed_mps,
    edgeGapM: gapM,
    warnings: [...engineNotes(result), ...edgeGapNotes(gapM, request.settings.safetyMarginM)],
    samples: withStableModes(
      result.samples.map((sample, index) => {
        const throttle = Math.max(0, Math.min(1, sample.throttle))
        const brake = Math.max(0, Math.min(1, sample.brake))
        const station = stations[index]
        return {
          index,
          position: { x: sample.x_m, y: sample.y_m },
          center: canonical.center[station],
          distanceM: sample.s_m,
          // The engine integrates the same trapezoidal clock the browser solver
          // uses; fall back to the station's share of the lap if it is absent.
          elapsedS: Number.isFinite(sample.elapsed_time_s)
            ? sample.elapsed_time_s
            : (index / result.samples.length) * result.summary!.lap_time_s,
          leftBoundary: canonical.left[station],
          rightBoundary: canonical.right[station],
          speedMps: sample.speed_mps,
          ...pedalsAt({ throttle, brake }, sample.speed_mps, topSpeedMps),
          curvature: Number.isFinite(sample.curvature_1pm)
            ? sample.curvature_1pm
            : curvatureAt(canonical.center, station),
          ...(typeof sample.heading_rad === 'number' ? { headingRad: sample.heading_rad } : {}),
          ...(typeof sample.longitudinal_accel_mps2 === 'number'
            ? { longitudinalAccelMps2: sample.longitudinal_accel_mps2 }
            : {}),
          ...(typeof sample.lateral_accel_mps2 === 'number'
            ? { lateralAccelMps2: sample.lateral_accel_mps2 }
            : {}),
          ...(typeof sample.friction_utilization === 'number'
            ? { frictionUtilization: sample.friction_utilization }
            : {}),
        }
      }),
    ),
  }
}

/** Apply the same drive-mode stabilisation the browser solver uses. */
function withStableModes(samples: LapSample[]): LapSample[] {
  const modes = stabiliseDriveModes(samples.map((sample) => sample.mode))
  return samples.map((sample, index) => ({ ...sample, mode: modes[index] }))
}
