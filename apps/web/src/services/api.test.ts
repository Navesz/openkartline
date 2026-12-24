import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KART_HALF_WIDTH_M, kartEnvelope } from '../domain/kartModel'
import { INPUT_LIMITS } from '../domain/validation'
import { edgeGapNotes, planRacingLine } from '../domain/plannedLine'
import { DEFAULT_KART, PRESETS } from '../domain/presets'
import type { SimulationRequest, SimulationResult } from '../domain/types'
import type { Translate } from '../i18n/context'
import type { Locale } from '../i18n/locales'
import { translate } from '../i18n/translate'
import {
  NO_ENGINE_API_URL,
  ScientificSimulationError,
  checkApiHealth,
  runSimulation,
  toApiRequest,
} from './api'

const t: Translate = (key, params) => translate('en', key, params)

const request: SimulationRequest = {
  track: PRESETS.oval,
  kart: DEFAULT_KART,
  settings: { safetyMarginM: 0.5, sampleCount: 80 },
}

/** The run bar's sentence for a run that failed, rendered only now, in `locale`. */
async function failureText(run: Promise<unknown>, locale: Locale): Promise<string> {
  const error = await run.then(
    () => {
      throw new Error('the run was expected to fail')
    },
    (caught: unknown) => caught,
  )
  expect(error).toBeInstanceOf(ScientificSimulationError)
  return (error as ScientificSimulationError).notes
    .map((note) => ('key' in note ? translate(locale, note.key, note.params) : note.text))
    .join(' ')
}

const respondWith = (body: string, status: number) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })))

afterEach(() => vi.restoreAllMocks())

describe('engine API adapter', () => {
  it('converts the editor model into strict versioned SI inputs', () => {
    const body = toApiRequest(request)
    expect(body.track.schema_version).toBe('1.0')
    expect(body.track.left_boundary).toHaveLength(request.settings.sampleCount)
    expect(body.track.left_boundary[0]).toEqual(
      expect.objectContaining({ x_m: expect.any(Number), y_m: expect.any(Number) }),
    )
    expect(body.kart.total_mass_kg).toBe(DEFAULT_KART.kartMassKg + DEFAULT_KART.driverMassKg)
    expect(body.kart.top_speed_mps).toBeCloseTo(DEFAULT_KART.topSpeedKph / 3.6)
    // The engine constrains the line's centre, so the margin it receives has to
    // include half a kart on top of the driver's own buffer.
    expect(body.settings.safety_margin_m).toBe(0.5 + KART_HALF_WIDTH_M)
    expect(body).not.toHaveProperty('centerline')
  })

  it('asks the engine for the margin that makes the finished line keep the one asked for', async () => {
    // Sent as typed, the margin comes back unkept: the engine holds it at its
    // own stations, inside a corridor it has smoothed. The browser solves the
    // same line, so it knows how much more to ask for.
    const settings = { safetyMarginM: 0.15, sampleCount: 422 }
    const adria: SimulationRequest = { track: PRESETS.adria, kart: DEFAULT_KART, settings }
    const fetch = vi.fn().mockRejectedValue(new TypeError('offline'))
    vi.stubGlobal('fetch', fetch)
    const answer = await runSimulation(adria, true)
    const sent = JSON.parse(fetch.mock.calls[0][1].body).settings.safety_margin_m
    expect(sent).toBeGreaterThan(settings.safetyMarginM + KART_HALF_WIDTH_M + 0.1)
    expect(sent).toBe(planRacingLine(PRESETS.adria, settings).engineMarginM)
    expect(answer.edgeGapM).toBeGreaterThanOrEqual(0.145)
  })

  it('warns when a line the engine returns is closer to the edge than asked', async () => {
    const settings = { safetyMarginM: 0.15, sampleCount: 200 }
    const { path } = planRacingLine(PRESETS.oval, { ...settings, safetyMarginM: 0 })
    const samples = path.map(({ x, y }, index) => ({
      s_m: index,
      x_m: x,
      y_m: y,
      curvature_1pm: 0.01,
      speed_mps: 10,
      elapsed_time_s: index / 10,
      throttle: 0.5,
      brake: 0,
    }))
    respondWith(
      JSON.stringify({
        engine_version: '0.1.0',
        status: { state: 'success', message: 'ok' },
        validation: { errors: [], warnings: [] },
        summary: { track_length_m: 200, lap_time_s: 20, min_speed_mps: 10, max_speed_mps: 10 },
        samples: samples.map((sample) => ({ ...sample, x_m: 50 + (sample.x_m - 50) * 1.06 })),
        assumptions: [],
        warnings: [],
      }),
      200,
    )
    const result = await runSimulation({ track: PRESETS.oval, kart: DEFAULT_KART, settings }, true)
    expect(result.edgeGapM).toBeLessThan(0.14)
    expect(result.warnings).toEqual(edgeGapNotes(result.edgeGapM, 0.15))
    expect(result.warnings).toHaveLength(1)
  })

  it('uses the browser solver when the API request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    const result = await runSimulation(request, true)
    expect(result.source).toBe('browser')
    expect(result.samples).toHaveLength(80)
  })

  it('falls back to the browser solver when the local compute slots are busy', async () => {
    // 429 is a capacity signal, not a rejected request: the deterministic
    // browser solver exists precisely to absorb it.
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: 'Local solver is busy' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    const result = await runSimulation(request, true)
    expect(result.source).toBe('browser')
    expect(result.samples).toHaveLength(80)
  })

  it('derives the engine kart from the same envelope the browser solver uses', () => {
    const envelope = kartEnvelope(DEFAULT_KART)
    const { kart } = toApiRequest(request)
    expect(kart.total_mass_kg).toBe(envelope.totalMassKg)
    expect(kart.top_speed_mps).toBe(envelope.topSpeedMps)
    expect(kart.max_accel_mps2).toBe(envelope.maxAccelMps2)
    expect(kart.max_brake_mps2).toBe(envelope.maxBrakeMps2)
    expect(kart.max_lateral_accel_mps2).toBe(envelope.maxLateralAccelMps2)
    // The adapter used to clamp longitudinal grip at 5 m/s2 while the browser
    // solver did not, so the two engines disagreed at the default kart.
    expect(kart.max_accel_mps2).toBeGreaterThan(5)
  })

  it('does not hide HTTP or scientific failures behind the browser fallback', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: 'invalid corridor' }), {
          status: 422,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    await expect(runSimulation(request, true)).rejects.toThrow(ScientificSimulationError)

    const scientificFailure = {
      engine_version: '0.1.0',
      status: { state: 'numerical_failure', message: 'solver did not converge' },
      validation: { errors: [], warnings: [] },
      summary: null,
      samples: [],
      markers: [],
      assumptions: [],
      warnings: [],
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(scientificFailure), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    expect(await failureText(runSimulation(request, true), 'en')).toBe('solver did not converge')
  })

  it('maps engine channels into the unified UI result', async () => {
    const response = {
      engine_version: '0.1.0',
      status: { state: 'success', message: 'ok' },
      validation: { errors: [], warnings: [] },
      summary: { track_length_m: 100, lap_time_s: 10, min_speed_mps: 8, max_speed_mps: 12 },
      samples: Array.from({ length: 4 }, (_, index) => ({
        s_m: index * 25,
        x_m: index,
        y_m: index,
        curvature_1pm: 0.01,
        speed_mps: 10,
        throttle: 0.5,
        brake: 0,
        heading_rad: 0.25,
        longitudinal_accel_mps2: 1.5,
        lateral_accel_mps2: 1.0,
        friction_utilization: 0.42,
      })),
      markers: [{ kind: 'acceleration_start', sample_index: 1, s_m: 25, speed_mps: 10 }],
      assumptions: [],
      warnings: [],
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(response), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    const result = await runSimulation(request, true)
    expect(result.source).toBe('api')
    expect(result.solver).toBe('engine-0.1.0')
    // The extended physics channels ride along when the engine provides them.
    expect(result.samples[2]).toEqual(
      expect.objectContaining({
        headingRad: 0.25,
        longitudinalAccelMps2: 1.5,
        lateralAccelMps2: 1.0,
        frictionUtilization: 0.42,
      }),
    )
  })
})

describe('the engine health probe', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('asks the proxied engine when no API URL is configured', async () => {
    // `pnpm dev` and `pnpm preview` leave VITE_API_URL unset and proxy `/api`
    // to the Python service; the e2e API run depends on this probe going out.
    const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetch)

    expect(await checkApiHealth()).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith('/api/health', expect.anything())
  })

  it('never asks when the build has no engine', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('Not Found', { status: 404 }))
    vi.stubGlobal('fetch', fetch)
    vi.stubEnv('VITE_API_URL', NO_ENGINE_API_URL)

    expect(await checkApiHealth()).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('is told there is no engine by the workflow that builds the Pages demo', () => {
    // The value is only honoured if the workflow spells it the way the code
    // does, and nothing else would notice the two drifting apart.
    const workflow = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../../.github/workflows/pages.yml'),
      'utf8',
    )
    expect(workflow).toMatch(new RegExp(`^\\s+VITE_API_URL: "?${NO_ENGINE_API_URL}"?\\s*$`, 'm'))
  })
})

describe('engine validation errors reach the user', () => {
  // A FastAPI 422 body is a list of {type, loc, msg, input}, never a string.
  // The client read only the string branch, so the reason was always dropped
  // and the user saw a bare "HTTP 422" with no field and no bound. A mock that
  // sends a string passes either way and proves nothing about this branch.
  const validationBody = {
    detail: [
      {
        type: 'less_than_equal',
        loc: ['body', 'kart', 'max_accel_mps2'],
        msg: 'Input should be less than or equal to 50',
        input: 62.4,
      },
    ],
  }

  it('names the field the engine rejected', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(validationBody), {
          status: 422,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    expect(await failureText(runSimulation(request, true), 'en')).toBe(
      'The engine rejected kart.max_accel_mps2: Input should be less than or equal to 50.',
    )
  })

  it('still carries the plain-string detail the size middleware sends', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: 'Request body is too large.' }), {
          status: 413,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    expect(await failureText(runSimulation(request, true), 'en')).toBe('Request body is too large.')
  })
})

describe('engine failures follow the language on screen', () => {
  // The adapter rendered these with the translator it was handed, and the run
  // bar held the result as text, so the sentence stayed in the language that
  // was active when the engine answered. Rendering the same failure in both
  // locales is only possible if it left here as a message, not a sentence.
  it('names the HTTP status when the body says nothing', async () => {
    respondWith('Internal Server Error', 500)
    const run = runSimulation(request, true)
    expect(await failureText(run, 'en')).toBe('The Python engine responded with HTTP 500.')
    expect(await failureText(run, 'pt-BR')).toBe('O motor Python respondeu com HTTP 500.')
  })

  it('names the rejected field in either language, keeping the reason the server gave', async () => {
    respondWith(
      JSON.stringify({
        detail: [
          { loc: ['body', 'kart', 'power_hp'], msg: 'too big' },
          { loc: ['body', 'settings', 'sample_count'], msg: 'too small' },
        ],
      }),
      422,
    )
    const run = runSimulation(request, true)
    expect(await failureText(run, 'en')).toBe(
      'The engine rejected kart.power_hp: too big. The engine rejected settings.sample_count: too small.',
    )
    expect(await failureText(run, 'pt-BR')).toBe(
      'O motor recusou kart.power_hp: too big. O motor recusou settings.sample_count: too small.',
    )
  })

  it('says the engine did not finish when it gives no reason', async () => {
    respondWith(
      JSON.stringify({
        engine_version: '0.1.0',
        status: { state: 'numerical_failure', message: '' },
        validation: { errors: [], warnings: [] },
        summary: null,
        samples: [],
        markers: [],
        assumptions: [],
        warnings: [],
      }),
      200,
    )
    const run = runSimulation(request, true)
    expect(await failureText(run, 'en')).toBe('The Python engine did not complete the simulation.')
    expect(await failureText(run, 'pt-BR')).toBe('O motor Python não concluiu a simulação.')
  })
})

describe('every kart the editor accepts fits the engine contract', () => {
  // Checked as a class rather than per-field: `max_accel_mps2` was capped at 30
  // while its siblings allowed 50, and the editor's own extremes derive 42.53
  // through `tractionCeilingMps2`, so Simulate returned 422 on inputs the
  // browser solved happily and `validateSimulationInput` reported as fine.
  // [low, high, lowIsInclusive] -- mirrors the `ge`/`gt` split in KartV1.
  const KART_FIELD_BOUNDS = {
    total_mass_kg: [40, 600, true],
    power_hp: [0, 250, false],
    top_speed_mps: [1, 120, false],
    max_accel_mps2: [0, 50, false],
    max_brake_mps2: [0, 50, false],
    max_lateral_accel_mps2: [0, 50, false],
  } as const

  const corners = [
    { kartMassKg: 'kartMassKgMin', driverMassKg: 'driverMassKgMin' },
    { kartMassKg: 'kartMassKgMax', driverMassKg: 'driverMassKgMax' },
  ] as const

  it.each(corners)('holds at the mass extremes (%o)', (corner) => {
    const extreme = {
      powerHp: INPUT_LIMITS.powerHpMax,
      kartMassKg: INPUT_LIMITS[corner.kartMassKg],
      driverMassKg: INPUT_LIMITS[corner.driverMassKg],
      topSpeedKph: INPUT_LIMITS.topSpeedKphMax,
      gripCoefficient: INPUT_LIMITS.gripCoefficientMax,
      brakeDecelMps2: INPUT_LIMITS.brakeDecelMaxMps2,
    }
    const { kart } = toApiRequest({ ...request, kart: extreme })
    for (const [field, [low, high, lowInclusive]] of Object.entries(KART_FIELD_BOUNDS)) {
      const value = kart[field as keyof typeof kart] as number
      if (lowInclusive) expect(value, `${field} = ${value}`).toBeGreaterThanOrEqual(low)
      else expect(value, `${field} = ${value}`).toBeGreaterThan(low)
      expect(value, `${field} = ${value}`).toBeLessThanOrEqual(high)
    }
  })
})

describe('engine notes are stated once', () => {
  const nonConverged = {
    schema_version: '1.0',
    engine_version: '0.1.0',
    status: { state: 'success', code: 'PATH_NOT_CONVERGED', message: 'ok' },
    validation: { errors: [], warnings: [{ message: 'Large width variation.' }] },
    summary: {
      track_length_m: 100,
      lap_time_s: 10,
      min_speed_mps: 10,
      max_speed_mps: 10,
      average_speed_mps: 10,
      sample_count: 1,
    },
    samples: [
      {
        s_m: 0,
        x_m: 20,
        y_m: 0,
        heading_rad: 0,
        curvature_1pm: 0.05,
        speed_mps: 10,
        elapsed_time_s: 0,
        longitudinal_accel_mps2: 0,
        lateral_accel_mps2: 5,
        throttle: 0,
        brake: 0,
        friction_utilization: 0.5,
      },
    ],
    markers: [],
    assumptions: ['Flat, dry track.'],
    // What simulation.py appends when the path does not converge, plus the
    // geometry warning it seeds the same list from.
    warnings: [
      'Large width variation.',
      'Path optimization reached its configured iteration limit. The returned line is feasible but is not reported as converged.',
    ],
  }

  const render = (result: SimulationResult) =>
    result.warnings.map((note) => ('key' in note ? t(note.key, note.params) : note.text))

  it('says non-convergence once, not twice', async () => {
    // Mapping `PATH_NOT_CONVERGED` to the browser's own key put a translated
    // sentence next to the engine's English one, both saying the same thing.
    // The engine's is the more precise of the two: it names the reason.
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(nonConverged), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )

    const rendered = render(await runSimulation(request, true))

    expect(rendered.filter((line) => /converg/i.test(line))).toHaveLength(1)
    expect(rendered.some((line) => /configured iteration limit/.test(line))).toBe(true)
  })

  it('does not repeat a geometry warning the engine seeds into both lists', async () => {
    // `simulation.py` seeds `warnings` from `validation.warnings`, so spreading
    // both listed every geometry warning twice.
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(nonConverged), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )

    const rendered = render(await runSimulation(request, true))

    expect(rendered.filter((line) => line === 'Large width variation.')).toHaveLength(1)
  })
})

describe('a malformed validation body', () => {
  it('keeps the entries it can read when one of them is not an object', async () => {
    // Reading `.loc` off a null threw, and the catch around the JSON parse
    // swallowed it, so one bad entry cost the user every sibling message and
    // the bare "HTTP 422" came back -- the exact failure the detail parsing
    // was added to remove.
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            detail: [null, 'not an object', { loc: ['body', 'kart', 'power_hp'], msg: 'too big' }],
          }),
          { status: 422, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    expect(await failureText(runSimulation(request, true), 'en')).toBe(
      'The engine rejected kart.power_hp: too big.',
    )
  })
})
