import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { lapCorners } from '../domain/corners'
import { KART_PRESETS, PRESETS, toKartInput } from '../domain/presets'
import { simulateInBrowser } from '../domain/simulator'
import { stationCountFor } from '../domain/stations'
import { I18nProvider } from '../i18n/I18nProvider'
import { LapCharts } from './LapCharts'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const track = PRESETS.casteloBranco
const result = simulateInBrowser({
  track,
  kart: toKartInput(KART_PRESETS.senior),
  settings: { safetyMarginM: 0.15, sampleCount: stationCountFor(track) },
})
const corners = lapCorners(result.samples)

/** The chart, laid out at a width: jsdom measures nothing, so the observer is told. */
function chartAt(width: number) {
  let report: ResizeObserverCallback = () => {}
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        report = callback
      }
      observe() {}
      disconnect() {}
    },
  )
  const { container } = render(
    <I18nProvider>
      <LapCharts
        result={result}
        corners={corners}
        selectedSample={null}
        cursor={null}
        onSelectedSample={vi.fn()}
      />
    </I18nProvider>,
  )
  act(() =>
    report(
      [{ contentRect: { width, height: 180 } } as ResizeObserverEntry],
      undefined as unknown as ResizeObserver,
    ),
  )
  const numbers = [...container.querySelectorAll('.chart-corner text')].map((text) => ({
    number: Number(text.textContent),
    x: Number(text.getAttribute('x')),
  }))
  return { container, numbers }
}

describe('the size of the chart', () => {
  it('is the one it is laid out at from the first paint, before any observer answers', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 330, 180))
    const { container } = render(
      <I18nProvider>
        <LapCharts
          result={result}
          corners={corners}
          selectedSample={null}
          cursor={null}
          onSelectedSample={vi.fn()}
        />
      </I18nProvider>,
    )
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 330 180')
  })
})

describe('the corner numbers above the chart', () => {
  it('are all there on a desktop', () => {
    const { container, numbers } = chartAt(740)
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 740 180')
    expect(numbers.map(({ number }) => number)).toEqual(corners.map((corner) => corner.number))
  })

  it('leave out the ones that would run into their neighbour on a phone, and keep every zone', () => {
    const { container, numbers } = chartAt(330)
    expect(container.querySelectorAll('.chart-corner')).toHaveLength(corners.length)
    expect(numbers.length).toBeLessThan(corners.length)
    expect(numbers.length).toBeGreaterThan(corners.length / 2)
    numbers.slice(1).forEach(({ number, x }, index) => {
      const before = numbers[index]
      const digits = String(before.number).length + String(number).length
      // 13 px figures are about 7 px wide each.
      expect(x - before.x).toBeGreaterThan((digits * 7) / 2)
    })
  })
})
