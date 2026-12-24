import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * The moment between the first lap on screen and the arrival of the other
 * circuits. Each test gets the app as a browser does, with only the first
 * circuit, and decides when the rest arrive, or that they do not.
 */
let arrive: (() => void) | undefined
let fail: (() => void) | undefined
/** Settled once the app has asked for them, which is when there is something to answer. */
const settle = async (how: () => (() => void) | undefined) => {
  await vi.waitFor(() => expect(how()).toBeDefined())
  how()!()
}

beforeEach(async () => {
  window.localStorage.clear()
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  const real = await vi.importActual<typeof import('./domain/circuitShapes')>('./domain/circuitShapes')
  arrive = undefined
  fail = undefined
  vi.resetModules()
  vi.doMock('./domain/circuitShapes', () => {
    return new Promise((resolve, reject) => {
      arrive = () => resolve({ CIRCUIT_FILES: real.CIRCUIT_FILES })
      fail = () => reject(new Error('offline'))
    })
  })
})
afterEach(() => {
  vi.doUnmock('./domain/circuitShapes')
  vi.unstubAllGlobals()
})

const mapName = () => screen.getByRole('heading', { level: 2, name: /Le Mans|Genk|Oval|Lonato/ }).textContent
const message = (container: HTMLElement) => container.querySelector('.run-message')!.textContent

async function openApp() {
  const [{ default: App }, { I18nProvider }] = await Promise.all([
    import('./App'),
    import('./i18n/I18nProvider'),
  ])
  const view = render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  )
  // The request goes out right after the first paint.
  await act(() => new Promise((done) => setTimeout(done, 20)))
  return view
}

describe('a circuit picked before its shape is here', () => {
  it('leaves the lap on screen alone, says what it is waiting for, and then opens', async () => {
    const user = userEvent.setup()
    const { container } = await openApp()
    const before = container.querySelector('.lap-figure strong')!.textContent
    await user.selectOptions(screen.getByLabelText('Circuit'), 'genk')

    expect(message(container)).toBe('Fetching Karting Genk…')
    expect(screen.getByLabelText('Circuit')).toHaveValue('genk')
    expect(mapName()).toBe('Le Mans Karting International')
    expect(container.querySelector('.lap-figure strong')).toHaveTextContent(before!)

    await settle(() => arrive)
    await vi.waitFor(() => expect(mapName()).toBe('Karting Genk'))
    expect(container.querySelector('.lap-figure strong')).not.toHaveTextContent(before!)
    expect(message(container)).toBe('Karting Genk loaded.')
    await vi.waitFor(() => expect(window.location.hash).toBe('#track=genk'))
  })

  it('gives way to whatever was picked after it', async () => {
    const user = userEvent.setup()
    const { container } = await openApp()
    await user.selectOptions(screen.getByLabelText('Circuit'), 'genk')
    await user.selectOptions(screen.getByLabelText('Circuit'), 'oval')
    expect(mapName()).toBe('Validation Oval')
    await settle(() => arrive)
    await act(() => new Promise((done) => setTimeout(done, 50)))
    expect(mapName()).toBe('Validation Oval')
    expect(screen.getByLabelText('Circuit')).toHaveValue('oval')
    expect(message(container)).toBe('Validation Oval loaded.')
  })

  it('says so when it cannot be fetched, and keeps the lap that was there', async () => {
    const user = userEvent.setup()
    const { container } = await openApp()
    await user.selectOptions(screen.getByLabelText('Circuit'), 'lonato')
    await settle(() => fail)
    await vi.waitFor(() =>
      expect(message(container)).toBe(
        'South Garda Karting, Lonato could not be fetched. Check your connection and pick it again.',
      ),
    )
    expect(container.querySelector('.run-bar')).toHaveClass('error')
    expect(screen.getByLabelText('Circuit')).toHaveValue('leMans')
    expect(mapName()).toBe('Le Mans Karting International')
  })
})

describe('a link to a circuit whose shape is not here yet', () => {
  it('is known for one before it is read, and is not mistaken for an unknown name', async () => {
    const { namesUnfetchedCircuit, readLapFragment } = await import('./services/lapLink')
    const { loadCircuits } = await import('./domain/presets')
    expect(namesUnfetchedCircuit('#track=genk&kart=senior')).toBe(true)
    for (const here of ['', '#workspace', '#track=le-mans', '#track=oval', '#track=nowhere', '#line=AAAA'])
      expect(namesUnfetchedCircuit(here), here).toBe(false)
    expect(() => readLapFragment('#track=genk')).toThrow(
      expect.objectContaining({ notes: [{ key: 'share.circuitNotFetched' }] }),
    )

    const loaded = loadCircuits()
    await settle(() => arrive)
    await loaded
    expect(namesUnfetchedCircuit('#track=genk')).toBe(false)
    expect(readLapFragment('#track=genk')!.track.name).toBe('Karting Genk')
  })

  it('put into the address of the open page, waits for it too', async () => {
    const { container } = await openApp()
    window.history.replaceState(null, '', '/#track=genk')
    act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')))
    expect(mapName()).toBe('Le Mans Karting International')
    await settle(() => arrive)
    await vi.waitFor(() => expect(mapName()).toBe('Karting Genk'))
    expect(message(container)).toBe('Karting Genk opened from a link.')
  })

  it('says why it was not opened when the shape never comes', async () => {
    const { container } = await openApp()
    window.history.replaceState(null, '', '/#track=genk')
    act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')))
    await settle(() => fail)
    await vi.waitFor(() =>
      expect(message(container)).toBe(
        'The lap in this link could not be opened. The circuit could not be fetched. Check your connection and open the link again.',
      ),
    )
  })
})
