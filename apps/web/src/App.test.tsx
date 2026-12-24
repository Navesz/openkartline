import { Profiler } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { GPS_LIMITS } from './domain/gpx'
import { lapCorners } from './domain/corners'
import { frameAtElapsed } from './domain/playback'
import { DEFAULT_KART, DEFAULT_TRACK_KEY, KART_PRESETS, PRESETS, toKartInput } from './domain/presets'
import { simulateInBrowser } from './domain/simulator'
import { stationCountFor } from './domain/stations'
import { lapFragment } from './services/lapLink'
import { toProject } from './services/projectFile'
import type { KartInput, SimulationResult, TrackInput } from './domain/types'
import { I18nProvider } from './i18n/I18nProvider'
import { stubPhone } from './test/phone'
import { asGpx, drivenSession } from './test/session'

/*
 * The chosen locale is persisted, so a test that switches language leaves every
 * test declared after it running in that language, and one of them does.
 *
 * Load-bearing, not hygiene: delete this line and 26 of the 37 tests in this
 * file fail. The number is written down because one line guarding most of a
 * file is exactly the shape somebody tidies away.
 */
beforeEach(() => window.localStorage.clear())

/*
 * Every render probes `/health`, so every test has to say what answers it:
 * offline, unless a test installs the engine itself. And every stub is undone
 * afterwards. A stub installed inside a test used to outlive it: in the full
 * file every test declared after the first one that talks to the engine, up to
 * the first describe that undid its stubs, ran against a connected engine, and
 * run on their own they got the real `fetch`. Which code path a test covered
 * depended on where it was declared.
 */
beforeEach(() => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline'))))
afterEach(() => vi.unstubAllGlobals())

const TINY_JPEG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQBAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhADEAAAAa//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAqf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/ASP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/ASP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/Aqf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/ISP/2gAMAwEAAgADAAAAEB//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/ECP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/ECP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/ECP/2Q=='

function renderApp() {
  return render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  )
}

/** The lap the app solves in the browser for these inputs. The solver is deterministic. */
const solvedHere = (track: TrackInput, kart: KartInput = DEFAULT_KART): SimulationResult =>
  simulateInBrowser({ track, kart, settings: { safetyMarginM: 0.15, sampleCount: stationCountFor(track) } })

/**
 * Wait for a lap that arrives by itself. The default second is spent on a busy
 * machine by the solve alone.
 */
const solved = (check: () => void) => vi.waitFor(check, { timeout: 4_000 })

/** The lap time on screen, and whether it is offered as the current one. */
const lapFigure = (container: HTMLElement) => container.querySelector('.lap-figure strong')?.textContent ?? ''
const lapHeading = (container: HTMLElement) => container.querySelector('.lap-time h2')?.textContent ?? ''

/** `m:ss.cc`, as `formatLapTime` writes the laps in this file, all under ten minutes. */
const clock = (lapTimeS: number) => {
  const centiseconds = Math.round(lapTimeS * 100)
  const rest = (centiseconds % 6000) / 100
  return `${Math.floor(centiseconds / 6000)}:${rest.toFixed(2).padStart(5, '0')}`
}

describe('OpenKartLine application', () => {
  it('opens on a real circuit, solved, with nothing to grab and nothing to press', async () => {
    const { container } = renderApp()
    expect(screen.getByRole('heading', { name: 'Know where to brake.' })).toBeInTheDocument()
    expect(await screen.findByText('Runs in your browser')).toBeInTheDocument()
    expect(PRESETS[DEFAULT_TRACK_KEY].attribution).toMatch(/OpenStreetMap/)
    expect(screen.getByLabelText('Circuit')).toHaveValue(DEFAULT_TRACK_KEY)
    expect(lapHeading(container)).toBe('Estimated lap')
    expect(lapFigure(container)).toBe(clock(solvedHere(PRESETS[DEFAULT_TRACK_KEY]).lapTimeS))
    expect(screen.getByText('smooth baseline')).toBeInTheDocument()
    expect(container.querySelectorAll('.control-point')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /recalculate|simulate/i })).toBeNull()
  })

  it('solves an edited kart by itself, once the typing stops', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    const power = screen.getByLabelText(/power/i)
    await user.clear(power)
    await user.type(power, '20')
    const faster = solvedHere(PRESETS[DEFAULT_TRACK_KEY], { ...DEFAULT_KART, powerHp: 20 })
    await solved(() => expect(lapFigure(container)).toBe(clock(faster.lapTimeS)))
    expect(lapHeading(container)).toBe('Estimated lap')
    expect(container.querySelector('.run-message')).toHaveTextContent(
      `Lap solved in your browser: ${clock(faster.lapTimeS)}.`,
    )
  })

  it('turns the handles on with V or the button, and off with Escape', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    const handles = () => container.querySelectorAll('.control-point').length
    const all = PRESETS[DEFAULT_TRACK_KEY].centerline.length

    await user.keyboard('v')
    expect(handles()).toBe(all)
    await user.keyboard('{Escape}')
    expect(handles()).toBe(0)
    await user.click(screen.getByRole('button', { name: 'Edit track' }))
    expect(handles()).toBe(all)
    await user.keyboard('h')
    expect(handles()).toBe(0)
  })

  it('names the brand link after the text it shows, in both languages', async () => {
    // It carried an aria-label, which replaces a link's text instead of adding
    // to it, and the label left the tagline out: words on screen that somebody
    // steering by voice could not use to pick the link.
    const user = userEvent.setup()
    renderApp()
    const brand = screen.getByRole('link', { name: /^OpenKartLine/ })
    await user.click(screen.getByRole('button', { name: 'PT' }))
    expect(brand).toHaveAccessibleName(expect.stringMatching(/^OpenKartLine.*RACING LINE LAB.*início$/))
    await user.click(screen.getByRole('button', { name: 'EN' }))
    expect(brand).toHaveAccessibleName(expect.stringMatching(/^OpenKartLine.*RACING LINE LAB.*home$/))
  })

  it('leaves the canvas tool alone for a modifier chord', async () => {
    // Ctrl+A is select-all. It used to fall through to the single-letter
    // shortcuts and arm the add tool, so the next canvas click injected a
    // control point into the track.
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('v')
    expect(screen.getByText(/drag a point to change the track/i)).toBeInTheDocument()

    await user.keyboard('{Control>}a{/Control}')
    expect(screen.getByText(/drag a point to change the track/i)).toBeInTheDocument()

    await user.keyboard('a')
    expect(screen.getByText(/click where the new point goes/i)).toBeInTheDocument()
  })

  it('offers a keyboard-operable numeric control-point editor', async () => {
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByText(/name and coordinates/i))
    const xInput = screen.getByLabelText(/point 1 · x/i)
    await user.clear(xInput)
    await user.type(xInput, '7.5')
    expect(xInput).toHaveValue(7.5)
    expect(screen.getByRole('button', { name: /remove point 1/i })).toBeEnabled()
  })
})

const API_RESULT = {
  schema_version: '1.0',
  engine_version: '0.1.0',
  status: { state: 'success', code: 'SPEED_PROFILE_CONVERGED', message: 'ok' },
  validation: { schema_version: '1.0', valid: true, errors: [], warnings: [] },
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
  assumptions: [],
  warnings: [],
}

/**
 * A connected engine whose answers are held until the test lets them go, in the
 * order they were asked for.
 */
function heldEngine(answer: () => Response = () => apiResponse()) {
  const asked: { body: { kart: { power_hp: number }; track: { name: string } }; release: () => void }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown, init?: RequestInit) => {
      if (String(input).includes('/health')) return new Response('{}', { status: 200 })
      await new Promise<void>((release) => asked.push({ body: JSON.parse(String(init?.body)), release }))
      return answer()
    }),
  )
  return asked
}

const apiResponse = (result: unknown = API_RESULT) =>
  new Response(JSON.stringify(result), { status: 200, headers: { 'Content-Type': 'application/json' } })

describe('a result that lands after an edit', () => {
  it('is dropped, and the edit gets its own answer', async () => {
    // The request has to be genuinely in flight for the edit to land inside it,
    // so the engine path is used and its responses are held open. The first
    // answer belongs to the kart as it was before the edit; put on screen, it
    // would be a lap time for a kart nobody has.
    const asked = heldEngine()
    const user = userEvent.setup()
    const { container } = renderApp()
    expect(await screen.findByText('Python engine connected')).toBeInTheDocument()
    await solved(() => expect(asked).toHaveLength(1))
    const before = lapFigure(container)

    const power = screen.getByLabelText(/power/i)
    await user.clear(power)
    await user.type(power, '22')
    await solved(() => expect(asked.at(-1)!.body.kart.power_hp).toBe(22))

    asked[0].release()
    await act(async () => {})
    expect(lapFigure(container)).toBe(before)
    expect(lapHeading(container)).toBe('Previous lap')

    asked.at(-1)!.release()
    await solved(() => expect(lapFigure(container)).toBe('0:10.00'))
    expect(lapHeading(container)).toBe('Estimated lap')
    expect(container.querySelector('.run-message')).toHaveTextContent(
      'Lap solved by the Python engine: 0:10.00.',
    )
  })
})

describe('run-bar announcements', () => {
  it('scopes the live region to the message, not to the button beside it', () => {
    // With the whole bar as the live region a screen reader announced the
    // button as well, and the result the region exists to report was lost in
    // that noise.
    const { container } = renderApp()

    const message = container.querySelector('.run-message')
    expect(message).toHaveAttribute('role', 'status')
    expect(message).toHaveAttribute('aria-live', 'polite')
    expect(message?.querySelector('button')).toBeNull()

    expect(container.querySelector('.run-bar')).not.toHaveAttribute('role')
  })
})

describe('restoring the example while a solve is in flight', () => {
  it('drops the answer for the discarded track', async () => {
    // Without invalidating what is already in flight, the request for the
    // previous track landed afterwards and reported itself as current.
    const asked = heldEngine()
    const user = userEvent.setup()
    const { container } = renderApp()
    expect(await screen.findByText('Python engine connected')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Circuit'), 'oval')
    await solved(() => expect(asked.at(-1)!.body.track.name).toBe(PRESETS.oval.name))
    const discarded = asked.at(-1)!

    await user.click(screen.getByRole('button', { name: /restore example/i }))
    await solved(() => expect(asked.at(-1)!.body.track.name).toBe(PRESETS[DEFAULT_TRACK_KEY].name))

    discarded.release()
    await act(async () => {})
    expect(document.body.textContent).not.toContain('0:10.00')

    asked.at(-1)!.release()
    await solved(() => expect(lapFigure(container)).toBe('0:10.00'))
  })
})

describe('every change of circuit shows a solved lap', () => {
  /**
   * What each commit painted: the road's outline and the line on it, whether
   * the line was offered as this road's, and the lap time.
   */
  function watchPaint() {
    const painted: { road: string; line: string | null; outdated: boolean; lap: string }[] = []
    const read = () => {
      const line = document.querySelector('.racing-line')
      painted.push({
        road: document.querySelector('.road')?.getAttribute('d') ?? '',
        line: line?.querySelector('.line-casing')?.getAttribute('d') ?? null,
        outdated: line?.classList.contains('outdated') ?? false,
        lap: document.querySelector('.lap-figure strong')?.textContent ?? '',
      })
    }
    const view = render(
      <Profiler id="app" onRender={read}>
        <I18nProvider>
          <App />
        </I18nProvider>
      </Profiler>,
    )
    return { ...view, painted }
  }

  const pathOfLine = (result: SimulationResult) =>
    `M ${result.samples
      .map(({ position }) => `${position.x.toFixed(2)} ${position.y.toFixed(2)}`)
      .join(' L ')} Z`

  it('from one to the next, with no commit that draws one line over another road', async () => {
    const user = userEvent.setup()
    const { painted, container } = watchPaint()
    // Short and long, either way round, and made up. That every circuit solves is
    // in `circuits.test.ts`; this is about what is on screen between two of them.
    const keys = ['voltaRedonda', 'adria', 'casteloBranco', 'baltar', 'technical', 'oval', 'hairpin']
    // One road may only ever carry one line, and the lap time that goes with it.
    const expected = new Map(
      [...keys, DEFAULT_TRACK_KEY].map((key) => {
        const result = solvedHere(PRESETS[key])
        return [pathOfLine(result), clock(result.lapTimeS)]
      }),
    )
    for (const key of [...keys, DEFAULT_TRACK_KEY]) {
      await user.selectOptions(screen.getByLabelText('Circuit'), key)
      // Synchronously, with no button and nothing to wait for.
      expect(lapFigure(container)).toBe(clock(solvedHere(PRESETS[key]).lapTimeS))
      expect(lapHeading(container)).toBe('Estimated lap')
    }

    const roads = new Map<string, Set<string>>()
    for (const frame of painted) {
      expect(frame.outdated).toBe(false)
      expect(expected.get(frame.line!)).toBe(frame.lap)
      roads.set(frame.road, (roads.get(frame.road) ?? new Set()).add(frame.line!))
    }
    expect(roads.size).toBe(keys.length + 1)
    expect([...roads.values()].every((lines) => lines.size === 1)).toBe(true)
  }, 60_000)

  it('on undo and redo across circuits too, and re-frames the map', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    const view = () => container.querySelector('.track-svg')!.getAttribute('viewBox')
    const first = { view: view(), lap: lapFigure(container) }

    await user.selectOptions(screen.getByLabelText('Circuit'), 'oval')
    const second = { view: view(), lap: lapFigure(container) }
    expect(second.lap).not.toBe(first.lap)

    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect({ view: view(), lap: lapFigure(container) }).toEqual(first)
    await user.click(screen.getByRole('button', { name: /redo/i }))
    expect({ view: view(), lap: lapFigure(container) }).toEqual(second)
  })

  it('for an imported project and a GPS trace', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    const { project } = toProject(PRESETS.hairpin, DEFAULT_KART, { safetyMarginM: 0.15, sampleCount: 64 })
    await user.upload(
      container.querySelector('input[type="file"][accept*="okl"]') as HTMLInputElement,
      new File([JSON.stringify(project)], 'hairpin.okl.json', { type: 'application/json' }),
    )
    // Solved with the stations this track gets, whatever the file says: 64 of
    // them would have been a different lap time with nothing to explain it.
    await solved(() => expect(lapFigure(container)).toBe(clock(solvedHere(PRESETS.hairpin).lapTimeS)))
    expect(lapHeading(container)).toBe('Estimated lap')

    const before = lapFigure(container)
    const points = Array.from({ length: 24 }, (_, index) => {
      const angle = (index / 24) * 2 * Math.PI
      const lat = -22.5 + 0.0009 * Math.sin(angle)
      const lon = -47.4 + 0.0016 * Math.cos(angle)
      return `<trkpt lat="${lat}" lon="${lon}"></trkpt>`
    })
    await user.upload(
      container.querySelector('input[type="file"][accept*="gpx"]') as HTMLInputElement,
      new File([`<gpx><trk><trkseg>${points.join('')}</trkseg></trk></gpx>`], 'lap.gpx', {
        type: 'application/gpx+xml',
      }),
    )
    expect(await screen.findByText(/GPS imported/)).toBeInTheDocument()
    expect(lapFigure(container)).not.toBe(before)
    expect(lapHeading(container)).toBe('Estimated lap')
  })

  it.each([
    [
      'width',
      () => fireEvent.change(screen.getByLabelText(/^Width/), { target: { value: '10' } }),
      { widthM: 10 },
    ],
    [
      'direction',
      () => fireEvent.change(screen.getByLabelText('Direction'), { target: { value: 'clockwise' } }),
      { direction: 'clockwise' as const },
    ],
  ])('again when the %s of the track changes', async (_, change, patch) => {
    // The same points, and another lap: narrower, or driven the other way.
    const { container } = renderApp()
    const before = lapFigure(container)
    const track = { ...PRESETS[DEFAULT_TRACK_KEY], ...patch }
    const wanted = clock(solvedHere(track).lapTimeS)
    expect(wanted).not.toBe(before)

    change()
    expect(lapHeading(container)).toBe('Previous lap')
    expect(lapFigure(container)).toBe(before)
    expect(container.querySelector('.racing-line')).toHaveClass('outdated')
    await solved(() => expect(lapHeading(container)).toBe('Estimated lap'))
    expect(lapFigure(container)).toBe(wanted)
  })

  it('shows the old line as an old one while a point is being moved, then solves the new road', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    const before = lapFigure(container)
    await user.click(screen.getByText(/name and coordinates/i))
    const x = screen.getByLabelText(/point 1 · x/i)
    fireEvent.change(x, { target: { value: '-64' } })

    expect(container.querySelector('.racing-line')).toHaveClass('outdated')
    expect(lapHeading(container)).toBe('Previous lap')
    expect(container.querySelectorAll('.corner-marker')).toHaveLength(0)

    await solved(() => expect(lapHeading(container)).toBe('Estimated lap'))
    expect(container.querySelector('.racing-line')).not.toHaveClass('outdated')
    expect(lapFigure(container)).not.toBe(before)
  })

  it('leaves the lap alone when only the name changes', async () => {
    // The name does not move the road. Treated as an edit it would mark the
    // lap as an old one on every keystroke.
    const user = userEvent.setup()
    const { container } = renderApp()
    const line = container.querySelector('.line-casing')!.getAttribute('d')
    await user.type(screen.getByLabelText(/track name/i), '!')
    expect(lapHeading(container)).toBe('Estimated lap')
    expect(container.querySelector('.line-casing')!.getAttribute('d')).toBe(line)
    expect(container.querySelector('.racing-line')).not.toHaveClass('outdated')
  })
})

describe('when the inputs cannot be solved', () => {
  it('keeps the last lap, says it is the previous one, and does not let it be taken away', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    const power = screen.getByLabelText(/power/i)
    await user.clear(power)
    await user.type(power, '500')

    expect(screen.getByText(/no lap for these values/i)).toBeInTheDocument()
    expect(lapHeading(container)).toBe('Previous lap')
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled()
    // The road has not changed, so the line on it is still a line on it.
    expect(container.querySelector('.racing-line')).not.toHaveClass('outdated')
  })
})

describe('an engine that turns up after the page', () => {
  it('is asked again on request, which the browser solver is not', async () => {
    const asked = heldEngine()
    const user = userEvent.setup()
    renderApp()
    expect(screen.queryByRole('button', { name: /simulate again/i })).toBeNull()

    const again = await screen.findByRole('button', { name: /simulate again/i })
    await solved(() => expect(asked).toHaveLength(1))
    asked[0].release()
    expect(await screen.findByText(/solved by the Python engine/i)).toBeInTheDocument()

    await user.click(again)
    await solved(() => expect(asked).toHaveLength(2))
  })
})

describe('the track picker after undo', () => {
  it('names the circuit that is actually loaded', async () => {
    // The key was state each loader set, and undo goes through no loader. So
    // loading Technical, loading Oval, then undoing gave back Technical's
    // geometry under a picker still reading "Oval". It is read off the track
    // now, so there is nothing to fall out of step.
    const user = userEvent.setup()
    renderApp()

    const picker = screen.getByLabelText('Circuit')
    await user.selectOptions(picker, 'oval')
    expect(picker).toHaveValue('oval')

    await user.click(screen.getByTitle(/undo/i))

    expect(picker).toHaveValue(DEFAULT_TRACK_KEY)

    await user.click(screen.getByTitle(/redo/i))
    expect(picker).toHaveValue('oval')
  })

  it('stops naming a preset once the track is edited away from it', async () => {
    const user = userEvent.setup()
    renderApp()

    const picker = screen.getByLabelText('Circuit')
    expect(picker).toHaveValue(DEFAULT_TRACK_KEY)

    await user.click(screen.getByText(/name and coordinates/i))
    const xInput = screen.getByLabelText(/point 1 · x/i)
    await user.clear(xInput)
    await user.type(xInput, '12')

    expect(picker).toHaveValue('')
    expect(screen.getByRole('option', { name: /custom track/i })).toBeInTheDocument()
  })
})

describe('a project rejected on import', () => {
  it('follows a later language switch', async () => {
    // `parseProject` used to render the failure with whichever translator it
    // was handed, and the run bar then held that sentence as plain text. A
    // project rejected in English stayed English after switching to
    // Portuguese -- the staleness #81 removed from the import throws,
    // surviving here through `validationErrorMessage`. It was not the last
    // such path: the engine adapter did the same, which "the language switch"
    // covers below.
    const user = userEvent.setup()
    const { container } = renderApp()

    const { project } = toProject(PRESETS.oval, DEFAULT_KART, { safetyMarginM: 0.5, sampleCount: 240 })
    project.simulation.settings.sample_count = 32.5
    const file = new File([JSON.stringify(project)], 'broken.okl.json', { type: 'application/json' })

    const input = container.querySelector('input[type="file"][accept*="okl"]') as HTMLInputElement
    await user.upload(input, file)

    expect(await screen.findByText(/must be an integer between/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'PT' }))

    expect(await screen.findByText(/quantidade de amostras/i)).toBeInTheDocument()
    expect(screen.queryByText(/must be an integer between/i)).not.toBeInTheDocument()
  })

  it('names every reason, not only the first', async () => {
    // Validation collects all of its failures and the run bar renders a list,
    // so the import path passes the whole list on. Cut to the first, a file
    // wrong in two places would name its second fault only after the first had
    // been fixed and the file imported again.
    const user = userEvent.setup()
    const { container } = renderApp()

    const { project } = toProject(PRESETS.oval, DEFAULT_KART, { safetyMarginM: 0.5, sampleCount: 240 })
    project.kart.parameters.power_hp = 500
    project.simulation.settings.sample_count = 32.5
    const file = new File([JSON.stringify(project)], 'twice.okl.json', { type: 'application/json' })

    const input = container.querySelector('input[type="file"][accept*="okl"]') as HTMLInputElement
    await user.upload(input, file)

    expect(await screen.findByText(/power must be between/i)).toBeInTheDocument()
    const message = container.querySelector('.run-message')?.textContent ?? ''
    expect(message).toMatch(/Power must be between \d+ and \d+ hp\./)
    expect(message).toMatch(/Sample count must be an integer between \d+ and \d+\./)
  })
})

describe('a GPS trace over the upload limit', () => {
  it('is refused on its size, before it is read', async () => {
    // `file.text()` decodes the whole file before anything can count it, so the
    // limit is checked on `File.size` first. `parseGpsFile` checks the decoded
    // bytes too, which is why a refusal alone cannot tell the two apart: this
    // file declares more than the limit and holds almost nothing, so only the
    // check before the read can turn it away.
    const user = userEvent.setup()
    const { container } = renderApp()

    const trace = new File(['<gpx></gpx>'], 'huge.gpx', { type: 'application/gpx+xml' })
    Object.defineProperty(trace, 'size', { value: GPS_LIMITS.uploadBytes + 1 })
    const read = vi.fn(() => Promise.resolve('<gpx></gpx>'))
    Object.defineProperty(trace, 'text', { value: read })

    const input = container.querySelector('input[type="file"][accept*="gpx"]') as HTMLInputElement
    await user.upload(input, trace)

    expect(await screen.findByText(/The GPS trace exceeds the 16 MB limit\./)).toBeInTheDocument()
    expect(container.querySelector('.run-bar')).toHaveClass('error')
    expect(read).not.toHaveBeenCalled()
  })
})

describe('an undo with nothing to undo', () => {
  it('leaves the lap on screen current, and what the page last said', async () => {
    // The toolbar buttons are disabled when there is nothing to step to, but
    // Ctrl+Z is not, and it marked the project stale unconditionally: the app
    // claimed the lap it was showing had gone out of date against a track
    // nothing had touched.
    const user = userEvent.setup()
    const { container } = renderApp()
    await user.click(screen.getByRole('button', { name: /restore example/i }))
    const said = container.querySelector('.run-message')!.textContent
    expect(said).toMatch(/example restored/i)

    await user.keyboard('{Control>}z{/Control}')
    await user.keyboard('{Control>}y{/Control}')

    expect(lapHeading(container)).toBe('Estimated lap')
    expect(container.querySelector('.run-message')!.textContent).toBe(said)
  })

  it('solves the lap again when there is something to undo, from either button or keys', async () => {
    // The keyboard path marked the edit; the toolbar buttons once stepped the
    // history straight through and left the lap for the other track on screen.
    const user = userEvent.setup()
    const { container } = renderApp()
    const original = lapFigure(container)

    await user.click(screen.getByText(/name and coordinates/i))
    fireEvent.change(screen.getByLabelText(/point 1 · x/i), { target: { value: '-60' } })
    await solved(() => expect(lapHeading(container)).toBe('Estimated lap'))
    const edited = lapFigure(container)
    expect(edited).not.toBe(original)

    await user.click(screen.getByTitle(/undo/i))
    await solved(() => expect(lapFigure(container)).toBe(original))
    await user.keyboard('{Control>}y{/Control}')
    await solved(() => expect(lapFigure(container)).toBe(edited))
    await user.keyboard('{Control>}z{/Control}')
    await solved(() => expect(lapFigure(container)).toBe(original))
  })
})

describe('loading a circuit while a background photo is attached', () => {
  // Attached by importing a project that already carries a calibrated photo:
  // jsdom decodes no images, so the upload path cannot run here. It is the
  // same track shape either way, and the E2E suite covers the upload itself.
  const importWithPhoto = async (
    user: ReturnType<typeof userEvent.setup>,
    container: HTMLElement,
    track: TrackInput,
  ) => {
    const { project } = toProject(
      {
        ...track,
        background: {
          imageDataUrl: TINY_JPEG,
          imageWidthPx: 1200,
          imageHeightPx: 800,
          scaleMPerPx: 0.35,
        },
      },
      DEFAULT_KART,
      { safetyMarginM: 0.5, sampleCount: 240 },
    )
    const input = container.querySelector('input[type="file"][accept*="okl"]') as HTMLInputElement
    await user.upload(
      input,
      new File([JSON.stringify(project)], 'circuit.okl.json', { type: 'application/json' }),
    )
  }

  const photoIsAttached = () => screen.queryByLabelText(/known distance on the image/i) !== null
  const loadedWithPhoto = (name: string) =>
    `${name} loaded. ` + 'The background image is still attached: remove it if it does not show this circuit.'

  it('keeps the photo when the same circuit is loaded again', async () => {
    // The picker reads "Custom track" the moment a photo is attached, which is
    // what invites the click. Before #95, that click discarded the photo and
    // the run bar said only that the circuit had loaded.
    const user = userEvent.setup()
    const { container } = renderApp()

    const picker = screen.getByLabelText('Circuit')
    await importWithPhoto(user, container, PRESETS.oval)
    expect(await screen.findByLabelText(/known distance on the image/i)).toBeInTheDocument()
    expect(picker).toHaveValue('')

    await user.selectOptions(picker, 'oval')

    expect(photoIsAttached()).toBe(true)
    expect(container.querySelector('.run-message')).toHaveTextContent(loadedWithPhoto(PRESETS.oval.name))
  })

  // Nothing in the app looks at the picture, so it cannot tell which circuit a
  // photo shows. It used to guess from the track name, drop the photo when the
  // guess said "a different circuit", and state that as fact. In each case
  // below a guess -- by the name, by the circuit open when the photo arrived,
  // or by matching the centreline -- either drops a photo that may well show
  // the circuit being loaded, or keeps one without a word.

  it('keeps the photo when a different circuit is loaded, says so, and it can still be removed', async () => {
    // The app cannot tell this apart from a photo of Hairpin that was attached
    // while Oval happened to be open, which loading Hairpin should keep.
    const user = userEvent.setup()
    const { container } = renderApp()

    const picker = screen.getByLabelText('Circuit')
    await importWithPhoto(user, container, PRESETS.oval)
    expect(await screen.findByLabelText(/known distance on the image/i)).toBeInTheDocument()

    await user.selectOptions(picker, 'hairpin')

    expect(photoIsAttached()).toBe(true)
    expect(container.querySelector('.run-message')).toHaveTextContent(loadedWithPhoto(PRESETS.hairpin.name))

    await user.click(screen.getByRole('button', { name: /^remove$/i }))
    expect(photoIsAttached()).toBe(false)
  })

  it('keeps the photo of a circuit that was renamed before it is loaded again', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()

    const picker = screen.getByLabelText('Circuit')
    await importWithPhoto(user, container, PRESETS.oval)
    expect(await screen.findByLabelText(/known distance on the image/i)).toBeInTheDocument()

    const name = screen.getByLabelText(/track name/i)
    await user.clear(name)
    await user.type(name, 'My oval')

    await user.selectOptions(picker, 'oval')

    expect(photoIsAttached()).toBe(true)
    expect(container.querySelector('.run-message')).toHaveTextContent(loadedWithPhoto(PRESETS.oval.name))
  })

  it("says the photo is still there even when the track carried this circuit's name", async () => {
    // Hairpin's geometry saved under Oval's name. Going by the name, loading Oval
    // kept the photo over Oval's geometry and said nothing about it.
    const user = userEvent.setup()
    const { container } = renderApp()

    const picker = screen.getByLabelText('Circuit')
    await importWithPhoto(user, container, { ...PRESETS.hairpin, name: PRESETS.oval.name })
    expect(await screen.findByLabelText(/known distance on the image/i)).toBeInTheDocument()

    await user.selectOptions(picker, 'oval')

    expect(photoIsAttached()).toBe(true)
    expect(container.querySelector('.run-message')).toHaveTextContent(loadedWithPhoto(PRESETS.oval.name))
  })

  it('keeps the photo of a reopened project whose points were edited', async () => {
    // A saved project records geometry and no circuit, so the only way to name
    // its circuit is to match the centreline, and one nudged point defeats that.
    // Tracing a photo is exactly the work that nudges points.
    const user = userEvent.setup()
    const { container } = renderApp()

    const picker = screen.getByLabelText('Circuit')
    const nudged = PRESETS.adria.centerline.map((point, index) =>
      index === 0 ? { ...point, x: point.x + 0.5 } : point,
    )
    await importWithPhoto(user, container, { ...PRESETS.adria, centerline: nudged })
    expect(await screen.findByLabelText(/known distance on the image/i)).toBeInTheDocument()

    await user.selectOptions(picker, 'adria')

    expect(photoIsAttached()).toBe(true)
    expect(container.querySelector('.run-message')).toHaveTextContent(loadedWithPhoto(PRESETS.adria.name))
  })

  it('mentions no photo when none is attached', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()

    await user.selectOptions(screen.getByLabelText('Circuit'), 'oval')

    expect(container.querySelector('.run-message')).toHaveTextContent(/^Validation Oval loaded\.$/)
  })
})

describe('removing the last control point', () => {
  it('keeps the editor open and the focus it just handed over', async () => {
    // The index was clamped in an effect, which lands a render after the
    // centerline shrinks. For that one render `selectedPoint` was undefined,
    // the `{selectedPoint && …}` guard unmounted the whole editor, and an
    // uncontrolled `<details open>` lost both its open state and the focus the
    // remove button had just moved to the point picker — the exact fall to
    // <body> that the button's own comment exists to prevent.
    const user = userEvent.setup()
    const { container } = renderApp()

    await user.click(screen.getByText(/name and coordinates/i))
    const editor = container.querySelector('details.point-editor') as HTMLDetailsElement
    expect(editor.open).toBe(true)

    const picker = container.querySelector('#control-point') as HTMLSelectElement
    const lastIndex = picker.options.length - 1
    await user.selectOptions(picker, picker.options[lastIndex].value)

    await user.click(screen.getByRole('button', { name: new RegExp(`remove point ${lastIndex + 1}`, 'i') }))

    expect(container.querySelector('details.point-editor')).toBe(editor)
    expect(editor.open).toBe(true)
    expect(document.activeElement).toBe(container.querySelector('#control-point'))
  })
})

/**
 * The lap the app opens on, recomputed here so a test can name the sample it
 * expects rather than whichever one happens to be selected. `App` seeds itself
 * from exactly these inputs, and the browser solver is deterministic.
 */
const DEMO = solvedHere(PRESETS[DEFAULT_TRACK_KEY])
const DEMO_CORNERS = lapCorners(DEMO.samples)

/** The sample every panel is on, as the chart's readout states it. */
const readout = (container: HTMLElement) => container.querySelector('.hover-readout')?.textContent ?? ''

/** What that readout says at an instant. Speed and distance together name one. */
const readoutOf = ({ speedMps, distanceM }: { speedMps: number; distanceM: number }) =>
  `${(speedMps * 3.6).toFixed(0)} km/h${distanceM.toFixed(0)} m after the start`
const readoutAt = (index: number) => readoutOf(DEMO.samples[index])

/** The simulated clock, as `elapsed / lap s`. */
const playbackClock = (container: HTMLElement) =>
  container.querySelector('.playback-clock strong')?.textContent ?? ''

/**
 * Drive the replay by hand.
 *
 * The loop is `requestAnimationFrame`, so waiting on the wall clock would make
 * the distance covered depend on how busy the machine is. Every step here is
 * 400 ms of fake wall clock, comfortably past the 0.25 s ceiling the loop
 * clamps a delta to, so each frame advances the lap by exactly 0.25 s x rate
 * whatever timestamp the effect started from.
 */
function fakeFrames() {
  let clock = 1_000_000
  let nextId = 0
  const pending = new Map<number, FrameRequestCallback>()
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    nextId += 1
    pending.set(nextId, callback)
    return nextId
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void pending.delete(id))
  return async (count: number) => {
    for (let step = 0; step < count; step += 1) {
      const due = [...pending.values()]
      pending.clear()
      clock += 400
      await act(async () => {
        due.forEach((callback) => callback(clock))
      })
    }
  }
}
/** Simulated seconds one `fakeFrames` step covers at a given rate. */
const perFrameS = (rate: number) => 0.25 * rate

/**
 * jsdom lays nothing out, so an SVG reports a zero-sized box and a pointer
 * position over it means nothing until it is given one.
 */
function chartWithBox(): Element {
  const svg = screen.getByRole('img', { name: /speed, throttle and brake/i })
  Object.defineProperty(svg, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      left: 0,
      top: 0,
      width: 720,
      height: 176,
      right: 720,
      bottom: 176,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }),
  })
  return svg
}

/**
 * Stand in for the browser's download.
 *
 * `downloadProject` hands the file to an anchor and clicks it, and jsdom has no
 * navigation to give it, so the object URL and the click are intercepted and
 * the bytes read back out of the blob instead. Nothing reaches the disk.
 */
function captureDownload() {
  const blobs: Blob[] = []
  const names: string[] = []
  vi.spyOn(URL, 'createObjectURL').mockImplementation((source: Blob | MediaSource) => {
    blobs.push(source as Blob)
    return 'blob:openkartline-test'
  })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
    const link = [...document.body.querySelectorAll<HTMLAnchorElement>('a[download]')].pop()
    if (link) names.push(link.download)
  })
  return {
    count: () => names.length,
    filename: () => names[names.length - 1],
    project: async () => JSON.parse(await blobs[blobs.length - 1].text()),
  }
}

describe('playing the lap back', () => {
  it('opens the replay already running, and rewinds it when the toggle goes off', async () => {
    // Turning playback off is the only thing that clears the clock -- nothing
    // else does until a new lap is solved -- so a replay reopened after a first
    // pass would otherwise resume from wherever it was abandoned rather than
    // from the start line.
    const runFrames = fakeFrames()
    const user = userEvent.setup()
    const { container } = renderApp()

    const toggle = screen.getByRole('button', { name: 'Watch the lap' })
    await user.click(toggle)
    expect(screen.getByRole('button', { name: 'Pause playback' })).toBeInTheDocument()
    expect(playbackClock(container)).toMatch(/^0\.00 \//)

    await runFrames(8)
    expect(playbackClock(container)).toMatch(/^2\.00 \//)

    await user.click(toggle)
    expect(container.querySelector('.playback-bar')).toBeNull()

    await user.click(toggle)
    expect(playbackClock(container)).toMatch(/^0\.00 \//)
  })

  it('starts a newly solved lap at the start line, from the first frame it paints', async () => {
    // A new lap is a new clock. The reset used to be an effect keyed on the
    // result, and an effect lands a commit late: the commit installing the lap
    // painted the old elapsed time against the new lap before snapping back to
    // zero. So every commit is read here, not only the one the test ends on.
    const runFrames = fakeFrames()
    const user = userEvent.setup()
    const painted: string[] = []
    const { container } = render(
      <Profiler id="app" onRender={() => painted.push(playbackClock(document.body))}>
        <I18nProvider>
          <App />
        </I18nProvider>
      </Profiler>,
    )

    await user.click(screen.getByRole('button', { name: 'Watch the lap' }))
    await runFrames(8)
    expect(playbackClock(container)).toBe(`2.00 / ${DEMO.lapTimeS.toFixed(2)} s`)

    // More power is a different lap time, so a commit painting the old clock
    // against the new lap cannot be mistaken for one from before the solve.
    const faster = solvedHere(PRESETS[DEFAULT_TRACK_KEY], { ...DEFAULT_KART, powerHp: 20 })
    const newLap = ` / ${faster.lapTimeS.toFixed(2)} s`
    expect(faster.lapTimeS.toFixed(2)).not.toBe(DEMO.lapTimeS.toFixed(2))

    painted.length = 0
    // In one change, so there is one new lap and not one for each digit.
    fireEvent.change(screen.getByLabelText(/power/i), { target: { value: '20' } })
    await solved(() => expect(playbackClock(container)).toContain(newLap))

    const ofNewLap = painted.filter((clock) => clock.endsWith(newLap))
    expect(ofNewLap.length).toBeGreaterThan(0)
    expect(ofNewLap).toEqual(ofNewLap.map(() => `0.00${newLap}`))
    expect(playbackClock(container)).toBe(`0.00${newLap}`)
  })

  it('stops the clock on pause and picks it up again on play', async () => {
    // Pause has to stop the animation loop, not merely flip the icon: the
    // scrub, the kart and every panel that follows it read one elapsed time,
    // and a paused replay whose clock keeps running moves all of them.
    const runFrames = fakeFrames()
    const user = userEvent.setup()
    const { container } = renderApp()

    await user.click(screen.getByRole('button', { name: 'Watch the lap' }))
    await runFrames(4)
    expect(playbackClock(container)).toMatch(/^1\.00 \//)

    await user.click(screen.getByRole('button', { name: 'Pause playback' }))
    await runFrames(4)
    expect(playbackClock(container)).toMatch(/^1\.00 \//)

    await user.click(screen.getByRole('button', { name: 'Play lap' }))
    await runFrames(4)
    expect(playbackClock(container)).toMatch(/^2\.00 \//)
  })

  it('covers three times as much lap per frame at 3x, without moving the lap time', async () => {
    // The rate scales wall-clock advance only. Applied to the solved lap
    // instead, the same four frames would still cover 1.00 s and the lap time
    // beside the clock would be the thing that shrank.
    const runFrames = fakeFrames()
    const user = userEvent.setup()
    const { container } = renderApp()

    await user.click(screen.getByRole('button', { name: 'Watch the lap' }))
    await runFrames(4)
    expect(playbackClock(container)).toMatch(/^1\.00 \//)

    await user.click(screen.getByRole('button', { name: '3x' }))
    expect(screen.getByRole('button', { name: '3x' })).toHaveAttribute('aria-pressed', 'true')

    await runFrames(4)
    expect(playbackClock(container)).toMatch(/^4\.00 \//)
    expect(playbackClock(container)).toContain(`/ ${DEMO.lapTimeS.toFixed(2)} s`)
  })

  it('moves the whole replay to the instant that was scrubbed to', async () => {
    // The scrub is the only control that can put the kart somewhere the clock
    // has not reached, and it feeds the same elapsed time the animation loop
    // does -- so the readout has to land on the sample for that instant rather
    // than the slider just redrawing itself.
    const runFrames = fakeFrames()
    const user = userEvent.setup()
    const { container } = renderApp()

    await user.click(screen.getByRole('button', { name: 'Watch the lap' }))
    await runFrames(4)

    const scrubbed = 10
    // The instant itself, which falls between two samples.
    const landing = frameAtElapsed(DEMO, scrubbed)!
    fireEvent.change(screen.getByLabelText('Position in the lap'), {
      target: { value: String(scrubbed) },
    })

    expect(playbackClock(container)).toMatch(/^10\.00 \//)
    expect(readout(container)).toBe(readoutOf(landing))
    // The bar above the chart reads the same kart, so it gives the same figures.
    expect(container.querySelector('.playback-speed')).toHaveTextContent(
      `${(landing.speedMps * 3.6).toFixed(0)} km/h${landing.distanceM.toFixed(0)} m`,
    )

    // Back to start rewinds without pausing.
    await user.click(screen.getByRole('button', { name: 'Back to start' }))
    expect(playbackClock(container)).toMatch(/^0\.00 \//)
    expect(screen.getByRole('button', { name: 'Pause playback' })).toBeInTheDocument()
  })

  it('hands the selection to the moving kart, and gives it back when playback stops', async () => {
    // While the lap plays, every panel reads the kart's instant rather than the
    // pointer, so the charts and the results panel cannot drift away from what
    // the canvas is drawing. The pointer selection is only borrowed, though:
    // stopping has to return the sample the user picked, and the chart must not
    // be able to take it away in the meantime.
    const runFrames = fakeFrames()
    const user = userEvent.setup()
    const { container } = renderApp()

    const picked = DEMO_CORNERS[1].startIndex
    await user.click(screen.getByRole('button', { name: 'Show corner 2 on the map' }))
    expect(readout(container)).toBe(readoutAt(picked))

    await user.click(screen.getByRole('button', { name: 'Watch the lap' }))
    await runFrames(8)

    const driving = frameAtElapsed(DEMO, 8 * perFrameS(1))!
    expect(driving.index).not.toBe(picked)
    expect(readout(container)).toBe(readoutOf(driving))

    // The chart hands its hover straight to the selection when the lap is
    // still; while it plays that would fight the kart for the same state.
    fireEvent.pointerMove(chartWithBox(), { clientX: 377, clientY: 40 })
    expect(readout(container)).toBe(readoutOf(driving))

    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(readout(container)).toBe(readoutAt(picked))
    expect(container.querySelector('.selected-kart circle')?.getAttribute('cx')).toBe(
      String(DEMO.samples[picked].position.x),
    )
  })
})

describe('picking a sample', () => {
  it('moves the canvas, the charts and the results panel onto the same sample', async () => {
    // Three panels, one index. A reference is only useful if the corner drawn
    // on the map, the cursor on the trace and the speed in the panel are the
    // same corner, so both entry points have to land all three together.
    const user = userEvent.setup()
    const { container } = renderApp()

    const fromPanel = DEMO_CORNERS[2].startIndex
    await user.click(screen.getByRole('button', { name: 'Show corner 3 on the map' }))
    expect(readout(container)).toBe(readoutAt(fromPanel))
    expect(container.querySelector('.selected-kart circle')?.getAttribute('cx')).toBe(
      String(DEMO.samples[fromPanel].position.x),
    )

    // Half way along the plot, which runs from 66 to 706 of the 720 pixels, is
    // the sample nearest to half the lap's distance; distinct from the panel's
    // choice, so nothing here is satisfied by the previous state.
    const half = DEMO.trackLengthM / 2
    const middle = DEMO.samples.reduce((nearest, sample) =>
      Math.abs(sample.distanceM - half) < Math.abs(nearest.distanceM - half) ? sample : nearest,
    )
    fireEvent.pointerMove(chartWithBox(), { clientX: 386, clientY: 40 })
    expect(readout(container)).toBe(readoutAt(middle.index))
    expect(container.querySelector('.selected-kart circle')?.getAttribute('cx')).toBe(
      String(middle.position.x),
    )

    // And the numbered markers on the map itself, the third way in.
    const fromCanvas = DEMO_CORNERS[4].startIndex
    expect(fromCanvas).not.toBe(fromPanel)
    fireEvent.click(container.querySelectorAll('.corner-marker')[4])
    expect(readout(container)).toBe(readoutAt(fromCanvas))
    expect(container.querySelector('.selected-kart circle')?.getAttribute('cx')).toBe(
      String(DEMO.samples[fromCanvas].position.x),
    )
  })
})

describe('a lap with fewer samples than the one before', () => {
  it('cuts the pick to its own last sample, and does not bring the old one back', async () => {
    // Every reader clamps the pick to the lap being drawn, so a pick past the
    // end of a short lap shows as its last sample. The stored pick has to be
    // cut as well, or the next long lap brings back a place the screen had
    // already stopped showing.
    let samples = 200
    const lapOf = (count: number) => {
      const lap = solvedHere(PRESETS[DEFAULT_TRACK_KEY])
      return {
        ...API_RESULT,
        summary: { ...API_RESULT.summary, track_length_m: lap.samples[count - 1].distanceM },
        samples: Array.from({ length: count }, (_, index) => {
          const { position, distanceM, speedMps } = lap.samples[index]
          return {
            ...API_RESULT.samples[0],
            s_m: distanceM,
            x_m: position.x,
            y_m: position.y,
            speed_mps: speedMps,
          }
        }),
      }
    }
    const asked = heldEngine(() => apiResponse(lapOf(samples)))
    const user = userEvent.setup()
    const { container } = renderApp()
    const again = await screen.findByRole('button', { name: /simulate again/i })
    await solved(() => expect(asked).toHaveLength(1))
    asked[0].release()
    expect(await screen.findByText(/solved by the Python engine/i)).toBeInTheDocument()

    fireEvent.pointerMove(chartWithBox(), { clientX: 720, clientY: 40 })
    const cut = () => container.querySelector('.selected-kart circle')?.getAttribute('cx')
    const at = (index: number) => String(lapOf(200).samples[index].x_m)
    expect(cut()).toBe(at(199))

    samples = 20
    await user.click(again)
    await solved(() => expect(asked).toHaveLength(2))
    asked[1].release()
    await solved(() => expect(cut()).toBe(at(19)))

    samples = 200
    await user.click(again)
    await solved(() => expect(asked).toHaveLength(3))
    asked[2].release()
    await solved(() =>
      expect(container.querySelectorAll('.line-casing')[0].getAttribute('d')!.length).toBeGreaterThan(1000),
    )
    expect(cut()).toBe(at(19))
  })
})

describe('the import button in the header', () => {
  it('opens the project picker and not one of the other two hidden file inputs', async () => {
    // Three file inputs are hidden in the page -- the project, the background
    // image and the GPS trace -- and the header button reaches its own by ref.
    // Reaching the wrong one would still open a picker, so the button would
    // look like it worked while offering the wrong file types.
    const user = userEvent.setup()
    const { container } = renderApp()

    const opened: string[] = []
    container.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach((input) => {
      input.addEventListener('click', () => opened.push(input.accept))
    })
    expect(opened).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Import' }))

    expect(opened).toEqual(['.json,.okl.json,application/json'])
  })
})

describe('saving the project', () => {
  afterEach(() => vi.restoreAllMocks())

  it('writes the track and kart that are on screen, not the ones it started from', async () => {
    // Save builds the file from the live inputs at the moment it is clicked.
    // The file is the only thing the user leaves with, so it has to carry the
    // circuit they loaded and the edit they made, under a name taken from that
    // same track rather than from the example the session opened on.
    const user = userEvent.setup()
    const saved = captureDownload()
    renderApp()

    await user.selectOptions(screen.getByLabelText('Circuit'), 'oval')
    const power = screen.getByLabelText(/power/i)
    await user.clear(power)
    await user.type(power, '18')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/project \.okl\.json saved/i)).toBeInTheDocument()

    expect(saved.count()).toBe(1)
    expect(saved.filename()).toBe('validation-oval.okl.json')
    const project = await saved.project()
    expect(project.project.name).toBe('Validation Oval')
    expect(project.kart.parameters.power_hp).toBe(18)
    expect(project.track.raw_centerline).toHaveLength(PRESETS.oval.centerline.length)
  })

  it('carries the warnings the build produced into the run bar', async () => {
    // A background over the file budget is dropped from the project and kept
    // only as its calibration. The note saying so is the user's only sign that
    // the picture is not in the file they just saved, so it has to travel with
    // the confirmation instead of being discarded alongside the image.
    const user = userEvent.setup()
    const saved = captureDownload()
    const { container } = renderApp()

    const { project } = toProject(
      {
        ...PRESETS.oval,
        background: {
          imageDataUrl: TINY_JPEG,
          imageWidthPx: 1200,
          imageHeightPx: 800,
          scaleMPerPx: 0.35,
        },
      },
      DEFAULT_KART,
      { safetyMarginM: 0.5, sampleCount: 240 },
    )
    // Past the 500 KB image budget, inside the 1 MiB project limit: it imports
    // and then cannot be saved back.
    project.track.background!.image_data_url = `data:image/jpeg;base64,${'A'.repeat(700_000)}`
    const input = container.querySelector('input[type="file"][accept*="okl"]') as HTMLInputElement
    await user.upload(
      input,
      new File([JSON.stringify(project)], 'heavy.okl.json', { type: 'application/json' }),
    )
    expect(await screen.findByLabelText(/known distance on the image/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save' }))

    const runMessage = container.querySelector('.run-message')?.textContent ?? ''
    expect(runMessage).toContain('Project .okl.json saved to your device.')
    expect(runMessage).toContain('background image was too large for the file')

    const written = await saved.project()
    expect(written.track.background.image_data_url).toBeUndefined()
    expect(written.track.background.scale_m_per_px).toBe(0.35)
  })

  it('refuses to save an out-of-range input, and downloads nothing', async () => {
    // Save has its own guard: the Simulate button is disabled when the inputs
    // are invalid, but Save is not, so without it the user would walk away with
    // a file the app itself would reject on import.
    const user = userEvent.setup()
    const saved = captureDownload()
    const { container } = renderApp()

    const power = screen.getByLabelText(/power/i)
    await user.clear(power)
    await user.type(power, '500')

    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/fix the highlighted fields before saving/i)).toBeInTheDocument()
    expect(container.querySelector('.run-bar')).toHaveClass('error')
    expect(saved.count()).toBe(0)
  })
})

describe('the language switch', () => {
  it('re-renders a sentence composed before the switch, in both directions', async () => {
    // The run bar holds its message as parts and renders it at paint, so a
    // sentence built when the circuit was loaded follows the toggle instead of
    // freezing in the language that was on screen when the click happened. The
    // return trip is the half a one-way test cannot see: a switch that only
    // ever adds the second locale looks identical to one that works.
    const user = userEvent.setup()
    renderApp()

    await user.selectOptions(screen.getByLabelText('Circuit'), 'oval')
    expect(screen.getByText(/Validation Oval loaded\./)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'PT' }))
    expect(await screen.findByText(/Validation Oval carregado\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'PT' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'EN' }))
    expect(await screen.findByText(/Validation Oval loaded\./)).toBeInTheDocument()
    expect(screen.queryByText(/carregado/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('re-renders an engine failure caught before the switch', async () => {
    // `runSimulation` rendered its own failures with the translator it was
    // handed, so the run bar held the English sentence as plain text and kept
    // it after the toggle while the header beside it turned Portuguese.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: unknown) =>
        String(input).includes('/health')
          ? new Response('{}', { status: 200 })
          : new Response('Internal Server Error', { status: 500 }),
      ),
    )
    const user = userEvent.setup()
    renderApp()
    expect(await screen.findByText('Python engine connected')).toBeInTheDocument()
    expect(await screen.findByText(/responded with HTTP 500\./)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'PT' }))
    expect(await screen.findByText(/respondeu com HTTP 500\./)).toBeInTheDocument()
    expect(screen.queryByText(/responded with HTTP 500/)).not.toBeInTheDocument()
  })
})

describe('an engine that rejects several fields', () => {
  it('shows every one of them, not just the first', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: unknown) =>
        String(input).includes('/health')
          ? new Response('{}', { status: 200 })
          : new Response(
              JSON.stringify({
                detail: [
                  { loc: ['body', 'kart', 'power_hp'], msg: 'too big' },
                  { loc: ['body', 'settings', 'sample_count'], msg: 'too small' },
                ],
              }),
              { status: 422, headers: { 'Content-Type': 'application/json' } },
            ),
      ),
    )
    const { container } = renderApp()
    expect(await screen.findByText('Python engine connected')).toBeInTheDocument()

    expect(await screen.findByText(/rejected settings\.sample_count/)).toBeInTheDocument()
    expect(container.querySelector('.run-message')).toHaveTextContent(
      'The engine rejected kart.power_hp: too big. The engine rejected settings.sample_count: too small.',
    )
  })
})

describe('opening a link to a lap', () => {
  const goTo = (hash: string) => window.history.replaceState(null, '', `/${hash}`)
  const senior = toKartInput(KART_PRESETS.senior)

  it('starts on that lap, and never draws the example first', () => {
    goTo('#track=adria&kart=senior')
    const laps: string[] = []
    let container: HTMLElement | null = null
    const { container: root } = render(
      <I18nProvider>
        <Profiler id="app" onRender={() => container && laps.push(lapFigure(container))}>
          <App />
        </Profiler>
      </I18nProvider>,
      { container: (container = document.body.appendChild(document.createElement('div'))) },
    )
    const wanted = clock(solvedHere(PRESETS.adria, senior).lapTimeS)
    expect(lapFigure(root)).toBe(wanted)
    expect(new Set(laps)).toEqual(new Set([wanted]))
    expect(screen.getByLabelText('Circuit')).toHaveValue('adria')
    expect(screen.getByLabelText('Class')).toHaveValue('senior')
    expect(window.location.hash).toBe('#track=adria&kart=senior')
  })

  it('opens a track that is in no list, with its name, credit and margin', () => {
    const track: TrackInput = {
      ...PRESETS.oval,
      name: 'Quintal',
      attribution: 'Somebody, CC BY 4.0',
      centerline: PRESETS.oval.centerline.map(({ x, y }) => ({ x: x * 1.1 + 0.123, y: y * 1.1 })),
    }
    const kart = { ...DEFAULT_KART, driverMassKg: 90 }
    const fragment = `#${lapFragment({ track, kart, safetyMarginM: 0.35 })}`
    goTo(fragment)
    const { container } = renderApp()
    expect(screen.getByRole('heading', { name: 'Quintal' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Custom track: Quintal' })).toBeInTheDocument()
    expect(container.querySelector('.track-attribution')).toHaveTextContent('Shape: Somebody, CC BY 4.0.')
    expect(container.querySelector('#margin')).toHaveValue(0.35)
    const settings = { safetyMarginM: 0.35, sampleCount: stationCountFor(track) }
    expect(lapFigure(container)).toBe(clock(simulateInBrowser({ track, kart, settings }).lapTimeS))
    // It says what is on screen, so it stays for a reload.
    expect(window.location.hash).toBe(fragment)
  })

  it.each([
    ['#line=AAAA&width=8&check=nope', /could not be opened.*incomplete or was changed/],
    ['#track=nowhere', /could not be opened.*not in this app/],
    ['#track=adria&power=900', /could not be opened.*Power must be between 1 and 100 hp/],
    [`#line=${'A'.repeat(20_000)}`, /could not be opened.*longer than any/],
  ])('shows the example and the reason for %s', (hash, reason) => {
    goTo(hash)
    const { container } = renderApp()
    expect(screen.getByLabelText('Circuit')).toHaveValue(DEFAULT_TRACK_KEY)
    expect(lapFigure(container)).toBe(clock(solvedHere(PRESETS[DEFAULT_TRACK_KEY]).lapTimeS))
    expect(container.querySelector('.run-bar.error .run-message')).toHaveTextContent(reason)
    // The address does not go on claiming a lap that is not there.
    expect(window.location.hash).toBe('')
  })

  it('follows a link put into the address of the open page, and leaves the lap for a bad one', () => {
    const { container } = renderApp()
    const follow = (hash: string) => {
      goTo(hash)
      act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')))
    }
    follow('#track=oval')
    const oval = clock(solvedHere(PRESETS.oval).lapTimeS)
    expect(lapFigure(container)).toBe(oval)
    expect(container.querySelector('.run-message')).toHaveTextContent('Validation Oval opened from a link.')

    follow('#track=nowhere')
    expect(lapFigure(container)).toBe(oval)
    expect(container.querySelector('.run-bar.error')).toHaveTextContent(/could not be opened/)
    // And the address goes back to it, or a reload would bring up another one.
    expect(window.location.hash).toBe('#track=oval')

    // Somebody else's fragment is not a lap, and takes nothing away.
    follow('#workspace')
    expect(lapFigure(container)).toBe(oval)
    expect(window.location.hash).toBe('#track=oval')
  })

  it('can be undone, back to the track that was being worked on', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    await user.selectOptions(screen.getByLabelText('Circuit'), 'oval')
    await user.click(screen.getByText(/name and coordinates/i))
    fireEvent.change(screen.getByLabelText(/point 1 · x/i), { target: { value: '-3' } })
    await solved(() => expect(lapHeading(container)).toBe('Estimated lap'))
    const edited = lapFigure(container)

    goTo('#track=genk')
    act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')))
    expect(screen.getByLabelText('Circuit')).toHaveValue('genk')
    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(screen.getByLabelText(/point 1 · x/i)).toHaveValue(-3)
    expect(lapFigure(container)).toBe(edited)
  })
})

describe('the address of the page', () => {
  const address = () => window.location.hash

  it('names a lap picked from the lists, and says nothing once it is edited', async () => {
    const user = userEvent.setup()
    renderApp()
    expect(address()).toBe('')
    await user.selectOptions(screen.getByLabelText('Circuit'), 'casteloBranco')
    expect(address()).toBe('#track=castelo-branco')
    await user.selectOptions(screen.getByLabelText('Class'), 'junior')
    expect(address()).toBe('#track=castelo-branco&kart=junior')
    expect(window.history.length).toBe(1)

    // Typed in, so it stays out of the browser's history.
    const weight = screen.getByLabelText(/driver weight/i)
    await user.clear(weight)
    await user.type(weight, '71')
    expect(address()).toBe('')
    await user.selectOptions(screen.getByLabelText('Class'), 'junior')
    expect(address()).toBe('#track=castelo-branco&kart=junior')
    await user.click(screen.getByRole('button', { name: 'Restore example' }))
    expect(address()).toBe('')
  })

  it('leaves a fragment alone that is not a lap', () => {
    window.history.replaceState(null, '', '/#workspace')
    renderApp()
    expect(address()).toBe('#workspace')
  })

  it('stays when the skip link is followed, which moves the focus and nothing else', async () => {
    const user = userEvent.setup()
    Element.prototype.scrollIntoView = vi.fn()
    renderApp()
    await user.selectOptions(screen.getByLabelText('Circuit'), 'adria')
    const steps = window.history.length
    await user.click(screen.getByRole('link', { name: 'Skip to the track' }))
    expect(address()).toBe('#track=adria')
    // Nor is there a step in the history for Back to go to.
    expect(window.history.length).toBe(steps)
    expect(screen.getByRole('region', { name: 'Track map' })).toHaveFocus()
  })

  it('goes into "Copy link" in full, edited or not, and not while the lap cannot be solved', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve())
    renderApp()
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    const button = screen.getByRole('button', { name: 'Copy link' })
    fireEvent.click(button)
    await vi.waitFor(() =>
      expect(writeText).toHaveBeenLastCalledWith(`${window.location.origin}/#track=le-mans`),
    )
    const weight = screen.getByLabelText(/driver weight/i)
    await user.clear(weight)
    await user.type(weight, '81.5')
    fireEvent.click(button)
    await vi.waitFor(() =>
      expect(writeText).toHaveBeenLastCalledWith(
        expect.stringMatching(/\/#check=[0-9a-z]+&track=le-mans&driver=81\.5$/),
      ),
    )
    await user.clear(weight)
    await user.type(weight, '900')
    expect(button).toBeDisabled()
  })
})

describe('a GPS session', () => {
  it('comes in as one lap, under the name of the file, with the best lap beside the estimate', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    const { points, lapTimeS } = drivenSession(PRESETS.baltar, { laps: 4 })
    await user.upload(
      container.querySelector('input[type="file"][accept*="gpx"]') as HTMLInputElement,
      new File([asGpx(points)], 'Baltar 12 October.gpx', { type: 'application/gpx+xml' }),
    )
    // No length of its own: the map has it, and it used to be another one.
    expect(await screen.findByText(/^4 complete laps found in the GPS file/)).not.toHaveTextContent(
      /\d\.\d|km/,
    )
    // Not the name of the circuit that was open, which this is not.
    expect(screen.getByRole('heading', { name: 'Baltar 12 October' })).toBeInTheDocument()
    // Nor its credit, for a shape that somebody else drew.
    expect(container.querySelector('.track-attribution')).toBeNull()
    expect(lapHeading(container)).toBe('Estimated lap')

    const driven = () => container.querySelector('.driven-lap strong')?.textContent
    const [minutes, seconds] = driven()!.split(':').map(Number)
    expect(Math.abs(minutes * 60 + seconds - lapTimeS)).toBeLessThan(0.4)

    // The cut is on a straight of the app's choosing, so nothing that leaves the
    // screen may say the distances count from the line painted on the track.
    const written = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve())
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: written } })
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    await vi.waitFor(() => expect(written).toHaveBeenCalledOnce())
    for (const text of [written.mock.calls[0][0], container.querySelector('.table-note')!.textContent]) {
      expect(text).toContain('from the start marked on the map')
      expect(text).toContain('The start line painted on the track may be somewhere else.')
      expect(text).not.toMatch(/from the start line/)
    }

    // Another kart is another estimate of the same track.
    const before = { lap: lapFigure(container), driven: driven() }
    await user.selectOptions(screen.getByLabelText('Class'), 'senior')
    await solved(() => expect(lapFigure(container)).not.toBe(before.lap))
    expect(driven()).toBe(before.driven)

    // Another shape is not the track it was driven on, until that is undone.
    await user.click(screen.getByRole('button', { name: 'Edit track' }))
    await user.click(screen.getByRole('button', { name: /remove last/i }))
    expect(driven()).toBeUndefined()
    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(driven()).toBe(before.driven)
    await user.selectOptions(screen.getByLabelText('Circuit'), 'oval')
    expect(driven()).toBeUndefined()
  })

  it('leaves the lap on screen when there is no lap in the file, and says why', async () => {
    const user = userEvent.setup()
    const { container } = renderApp()
    const before = lapFigure(container)
    const pits = Array.from({ length: 60 }, (_, index) => ({
      lat: -20 + index * 3e-5,
      lon: -30,
      timeS: index,
    }))
    await user.upload(
      container.querySelector('input[type="file"][accept*="gpx"]') as HTMLInputElement,
      new File([asGpx(pits)], 'pits.gpx', { type: 'application/gpx+xml' }),
    )
    expect(
      await screen.findByText(/There is no full lap in this file: it ends 197 m from/),
    ).toBeInTheDocument()
    expect(lapFigure(container)).toBe(before)
    expect(screen.getByLabelText('Circuit')).toHaveValue(DEFAULT_TRACK_KEY)
  })
})

describe('loading the page again', () => {
  /** Long enough for the lap on screen to be kept. */
  const keep = () => act(() => new Promise((resolve) => setTimeout(resolve, 350)))

  it('brings back a typed kart and an imported track, with the lap that was driven on it', async () => {
    const user = userEvent.setup()
    const first = renderApp()
    const { points } = drivenSession(PRESETS.voltaRedonda, { laps: 3 })
    await user.upload(
      first.container.querySelector('input[type="file"][accept*="gpx"]') as HTMLInputElement,
      new File([asGpx(points)], 'Tuesday.gpx', { type: 'application/gpx+xml' }),
    )
    await screen.findByText(/^3 complete laps found/)
    fireEvent.change(screen.getByLabelText(/driver weight/i), { target: { value: '81.5' } })
    await solved(() => expect(lapHeading(first.container)).toBe('Estimated lap'))
    const before = {
      lap: lapFigure(first.container),
      driven: first.container.querySelector('.driven-lap')!.textContent,
    }
    await keep()
    first.unmount()

    const { container } = renderApp()
    expect(screen.getByRole('heading', { name: 'Tuesday' })).toBeInTheDocument()
    expect(container.querySelector('#driver-mass')).toHaveValue(81.5)
    expect(lapFigure(container)).toBe(before.lap)
    expect(container.querySelector('.driven-lap')).toHaveTextContent(before.driven!)
    expect(container.querySelector('.run-message')).toHaveTextContent('Tuesday, as you left it.')
    // It is in no address, so the address does not say it.
    expect(window.location.hash).toBe('')

    // And "Restore example" is the end of it.
    await user.click(screen.getByRole('button', { name: 'Restore example' }))
    await keep()
    cleanup()
    renderApp()
    expect(screen.getByLabelText('Circuit')).toHaveValue(DEFAULT_TRACK_KEY)
    expect(document.querySelector('#driver-mass')).toHaveValue(75)
  }, 20_000)

  it('opens the link in the address, if there is one, and not what was kept', async () => {
    const first = renderApp()
    fireEvent.change(screen.getByLabelText(/driver weight/i), { target: { value: '81.5' } })
    await keep()
    first.unmount()
    window.history.replaceState(null, '', '/#track=adria&kart=senior')
    const second = renderApp()
    expect(screen.getByLabelText('Circuit')).toHaveValue('adria')
    expect(screen.getByLabelText('Class')).toHaveValue('senior')
    second.unmount()

    // A link that cannot be opened takes nothing away from it either.
    window.history.replaceState(null, '', '/#track=nowhere')
    renderApp()
    expect(document.querySelector('.run-bar.error')).toHaveTextContent(/could not be opened/)
    expect(document.querySelector('#driver-mass')).toHaveValue(81.5)
  })

  it('goes back to the last lap that could be solved', async () => {
    const first = renderApp()
    const weight = screen.getByLabelText(/driver weight/i)
    fireEvent.change(weight, { target: { value: '81.5' } })
    await keep()
    fireEvent.change(weight, { target: { value: '900' } })
    await keep()
    first.unmount()
    renderApp()
    expect(document.querySelector('#driver-mass')).toHaveValue(81.5)
  })
})

describe('on a phone', () => {
  const inOrder = (container: HTMLElement, selectors: string[]) => {
    const places = selectors.map((selector) => container.querySelector(selector)!)
    return places.every(
      (place, index) =>
        index === 0 ||
        !!(places[index - 1].compareDocumentPosition(place) & Node.DOCUMENT_POSITION_FOLLOWING),
    )
  }
  const PHONE_ORDER = ['#preset', '#workspace', '.lap-time', '.braking-table', '#track-form', '#kart-form']

  it('puts the forms after the lap, closed, and turning it back loses nothing in them', async () => {
    const turn = stubPhone()
    const user = userEvent.setup()
    const { container } = renderApp()
    expect(inOrder(container, PHONE_ORDER)).toBe(true)
    const power = container.querySelector('#power') as HTMLInputElement
    expect(power).not.toBeVisible()

    const heading = screen.getByRole('button', { name: /^Kart and driver/ })
    expect(heading).toHaveAttribute('aria-expanded', 'false')
    expect(heading).toHaveTextContent('13 hp, 190 kg with driver, grip 1.05')
    await user.click(heading)
    expect(heading).toHaveAttribute('aria-expanded', 'true')
    expect(power).toBeVisible()
    await user.clear(power)

    act(() => turn(false))
    expect(inOrder(container, ['#preset', '#track-form', '#kart-form', '#workspace', '.lap-time'])).toBe(true)
    // The same field, still empty, and still the one being typed in.
    expect(container.querySelector('#power')).toBe(power)
    expect(power.value).toBe('')
    expect(container.querySelector('#track-width')).toBeVisible()
  })

  it('says what is wrong with an input, whichever form is closed over it', async () => {
    stubPhone()
    const { container } = renderApp()
    fireEvent.change(container.querySelector('#power')!, { target: { value: '900' } })
    expect(container.querySelector('.run-message')).toHaveTextContent('Power must be between 1 and 100 hp.')
    expect(container.querySelector('.issue-list')).toBeVisible()
    expect(container.querySelector('.issue-list')).toHaveTextContent('Power must be between 1 and 100 hp.')
  })

  it('keeps a message until it is closed, and none for what the page shows anyway', async () => {
    stubPhone()
    window.history.replaceState(null, '', '/#track=nowhere')
    const user = userEvent.setup()
    const { container } = renderApp()
    const bar = () => container.querySelector('.run-bar')!
    expect(bar()).not.toHaveClass('quiet')
    await user.click(screen.getByRole('button', { name: 'Close this message' }))
    expect(bar()).toHaveClass('quiet')
    // Announced all the same, for whoever cannot see that the map changed.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Circuit' }), 'oval')
    expect(bar()).toHaveClass('quiet')
    expect(container.querySelector('.run-message')).toHaveTextContent('Validation Oval loaded.')
    expect(screen.queryByRole('button', { name: 'Close this message' })).toBeNull()
  })

  it('keeps saving, opening and starting over, and puts undo beside the points', async () => {
    stubPhone()
    const user = userEvent.setup()
    const { container } = renderApp()
    await user.click(screen.getByRole('button', { name: /^Import or edit a track/ }))
    const form = container.querySelector('#track-form')!
    for (const name of ['Import', 'Save', 'Restore example'])
      expect(form).toContainElement(screen.getByRole('button', { name }))

    await user.click(screen.getByRole('button', { name: 'Edit track' }))
    const undo = screen.getByRole('button', { name: /undo/i })
    expect(container.querySelector('.canvas-foot')).toContainElement(undo)
    await user.click(screen.getByRole('button', { name: /remove last/i }))
    const points = () => container.querySelectorAll('.control-point').length
    expect(points()).toBe(PRESETS[DEFAULT_TRACK_KEY].centerline.length - 1)
    await user.click(undo)
    expect(points()).toBe(PRESETS[DEFAULT_TRACK_KEY].centerline.length)
  })

  it('reads out the corner that was picked, on the map', async () => {
    stubPhone()
    Element.prototype.scrollIntoView = vi.fn()
    const user = userEvent.setup()
    const { container } = renderApp()
    const [corner] = lapCorners(solvedHere(PRESETS[DEFAULT_TRACK_KEY]).samples)
    await user.click(screen.getByRole('button', { name: 'Show corner 1 on the map' }))
    expect(container.querySelector('.map-readout')).toHaveTextContent(
      `1Brake at ${Math.round(corner.brake!.distanceM)} mslowest ${Math.round(corner.apex.speedMps * 3.6)} km/h, throttle at ${Math.round(corner.throttle!.distanceM)} m`,
    )
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
    expect(container.querySelector('.canvas-legend')).toBeNull()
  })
})
