import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lapCorners, type LapCorner } from '../domain/corners'
import { closedModeRuns } from '../domain/driveMode'
import { DEFAULT_KART, PRESETS } from '../domain/presets'
import { simulateInBrowser } from '../domain/simulator'
import { stationCountFor } from '../domain/stations'
import type { SimulationResult } from '../domain/types'
import { formatLapTime } from '../i18n/formatNumber'
import { I18nProvider } from '../i18n/I18nProvider'
import { stubPhone } from '../test/phone'
import { ResultsPanel } from './ResultsPanel'

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

const track = PRESETS.adria
const result = simulateInBrowser({
  track,
  kart: DEFAULT_KART,
  settings: { safetyMarginM: 0.15, sampleCount: stationCountFor(track) },
})
const corners = lapCorners(result.samples)

type Props = React.ComponentProps<typeof ResultsPanel>

function renderPanel(overrides: Partial<Props> = {}) {
  const props: Props = {
    track,
    kart: DEFAULT_KART,
    result,
    corners,
    current: true,
    driven: null,
    link: 'https://example.test/#track=adria',
    selectedSample: null,
    onSelect: vi.fn(),
    ...overrides,
  }
  const panel = (next: Partial<Props> = {}) => (
    <I18nProvider>
      <ResultsPanel {...props} {...next} />
    </I18nProvider>
  )
  const view = render(panel())
  return { ...view, onSelect: props.onSelect, update: (next: Partial<Props>) => view.rerender(panel(next)) }
}

/** The clipboard, as something that remembers what it was given or turns it away. */
function stubClipboard(writeText: (text: string) => Promise<void>) {
  const spy = vi.fn(writeText)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: spy } })
  return spy
}

const cellsOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent)

describe('the braking table', () => {
  it('lists every braking zone of the lap, in order, with where it starts and ends', () => {
    renderPanel()
    const rows = within(screen.getByRole('table', { name: 'Where to brake' }))
      .getAllByRole('row')
      .slice(1)
    const zones = closedModeRuns(result.samples.map((sample) => sample.mode)).filter(
      (run) => run.mode === 'brake',
    )
    expect(rows).toHaveLength(zones.length)
    expect(rows.length).toBeGreaterThan(8)
    rows.forEach((row, index) => {
      const { brake, apex, throttle } = corners[index]
      expect(cellsOf(row).slice(0, 3)).toEqual([
        `${brake!.distanceM.toLocaleString('en', { maximumFractionDigits: 0 })} m`,
        `${(apex.speedMps * 3.6).toFixed(0)} km/h`,
        `${throttle!.distanceM.toLocaleString('en', { maximumFractionDigits: 0 })} m`,
      ])
    })
  })

  it('selects the corner of the row that is clicked, and marks the one being driven', () => {
    const { onSelect, update } = renderPanel()
    const button = screen.getByRole('button', { name: 'Show corner 4 on the map' })
    fireEvent.click(button)
    expect(onSelect).toHaveBeenCalledWith(corners[3].startIndex)

    // From anywhere inside the corner, not only from its first metre: the row
    // follows the chart and the replay as well as the click.
    update({ selectedSample: corners[3].apex.sampleIndex })
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(button.closest('tr')).toHaveClass('active')
    expect(screen.getByRole('button', { name: 'Show corner 3 on the map' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('says so when a corner needs no brakes, and when a lap needs none at all', () => {
    const lift: LapCorner = { ...corners[0], brake: null, throttle: null }
    const { update } = renderPanel({ corners: [lift] })
    expect(cellsOf(screen.getAllByRole('row')[1]).slice(0, 3)).toEqual([
      'lift off',
      `${(lift.apex.speedMps * 3.6).toFixed(0)} km/h`,
      '–',
    ])
    update({ corners: [] })
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByText(/takes the whole lap flat out/i)).toBeInTheDocument()
  })
})

describe('copying the table', () => {
  it('copies every braking zone, rounded as the table rounds it', async () => {
    const written = stubClipboard(() => Promise.resolve())
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await screen.findByText('Braking points copied.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()

    const text = written.mock.calls[0][0]
    const rows = screen.getAllByRole('row').slice(1).map(cellsOf)
    expect(rows.length).toBe(corners.length)
    rows.forEach(([brake, slowest, throttle], index) => {
      expect(text).toContain(`${index + 1}. brake at ${brake}, slowest ${slowest}, throttle at ${throttle}\n`)
    })
    expect(text).toContain('Adria Karting Raceway\n')
    expect(text).toContain(
      `Estimated lap ${document.querySelector('.lap-figure strong')!.textContent} (smooth baseline)`,
    )
    expect(text).toContain('13 hp, 190 kg with driver, grip 1.05')
    // What the reader has to know, and the credit the geometry's licence asks for.
    expect(text).toMatch(/not checked against real laps/)
    expect(text).toMatch(/OpenStreetMap contributors/)
    expect(text).toContain(COUNTED_FROM)
  })

  const COUNTED_FROM =
    'Distances count along the racing line, from the start marked on the map. The start line painted on the track may be somewhere else.'

  it.each([
    ['taken from a map', PRESETS.adria],
    ['drawn, driven, or sent without a credit', PRESETS.oval],
  ])('says where the distances count from on a track %s', (_, track) => {
    // No file says where the painted line is, and a driver counting metres from
    // it has to be told. Nothing on a track says which way it came in, either.
    renderPanel({ track })
    expect(document.querySelector('.table-note')).toHaveTextContent(COUNTED_FROM)
  })

  it.each([
    ['refuses', () => stubClipboard(() => Promise.reject(new Error('NotAllowedError')))],
    ['has no clipboard', () => vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })],
  ])('says nothing was copied when the browser %s, and offers the text', async (_name, arrange) => {
    // A driver who thinks they copied their braking points and did not is worse
    // off than one who sees an error.
    arrange()
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))

    expect(await screen.findByText(/nothing was copied/i)).toBeVisible()
    expect(screen.queryByText('Copied')).toBeNull()
    const text = screen.getByRole('textbox', { name: 'Braking points as text' }) as HTMLTextAreaElement
    expect(text.value).toContain('1. brake at')
    expect(text).toHaveFocus()
    expect(text.selectionEnd - text.selectionStart).toBe(text.value.length)
  })

  it('takes back what it said once the lap changes', async () => {
    stubClipboard(() => Promise.reject(new Error('NotAllowedError')))
    const { update } = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(await screen.findByText(/nothing was copied/i)).toBeInTheDocument()
    update({ kart: { ...DEFAULT_KART, powerHp: 30 } })
    expect(screen.queryByText(/nothing was copied/i)).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('printing the table', () => {
  it('opens the print dialog, and keeps the credit and the caution on the sheet', () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    const { container } = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalledOnce()
    const note = container.querySelector('.print-note')
    expect(note).toHaveTextContent(/the simulation is an estimate/i)
    expect(note).toHaveTextContent(/OpenStreetMap contributors/)
  })
})

describe('what the lap time is worth', () => {
  it('names the line beside the time, in both languages', () => {
    const { unmount } = renderPanel()
    expect(screen.getByText('smooth baseline').closest('.lap-figure')).toContainElement(
      screen.getByText(formatLapTime(result.lapTimeS)),
    )
    unmount()
    localStorage.setItem('okl.locale', 'pt-BR')
    renderPanel()
    expect(screen.getByText('linha-base suave').closest('.lap-figure')).toContainElement(
      screen.getByText(formatLapTime(result.lapTimeS)),
    )
  })

  it('calls a lap for earlier inputs the previous one, and lets nobody take it away', () => {
    renderPanel({ current: false })
    expect(screen.getByRole('heading', { name: 'Previous lap' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled()
  })

  it('shows in the open that the coarser solver answered, or that the margin was not kept', () => {
    const warned: SimulationResult = {
      ...result,
      warnings: [
        { key: 'project.warningSolverFallback' },
        { key: 'project.warningEdgeGap', params: { gap: 4, margin: 15 } },
        { key: 'project.warningMvpEstimate' },
      ],
    }
    const { container } = renderPanel({ result: warned })
    const open = container.querySelector('.urgent-notes')!
    expect(open).toHaveTextContent(/estimated with the coarser anchor model/i)
    expect(open).toHaveTextContent(/within 4 cm of the edge. Your margin asks for 15 cm/i)
    // The standing assumptions stay behind the summary; warning about them on
    // every lap is how the two above would stop being read.
    expect(open).not.toHaveTextContent(/simplified model/i)
    expect(container.querySelector('.assumptions')).toHaveTextContent(/simplified model/i)
  })

  it('never says the line fits when the kart hangs over the edge', () => {
    // The panel used to answer its own warning with "stays on the track".
    const over: SimulationResult = {
      ...result,
      edgeGapM: -0.12,
      warnings: [
        { key: 'project.warningOverEdge', params: { overlap: 12 } },
        { key: 'project.warningNotConverged' },
        { key: 'project.warningMvpEstimate' },
      ],
    }
    for (const [locale, warning, contradiction] of [
      ['en', /hangs 12 cm over the edge/i, /stays on the track|cm from the edge/i],
      ['pt-BR', /passa 12 cm da borda/i, /dentro da pista|cm da borda/i],
    ] as const) {
      localStorage.setItem('okl.locale', locale)
      const { container, unmount } = renderPanel({ result: over })
      const open = container.querySelector('.urgent-notes')!
      expect(open).toHaveTextContent(warning)
      open.remove()
      expect(container).not.toHaveTextContent(contradiction)
      unmount()
    }
  })

  it('has no warning to show on a shipped circuit', () => {
    const { container } = renderPanel()
    expect(container.querySelector('.urgent-notes')).toBeNull()
    expect(container.querySelector('.assumptions')).toHaveTextContent(
      /side of the kart is 17 cm from the edge/i,
    )
  })

  it('says there is no lap when there is none', () => {
    renderPanel({ result: null, corners: [] })
    expect(screen.getByRole('heading', { name: 'No lap yet' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('sending the lap to somebody', () => {
  const link = 'https://example.test/#track=adria'

  it('copies the link and nothing else, so that a messenger shows its preview', async () => {
    const writeText = stubClipboard(() => Promise.resolve())
    renderPanel({ link })
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByRole('button', { name: 'Link copied' })).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledExactlyOnceWith(link)
    expect(screen.getByText('Link copied. It opens this track with this kart.')).toHaveAttribute(
      'role',
      'status',
    )
  })

  it('says that the photo stayed behind, where there is one', async () => {
    stubClipboard(() => Promise.resolve())
    const background = {
      imageDataUrl: 'data:image/png;base64,',
      imageWidthPx: 10,
      imageHeightPx: 10,
      scaleMPerPx: 1,
    }
    renderPanel({ link, track: { ...track, background } })
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByText(/The photo stays here/)).not.toHaveClass('visually-hidden')
  })

  it('says when nothing was copied, and leaves the link selected', async () => {
    stubClipboard(() => Promise.reject(new Error('denied')))
    renderPanel({ link })
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    const field = await screen.findByRole('textbox', { name: 'Link to this lap' })
    expect(field).toHaveValue(link)
    expect(field).toHaveFocus()
    expect(screen.getByText(/Nothing was copied: select the link/)).toBeInTheDocument()
  })

  it('is off while there is no lap a link could open', () => {
    renderPanel({ link: null })
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeDisabled()
  })

  it('opens the sheet of a phone that has one, and copies on one that has not', async () => {
    stubPhone()
    const share = vi.fn(() => Promise.resolve())
    const writeText = vi.fn(() => Promise.resolve())
    vi.stubGlobal('navigator', { ...navigator, share, clipboard: { writeText } })
    const { unmount } = renderPanel({ link })
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    await vi.waitFor(() => expect(share).toHaveBeenCalledExactlyOnceWith({ title: track.name, url: link }))
    expect(writeText).not.toHaveBeenCalled()
    unmount()

    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } })
    renderPanel({ link })
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce())
  })

  it('takes a closed sheet for an answer, and copies when the sheet does not open', async () => {
    stubPhone()
    const writeText = vi.fn(() => Promise.resolve())
    const share = vi.fn(() => Promise.reject(new DOMException('closed', 'AbortError')))
    vi.stubGlobal('navigator', { ...navigator, share, clipboard: { writeText } })
    renderPanel({ link })
    const button = screen.getByRole('button', { name: 'Share' })
    fireEvent.click(button)
    await vi.waitFor(() => expect(share).toHaveBeenCalledOnce())
    await Promise.resolve()
    expect(writeText).not.toHaveBeenCalled()

    share.mockImplementation(() => Promise.reject(new DOMException('no target', 'NotAllowedError')))
    fireEvent.click(button)
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith(link))
  })
})

describe('a lap that was driven', () => {
  it('stands beside the estimate, to the tenth, with no verdict on the difference', () => {
    const { container, update } = renderPanel({ driven: { timeS: result.lapTimeS + 1.23, laps: 5 } })
    const note = () => container.querySelector('.driven-lap')
    expect(note()).toHaveTextContent('Your best of 5 laps')
    expect(note()!.querySelector('strong')!.textContent).toMatch(/^1:1\d\.\d$/)
    // Most of the difference is how the track was read out of the file.
    expect(note()).toHaveTextContent('up to 7 s quicker than the driver')
    expect(note()).not.toHaveTextContent(/slower|faster|1\.2/)

    update({ driven: { timeS: result.lapTimeS - 0.52, laps: 1 } })
    expect(note()).toHaveTextContent('Your lap')
    update({ driven: null })
    expect(note()).toBeNull()
  })
})

describe('the width of a mapped track', () => {
  const said = () => document.querySelector('.assumptions')!.textContent
  const printed = () => document.querySelector('.print-note')!.textContent

  it('is called an estimate until somebody sets it', () => {
    const { update } = renderPanel({ track: PRESETS.adria })
    expect(said()).toContain('so 8 m is an estimate')
    expect(printed()).toContain('The 8 m width is an estimate')
    for (const track of [
      { ...PRESETS.adria, widthM: 9 },
      { ...PRESETS.oval, widthM: 8 },
    ]) {
      update({ track })
      expect(said()).not.toContain('estimate. The distance')
      expect(printed()).not.toContain('width')
    }
  })
})
