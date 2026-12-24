import { useRef, type PointerEvent } from 'react'
import { cornerAt, type LapCorner } from '../domain/corners'
import type { LapSample, SimulationResult } from '../domain/types'
import { useElementSize } from '../hooks/useElementSize'
import { useI18n } from '../i18n/context'

interface LapChartsProps {
  result: SimulationResult
  corners: LapCorner[]
  selectedSample: number | null
  /**
   * The instant to mark and read out: the selected sample, or the kart itself
   * during the replay, which is between two samples most of the time. Read off
   * the nearest one, the chart gave a speed the bar above it did not.
   */
  cursor: { distanceM: number; speedMps: number } | null
  onSelectedSample: (index: number | null) => void
}

const FALLBACK = { width: 720, height: 190 }
const LEFT = 66
const RIGHT = 14
/** Room above the plot for the corner numbers, and below it for the distances. */
const TOP = 24
const BOTTOM = 22
/** The two pedal lanes under the speed trace. */
const LANE = 14
const LANE_GAP = 6
/** Between the speed trace and the lanes, so its lowest figure clears the first lane's name. */
const LANES_OFFSET = 14
/** Room two neighbouring numbers need between their middles, in pixels, by their digits. */
const roomBetween = (a: number, b: number) => 4 + 3.7 * (String(a).length + String(b).length)
const DISTANCE_STEPS_M = [20, 50, 100, 200, 500, 1000, 2000]

/** Where the sample nearest to a distance is; the lap is closed, so the end is also the start. */
function sampleAt(samples: LapSample[], distanceM: number): number {
  let nearest = 0
  samples.forEach((sample, index) => {
    if (Math.abs(sample.distanceM - distanceM) < Math.abs(samples[nearest].distanceM - distanceM))
      nearest = index
  })
  return nearest
}

export function LapCharts({ result, corners, selectedSample, cursor, onSelectedSample }: LapChartsProps) {
  const { t, n } = useI18n()
  // Drawn one unit to the pixel, so the text is the size the stylesheet says
  // at any width.
  const svgRef = useRef<SVGSVGElement>(null)
  const { width, height } = useElementSize(svgRef, FALLBACK)
  const swipe = useRef<{ x: number; y: number; along: boolean } | null>(null)
  const { samples, trackLengthM } = result

  const plotWidth = Math.max(1, width - LEFT - RIGHT)
  const lanes = LANES_OFFSET + 2 * LANE + LANE_GAP
  const speedHeight = Math.max(20, height - TOP - BOTTOM - lanes)
  const speedBottom = TOP + speedHeight
  const throttleTop = speedBottom + LANES_OFFSET
  const brakeTop = throttleTop + LANE + LANE_GAP
  const plotBottom = brakeTop + LANE

  const x = (distanceM: number) => LEFT + (distanceM / trackLengthM) * plotWidth
  const speeds = samples.map((sample) => sample.speedMps * 3.6)
  const topSpeed = Math.ceil(Math.max(...speeds) / 10) * 10
  const lowSpeed = Math.min(topSpeed - 10, Math.max(0, Math.floor((Math.min(...speeds) - 4) / 10) * 10))
  const speedY = (kph: number) => TOP + ((topSpeed - kph) / (topSpeed - lowSpeed)) * speedHeight

  // Path data, not display: SVG reads a comma as a coordinate separator, so a
  // localised number here is a different path.
  const at = (px: number, py: number) => `${px.toFixed(1)} ${py.toFixed(1)}`
  // The lap is closed, so every trace runs on to the start line's own value.
  const trace = (valueY: (sample: LapSample) => number) =>
    [
      ...samples.map((sample) => at(x(sample.distanceM), valueY(sample))),
      at(x(trackLengthM), valueY(samples[0])),
    ]
      .map((point, index) => `${index ? 'L' : 'M'} ${point}`)
      .join(' ')
  const speedPath = trace((sample) => speedY(sample.speedMps * 3.6))
  // A pedal is drawn where the map says it is down. The raw channels also hold
  // dabs of a few metres, chatter from the sampled curvature that
  // `stabiliseDriveModes` takes out of the line and the table; left in here they
  // would be braking zones with no number and no row.
  const lane = (top: number, pedal: 'throttle' | 'brake') =>
    `${trace((sample) => top + (1 - (sample.mode === pedal ? sample[pedal] : 0)) * LANE)} L ${at(x(trackLengthM), top + LANE)} L ${at(x(0), top + LANE)} Z`

  const step =
    DISTANCE_STEPS_M.find((candidate) => (candidate / trackLengthM) * plotWidth >= 64) ??
    DISTANCE_STEPS_M.at(-1)!
  const ticks = Array.from({ length: Math.floor(trackLengthM / step) + 1 }, (_, index) => index * step)
  const activeCorner = cornerAt(corners, selectedSample, samples.length)
  const startOf = (corner: LapCorner) => (corner.brake ?? samples[corner.startIndex]).distanceM
  // On a phone two zones can start closer together than their numbers are wide.
  // The second number is left out; its zone, its row and the map still have it.
  const numbered: LapCorner[] = []
  for (const corner of corners) {
    const last = numbered.at(-1)
    if (!last || x(startOf(corner)) - x(startOf(last)) >= roomBetween(last.number, corner.number))
      numbered.push(corner)
  }

  const pointAt = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const pointerX = ((event.clientX - rect.left) / rect.width) * width
    const ratio = Math.max(0, Math.min(1, (pointerX - LEFT) / plotWidth))
    onSelectedSample(sampleAt(samples, ratio * trackLengthM))
  }

  /** A finger that goes up or down is scrolling the page past the chart, not reading it. */
  const swipesAlong = (event: PointerEvent) => {
    const from = swipe.current
    if (!from) return false
    const across = Math.abs(event.clientX - from.x)
    from.along ||= across > 6 && across > Math.abs(event.clientY - from.y)
    return from.along
  }

  return (
    <section className="chart-card" aria-label={t('results.telemetryAria')}>
      <div className="chart-heading">
        <h2>{t('results.speedAndInputs')}</h2>
        {cursor ? (
          <p className="hover-readout">
            <strong>{n(cursor.speedMps * 3.6)} km/h</strong>
            <span>{t('results.distanceAfterStart', { distance: n(cursor.distanceM) })}</span>
          </p>
        ) : (
          <p className="chart-help">{t('results.legendHelp')}</p>
        )}
      </div>
      <svg
        ref={svgRef}
        className="lap-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={t('results.chartAria')}
        onPointerDown={(event) => {
          swipe.current = { x: event.clientX, y: event.clientY, along: false }
        }}
        onPointerMove={(event) => {
          if (event.pointerType === 'touch' && !swipesAlong(event)) return
          pointAt(event)
        }}
        onPointerUp={pointAt}
        // A finger has to lift before its reading can be seen, so that stays.
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch') onSelectedSample(null)
        }}
      >
        {corners.map((corner) => {
          const startM = startOf(corner)
          const brakedSamples = brakedSpan(samples, corner)
          // A zone that crosses the start line is drawn as its two ends.
          const endM =
            brakedSamples > 0
              ? samples[(corner.startIndex + brakedSamples) % samples.length].distanceM
              : startM
          const pieces =
            endM >= startM
              ? [[startM, endM]]
              : [
                  [startM, trackLengthM],
                  [0, endM],
                ]
          return (
            <g
              key={corner.number}
              className={`chart-corner${corner.number === activeCorner?.number ? ' active' : ''}`}
            >
              {pieces.map(([from, to]) => (
                <rect
                  key={from}
                  x={x(from)}
                  y={TOP}
                  width={Math.max(0, x(to) - x(from))}
                  height={plotBottom - TOP}
                />
              ))}
              <line x1={x(startM)} y1={TOP - 3} x2={x(startM)} y2={plotBottom} />
              {numbered.includes(corner) && (
                <text x={x(startM)} y={TOP - 8} textAnchor="middle">
                  {corner.number}
                </text>
              )}
            </g>
          )
        })}
        {[topSpeed, (topSpeed + lowSpeed) / 2, lowSpeed].map((kph) => (
          <g key={kph} className="chart-grid">
            <line x1={LEFT} y1={speedY(kph)} x2={width - RIGHT} y2={speedY(kph)} />
            <text x={LEFT - 8} y={speedY(kph) + 4} textAnchor="end" className="axis-label">
              {kph === topSpeed ? `${kph} km/h` : kph}
            </text>
          </g>
        ))}
        {ticks.map((tick) => (
          <text
            key={tick}
            x={x(tick)}
            y={height - 5}
            textAnchor={tick ? 'middle' : 'start'}
            className="axis-label"
          >
            {tick === 0 ? '0' : `${n(tick)} m`}
          </text>
        ))}
        <path d={speedPath} className="speed-line" />
        <text x={LEFT - 8} y={throttleTop + LANE - 3} textAnchor="end" className="axis-label">
          {t('results.legendThrottle')}
        </text>
        <path d={lane(throttleTop, 'throttle')} className="throttle-line" />
        <text x={LEFT - 8} y={brakeTop + LANE - 3} textAnchor="end" className="axis-label">
          {t('results.legendBrake')}
        </text>
        <path d={lane(brakeTop, 'brake')} className="brake-line" />
        {cursor && (
          <g className="chart-cursor">
            <line x1={x(cursor.distanceM)} y1={TOP} x2={x(cursor.distanceM)} y2={plotBottom} />
            <circle cx={x(cursor.distanceM)} cy={speedY(cursor.speedMps * 3.6)} r="4.5" />
          </g>
        )}
      </svg>
    </section>
  )
}

/** How many samples of a corner are braked, counted from its braking point. */
function brakedSpan(samples: LapSample[], corner: LapCorner): number {
  let span = 0
  while (span < corner.sampleSpan && samples[(corner.startIndex + span) % samples.length].mode === 'brake')
    span += 1
  return span
}
