import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, Maximize, PenLine, Play, Plus, Ruler, Spline, Square, Trash2 } from 'lucide-react'
import { cornerAt, type LapCorner } from '../domain/corners'
import { closedModeRuns } from '../domain/driveMode'
import { insertPointNearestSegment } from '../domain/editorGeometry'
import { distance, pathLength, toCentimetre } from '../domain/geometry'
import { useI18n } from '../i18n/context'
import type { PlaybackFrame } from '../domain/playback'
import { widthIsEstimate } from '../domain/presets'
import { buildCanonicalTrackGeometry } from '../domain/trackGeometry'
import { noteForError } from '../domain/localisedError'
import { imagePixelsFromWorld, scaleFromCalibration } from '../domain/trackImage'
import type { DriveMode, LapSample, Point, ResultNote, SimulationResult, TrackInput } from '../domain/types'
import { INPUT_LIMITS } from '../domain/validation'
import { useElementSize } from '../hooks/useElementSize'
import { useMapGestures } from '../hooks/useMapGestures'
import { usePhone } from '../hooks/usePhone'
import { pastTheLine, placeCornerLabels, startLabelSide } from './cornerLabels'
import { CLOSEST_M, fitPoints, shownArea, viewWith, WIDEST_M, worldAt, type ScreenPoint } from './mapView'

/**
 * Target spacing along the control polyline, in metres, used to pick how many
 * stations the corridor is drawn with.
 *
 * The drawn boundary comes out coarser than this -- the polyline understates
 * the spline it approximates, and the outer edge is longer than the centre --
 * so 1.5 here lands around 2.4 m on the widest real circuit. That is the
 * quantity that matters: at a 20 m radius a 2.4 m chord sits 0.04 m off the
 * true curve, against 0.57 m at the fixed 180 stations this replaces.
 */
const DISPLAY_CHORD_M = 1.5
const MIN_DISPLAY_STATIONS = 180
const MAX_DISPLAY_STATIONS = 900

/**
 * `view` is where the app starts: the lap, with nothing on it to grab. The
 * other three change the track, and are reached through "Edit track".
 */
export type EditorTool = 'view' | 'edit' | 'add' | 'calibrate'

interface TrackCanvasProps {
  track: TrackInput
  result: SimulationResult | null
  /** The rows of the braking table for `result`. */
  corners: LapCorner[]
  /**
   * Whether `result` was solved on the road being drawn. While a point is being
   * dragged it was not, and the line is then shown as the old one it is.
   */
  lineFits: boolean
  selectedSample: number | null
  tool: EditorTool
  fitRequest: number
  playbackEnabled: boolean
  playbackFrame: PlaybackFrame | null
  onPlaybackToggle: () => void
  onToolChange: (tool: EditorTool) => void
  onPointsChange: (points: Point[], checkpoint?: boolean) => void
  onSelectedSample: (index: number | null) => void
  /** Confirmed calibration: pixel length of the marked segment and its real length. */
  onCalibrate: (pixelDistance: number, realMeters: number) => void
  /** Undo and redo, which on a phone belong beside the points they undo. */
  historyTools?: ReactNode
}

const MODE_COLORS = { brake: '#ff5c4d', coast: '#ffd166', throttle: '#6ee7a8' }

/** Marks that are read, not measured, are sized on screen and not in metres. */
const LABEL_RADIUS_PX = 11
const MIN_LINE_PX = 4.5
const KART_LENGTH_PX = 20
/**
 * How far above and below its own box the map is drawn, behind the tools and
 * the legend: the 2.9rem the stylesheet leaves for them.
 */
const BLEED_PX = 46
/** What the map assumes about its own size until it has been laid out. */
const UNMEASURED = { width: 800, height: 500 }
/** From the edge of the road to the middle of the word beside the start line. */
const START_WORD_PX = 44
const START_WORD_ROOM_PX = 26
/** And to the arrow between the two. */
const START_ARROW_PX = 11
/** How far from a number, and from the line, a tap still means it. A fingertip is 40 px across. */
const NUMBER_REACH_PX = 24
const LINE_REACH_PX = 28
/** The line is drawn about as wide as a kart when there is room for it. */
const LINE_WIDTH_M = 1.2

/**
 * A second channel for what the racing line is doing, because the first one is
 * red, amber and green -- the axis red-green colour blindness runs along, and
 * around one man in twelve cannot separate the braking segments from the
 * throttle segments by hue. The line is the product, so it cannot be the one
 * thing only some readers can read.
 *
 * Throttle stays solid: it is the ordinary state, so the interruptions read as
 * the exceptions they are. Lengths are in widths of the line, so the pattern
 * keeps its proportions at any zoom.
 */
const MODE_DASHES: Record<keyof typeof MODE_COLORS, [number, number] | undefined> = {
  brake: [1.3, 0.7],
  coast: [3.4, 1.4],
  throttle: undefined,
}

const pathOf = (points: Point[], close = true) =>
  points.length
    ? // Path data, not display: never localised, see i18n/formatNumber.ts.
      `M ${points.map((point) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' L ')}${close ? ' Z' : ''}`
    : ''

interface ModeRun {
  mode: DriveMode
  points: Point[]
}

/**
 * Group consecutive samples that share a drive mode into single polylines.
 *
 * One filtered `<line>` per sample means hundreds of blurred SVG nodes to
 * repaint on every drag; a lap only has a handful of brake/coast/throttle runs.
 * Each run repeats its successor's first point so the colours stay joined.
 */
function racingLineRuns(samples: LapSample[]): ModeRun[] {
  const runs: ModeRun[] = []
  samples.forEach((sample, index) => {
    const next = samples[(index + 1) % samples.length]
    const current = runs[runs.length - 1]
    if (current && current.mode === sample.mode) current.points.push(next.position)
    else runs.push({ mode: sample.mode, points: [sample.position, next.position] })
  })
  return runs
}

/** The road under each braking zone, edge to edge, as one outline per zone. */
function brakingAreas(samples: LapSample[]): Point[][] {
  return closedModeRuns(samples.map((sample) => sample.mode))
    .filter((run) => run.mode === 'brake')
    .map((run) => {
      // One station past the end, so the area reaches where the next mode starts.
      const zone = Array.from(
        { length: run.length + 1 },
        (_, step) => samples[(run.start + step) % samples.length],
      )
      return [
        ...zone.map((sample) => sample.leftBoundary),
        ...zone.map((sample) => sample.rightBoundary).reverse(),
      ]
    })
}

const SCALE_STEPS_M = [1, 2, 5, 10, 20, 50, 100, 200, 500]
/** The longest round distance that fits in about a tenth of the map's width. */
function scaleBarLength(pixelsPerMetre: number): number {
  return SCALE_STEPS_M.filter((step) => step * pixelsPerMetre <= 140).at(-1) ?? SCALE_STEPS_M[0]
}

export function TrackCanvas({
  track,
  result,
  corners,
  lineFits,
  selectedSample,
  tool,
  fitRequest,
  playbackEnabled,
  playbackFrame,
  onPlaybackToggle,
  onToolChange,
  onPointsChange,
  onSelectedSample,
  onCalibrate,
  historyTools,
}: TrackCanvasProps) {
  const { t, n } = useI18n()
  const phone = usePhone()
  const svgRef = useRef<SVGSVGElement>(null)
  const surface = useElementSize(svgRef, UNMEASURED)
  const background = track.background
  const imageScale = background?.scaleMPerPx ?? 1
  // World frame of the background image: origin at (0, 0), metres per pixel.
  const imageWidthM = background ? background.imageWidthPx * imageScale : null
  const imageHeightM = background ? background.imageHeightPx * imageScale : null
  /** The view that frames everything there is: the lap, plus the photo if there is one. */
  const fitted = useMemo(
    () =>
      fitPoints(
        imageWidthM !== null && imageHeightM !== null
          ? [...track.centerline, { x: 0, y: 0 }, { x: imageWidthM, y: imageHeightM }]
          : track.centerline,
      ),
    [imageHeightM, imageWidthM, track.centerline],
  )

  const [viewBox, setViewBox] = useState(fitted)
  const [calibrationStart, setCalibrationStart] = useState<Point | null>(null)
  const [calibrationEnd, setCalibrationEnd] = useState<Point | null>(null)
  const [calibrationMeters, setCalibrationMeters] = useState('100')
  const [calibrationError, setCalibrationError] = useState<ResultNote | null>(null)
  // Scaled to the lap, not fixed at 180. A real circuit drew its corridor with
  // chords up to 9.6 m -- on an 8 m wide track that reads as a polygon, not a
  // curve. Raising the count is close to free: Adria rebuilds in 0.29 ms at
  // the 840 stations it now asks for, against 0.16 ms at 180.
  //
  // Display only. Every solver path passes settings.sampleCount, so nothing
  // here can move a lap time.
  const canonical = useMemo(() => {
    const stations = Math.min(
      MAX_DISPLAY_STATIONS,
      Math.max(MIN_DISPLAY_STATIONS, Math.round(pathLength(track.centerline) / DISPLAY_CHORD_M)),
    )
    return buildCanonicalTrackGeometry(track, stations)
  }, [track])
  const display = canonical.center
  const boundaries = { left: canonical.left, right: canonical.right }
  const racingLine = useMemo(() => (result ? racingLineRuns(result.samples) : []), [result])
  const braking = useMemo(() => (result ? brakingAreas(result.samples) : []), [result])

  /** CSS pixels per metre at the current zoom. */
  const scale = Math.min(surface.width / viewBox.width, surface.height / viewBox.height)
  const shown = shownArea(viewBox, surface)
  /** A length on screen, in the metres the drawing is made of. */
  const px = (pixels: number) => pixels / scale
  const lineWidth = Math.max(LINE_WIDTH_M, px(MIN_LINE_PX))
  const labelRadius = px(LABEL_RADIUS_PX)
  const labels = useMemo(() => {
    if (!result?.samples.length || !lineFits) return []
    const area = shownArea(fitted, surface)
    const halfWidthM = track.widthM / 2
    const metres = (pixels: number) => (pixels / LABEL_RADIUS_PX) * labelRadius
    const { leftBoundary: left, rightBoundary: right } = result.samples[0]
    const side = startLabelSide(
      { left, right },
      display,
      area,
      halfWidthM,
      metres(START_WORD_PX),
      metres(START_WORD_ROOM_PX),
    )
    const [end, other] = side === 'right' ? [right, left] : [left, right]
    const marks = side ? [START_ARROW_PX, 30, START_WORD_PX, 58] : [START_ARROW_PX]
    return placeCornerLabels(
      corners,
      result.samples,
      halfWidthM,
      labelRadius,
      area,
      pastTheLine(end, other, marks.map(metres)),
    )
  }, [corners, display, fitted, labelRadius, lineFits, result, surface, track.widthM])
  const activeCorner = result ? cornerAt(corners, selectedSample, result.samples.length) : null
  /** The sample somebody picked, off the replay, where the kart has it. */
  const picked =
    !playbackEnabled && lineFits && selectedSample !== null ? result?.samples[selectedSample] : undefined
  const scaleBarM = scaleBarLength(scale)

  const fitAll = () => setViewBox(fitted)

  /**
   * Re-frame when App says the geometry was replaced -- adjusted while
   * rendering rather than in an effect.
   *
   * The centreline is deliberately absent from the signal. A drag calls
   * `onPointsChange` on every pointermove, so the array gets a fresh identity
   * on the first pixel of movement; re-framing on that would throw away the
   * user's zoom and pan mid-gesture. `fitRequest` is the explicit "the
   * geometry was replaced" bump, batched with the track change in the same
   * commit, and the image dimensions are here so a late-arriving photo also
   * re-fits.
   *
   * This used to be an effect whose dependency array omitted the centreline,
   * with the points smuggled in through a ref written during render -- which
   * the dependency rule cannot see through and React 19 forbids outright. The
   * omission is the same; it is stated here instead of hidden.
   *
   * Nothing fits on mount: `viewBox` is initialised with this very expression.
   */
  const [fitSignal, setFitSignal] = useState({ fitRequest, imageWidthM, imageHeightM })
  if (
    fitSignal.fitRequest !== fitRequest ||
    fitSignal.imageWidthM !== imageWidthM ||
    fitSignal.imageHeightM !== imageHeightM
  ) {
    setFitSignal({ fitRequest, imageWidthM, imageHeightM })
    fitAll()
  }

  const widestM = Math.max(WIDEST_M, fitted.width)
  // React registers `wheel` passively on the root, so a JSX `onWheel` handler
  // cannot call preventDefault: the page would scroll while the canvas zoomed.
  // Binding it directly with `{ passive: false }` is the only way to stop that.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = svg.getBoundingClientRect()
      const screen = { x: event.clientX, y: event.clientY }
      const factor = event.deltaY > 0 ? 1.12 : 0.89
      setViewBox((current) =>
        viewWith(rect, current, Math.min(widestM, Math.max(CLOSEST_M, current.width * factor)), {
          world: worldAt(rect, current, screen),
          screen,
        }),
      )
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [widestM])

  /** What a click does where there is nothing to drag, under the tools that mark a place. */
  const markPlace = (point: Point) => {
    if (tool === 'calibrate' && background) {
      if (!calibrationStart || calibrationEnd) {
        setCalibrationStart(point)
        setCalibrationEnd(null)
      } else {
        setCalibrationEnd(point)
      }
      setCalibrationError(null)
    } else if (tool === 'add' && track.centerline.length < INPUT_LIMITS.controlPointsMax) {
      onPointsChange(insertPointNearestSegment(track.centerline, toCentimetre(point)))
    }
  }

  /** The number under a tap, or else the place on the line, or else nothing. */
  const sampleUnder = (at: Point): number | null => {
    if (!result || !lineFits) return null
    const near = <Item,>(items: Item[], placeOf: (item: Item) => Point, reachPx: number) => {
      let nearest: { item: Item; distanceM: number } | null = null
      for (const item of items) {
        const distanceM = distance(placeOf(item), at)
        if (distanceM <= px(reachPx) && (!nearest || distanceM < nearest.distanceM))
          nearest = { item, distanceM }
      }
      return nearest?.item ?? null
    }
    const label = near(labels, ({ position }) => position, NUMBER_REACH_PX)
    if (label) return label.corner.startIndex
    return near(result.samples, ({ position }) => position, LINE_REACH_PX)?.index ?? null
  }

  const onTap = (screen: ScreenPoint, byTouch: boolean) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const point = worldAt(rect, viewBox, screen)
    if (tool === 'view') onSelectedSample(sampleUnder(point))
    else if (byTouch) markPlace(point)
  }

  const { handlers, panning, closer } = useMapGestures({
    svgRef,
    view: viewBox,
    fitted,
    onView: setViewBox,
    viewing: tool === 'view',
    pans: tool === 'view' || tool === 'edit',
    handles: tool === 'edit' ? track.centerline : null,
    onDrag: (index, to, first) => {
      const next = [...track.centerline]
      next[index] = toCentimetre(to)
      // The checkpoint belongs to the first real movement, not to pointerdown:
      // `set` snapshots whatever the present value is at that moment, which is
      // still the unmoved centerline, so undo lands where the drag started. It
      // also keeps a plain click from leaving an undo entry that undoes nothing.
      onPointsChange(next, first)
    },
    onPress: markPlace,
    onTap,
  })

  const confirmCalibration = () => {
    if (!calibrationStart || !calibrationEnd) return
    try {
      // The marks are in world units; `scaleFromCalibration` is defined in
      // image pixels. See `imagePixelsFromWorld` for why they differ.
      const pixelDistance = imagePixelsFromWorld(
        Math.hypot(calibrationEnd.x - calibrationStart.x, calibrationEnd.y - calibrationStart.y),
        background?.scaleMPerPx,
      )
      const realMeters = Number(calibrationMeters.replace(',', '.'))
      // Validates here so the App only ever receives a sane scale.
      scaleFromCalibration(pixelDistance, realMeters)
      onCalibrate(pixelDistance, realMeters)
      setCalibrationStart(null)
      setCalibrationEnd(null)
      setCalibrationError(null)
    } catch (error) {
      // Stored as the note, not as rendered text. Rendering here would freeze
      // the wording in the locale that was active when the calibration was
      // rejected -- which is what the comment this replaces claimed it avoided.
      setCalibrationError(noteForError(error, { key: 'canvas.calibrationInvalid' }))
    }
  }

  const cancelCalibration = () => {
    setCalibrationStart(null)
    setCalibrationEnd(null)
    setCalibrationError(null)
  }

  const surfaceCursor = panning ? 'grabbing' : tool === 'add' || tool === 'calibrate' ? 'crosshair' : 'grab'
  const roadPath = `${pathOf(boundaries.left)} ${pathOf([...boundaries.right].reverse())}`
  // Where the distances in the table count from. Off the solved lap when it is
  // this road's, since the solver may start a metre or two from the first point.
  const firstStation = lineFits ? result?.samples[0] : undefined
  const startLeft = firstStation?.leftBoundary ?? boundaries.left[0]
  const startRight = firstStation?.rightBoundary ?? boundaries.right[0]

  const editing = tool !== 'view'
  const hint =
    tool === 'edit'
      ? t('canvas.hintEdit')
      : tool === 'add'
        ? t('canvas.hintAdd')
        : background?.scaleMPerPx
          ? t('canvas.hintCalibrateScale', { scale: n(background.scaleMPerPx, 3) })
          : t('canvas.hintCalibrateStart')

  return (
    // `tabIndex={-1}` keeps this out of the Tab order but lets the skip link
    // that targets it take focus. Without it, following the link moved where
    // the next Tab starts and left focus itself on <body>.
    <section
      className={`track-stage${editing ? ' editing' : ''}`}
      id="workspace"
      tabIndex={-1}
      aria-label={t('canvas.sectionLabel')}
    >
      <div className="track-top">
        <div className="track-heading">
          <h2>{track.name}</h2>
          <p>
            {result && lineFits && <span>{n(result.trackLengthM)} m</span>}
            <span>{t(track.direction === 'clockwise' ? 'panel.clockwise' : 'panel.counterclockwise')}</span>
          </p>
        </div>
        <div className="canvas-toolbar" role="toolbar" aria-label={t('canvas.toolbarLabel')}>
          {editing ? (
            <>
              <button
                className={tool === 'edit' ? 'active' : ''}
                aria-pressed={tool === 'edit'}
                onClick={() => onToolChange('edit')}
                title={t('canvas.toolEditTitle')}
              >
                <Spline size={16} /> {t('canvas.toolEdit')}
              </button>
              <button
                className={tool === 'add' ? 'active' : ''}
                aria-pressed={tool === 'add'}
                onClick={() => onToolChange('add')}
                disabled={track.centerline.length >= INPUT_LIMITS.controlPointsMax}
                title={t('canvas.toolAddTitle')}
              >
                <Plus size={16} /> {t('canvas.toolAdd')}
              </button>
              {background && (
                <button
                  className={tool === 'calibrate' ? 'active' : ''}
                  aria-pressed={tool === 'calibrate'}
                  onClick={() => {
                    cancelCalibration()
                    onToolChange('calibrate')
                  }}
                  title={t('canvas.toolCalibrateTitle')}
                >
                  <Ruler size={16} /> {t('canvas.toolCalibrate')}
                </button>
              )}
              {tool === 'edit' && (
                <button
                  className="delete-last"
                  disabled={track.centerline.length <= 4}
                  onClick={() => onPointsChange(track.centerline.slice(0, -1))}
                  title={t('canvas.removeLastTitle')}
                >
                  <Trash2 size={16} /> {t('canvas.removeLast')}
                </button>
              )}
            </>
          ) : (
            <button onClick={() => onToolChange('edit')} title={t('canvas.editTrackTitle')}>
              <PenLine size={16} /> {t('canvas.editTrack')}
            </button>
          )}
          <button className={closer ? 'fit closer' : 'fit'} onClick={fitAll} title={t('canvas.fitTitle')}>
            <Maximize size={16} /> <span className="fit-label">{t('canvas.fit')}</span>
          </button>
          {editing && (
            <button className="done" onClick={() => onToolChange('view')} title={t('canvas.doneTitle')}>
              <Check size={16} /> {t('canvas.done')}
            </button>
          )}
        </div>
      </div>
      <svg
        ref={svgRef}
        className="track-svg"
        viewBox={`${viewBox.x} ${-(viewBox.y + viewBox.height)} ${viewBox.width} ${viewBox.height}`}
        role="img"
        aria-label={t('canvas.trackAria', { name: track.name, count: track.centerline.length })}
        {...handlers}
        // A finger scrolls the page over a map that is only being looked at,
        // until the map is zoomed: then it moves the map.
        style={{ cursor: surfaceCursor, touchAction: editing || closer ? 'none' : 'pan-y' }}
      >
        <g transform="scale(1, -1)">
          {/* The ground, for the pointer to grab: all of the stage and nothing
              past it. Reaching over the bars below, clipped but still there, it
              kept axe from measuring the contrast of their text. */}
          <rect
            className="canvas-bg"
            x={shown.x}
            y={shown.y - px(BLEED_PX)}
            width={shown.width}
            height={shown.height + 2 * px(BLEED_PX)}
          />
          {background && imageWidthM !== null && imageHeightM !== null && (
            // The group flips y for the whole scene, so the image needs its own
            // counter-flip or the photo would render mirrored upside-down.
            <image
              href={background.imageDataUrl}
              x={0}
              y={0}
              width={imageWidthM}
              height={imageHeightM}
              transform={`translate(0 ${imageHeightM}) scale(1 -1)`}
              opacity={0.85}
              preserveAspectRatio="none"
              pointerEvents="none"
            />
          )}
          <path className="road" d={roadPath} fillRule="evenodd" />
          {lineFits && (
            <g className="braking-areas">
              {braking.map((area, index) => (
                <path key={index} d={pathOf(area)} />
              ))}
            </g>
          )}
          <path className="road-edge" d={pathOf(boundaries.left)} />
          <path className="road-edge" d={pathOf(boundaries.right)} />
          {!result && (
            <path className="centreline" d={pathOf(display)} strokeDasharray={`${px(6)} ${px(5)}`} />
          )}
          {startLeft && startRight && (
            // No label: this sits inside the `role="img"` surface above, whose
            // subtree is presentational, so nothing here is announced. The
            // `aria-label` that used to be on this group read as accessibility
            // work while being both prohibited on a bare <g> and unreachable.
            // What the picture conveys is said once, in the surface's own label.
            <StartLine
              left={startLeft}
              right={startRight}
              px={px}
              label={t('canvas.start')}
              side={startLabelSide(
                { left: startLeft, right: startRight },
                display,
                shown,
                track.widthM / 2,
                px(START_WORD_PX),
                px(START_WORD_ROOM_PX),
              )}
            />
          )}
          {!!racingLine.length && (
            <g className={`racing-line${lineFits ? '' : ' outdated'}`}>
              <path
                className="line-casing"
                d={pathOf(result!.samples.map((sample) => sample.position))}
                strokeWidth={lineWidth + px(3)}
              />
              {racingLine.map((run, index) => (
                <polyline
                  key={`${run.mode}-${index}`}
                  points={run.points.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ')}
                  fill="none"
                  stroke={MODE_COLORS[run.mode]}
                  strokeDasharray={MODE_DASHES[run.mode]
                    ?.map((widths) => (widths * lineWidth).toFixed(2))
                    .join(' ')}
                  strokeWidth={lineWidth}
                  strokeLinecap="butt"
                  strokeLinejoin="round"
                />
              ))}
            </g>
          )}
          {labels.map(({ corner, position, gate }) => (
            <g
              key={corner.number}
              className={`corner-marker${corner.number === activeCorner?.number ? ' active' : ''}`}
              onClick={() => onSelectedSample(corner.startIndex)}
            >
              <line className="corner-leader" {...leaderLine(gate, position)} strokeWidth={px(1.5)} />
              {corner.brake && (
                <line
                  className="brake-gate"
                  x1={gate[0].x}
                  y1={gate[0].y}
                  x2={gate[1].x}
                  y2={gate[1].y}
                  strokeWidth={px(3)}
                />
              )}
              <circle cx={position.x} cy={position.y} r={labelRadius} strokeWidth={px(1.5)} />
              {/* Translated to the world position, as the circle is: the scene
                  group negates y for both. Translating to -y as well mirrored
                  each number across y = 0, which left them below the canvas. */}
              <text
                transform={`translate(${position.x} ${position.y}) scale(1, -1)`}
                y={px(4.6)}
                fontSize={px(13)}
                textAnchor="middle"
              >
                {corner.number}
              </text>
            </g>
          ))}
          {playbackFrame && (
            <g
              className={`playback-kart ${playbackFrame.mode}`}
              transform={`translate(${playbackFrame.position.x} ${playbackFrame.position.y}) rotate(${(playbackFrame.headingRad * 180) / Math.PI}) scale(${Math.max(1, px(KART_LENGTH_PX) / 4.9)})`}
              pointerEvents="none"
              aria-hidden="true"
            >
              <circle r="3.8" className="kart-halo" fill={MODE_COLORS[playbackFrame.mode]} />
              <path d="M 2.9 0 L -2 1.9 L -1.1 0 L -2 -1.9 Z" strokeWidth=".45" strokeLinejoin="round" />
            </g>
          )}
          {picked && (
            <g className="selected-kart" pointerEvents="none">
              <circle cx={picked.position.x} cy={picked.position.y} r={px(9)} strokeWidth={px(2.5)} />
              <circle cx={picked.position.x} cy={picked.position.y} r={px(3.5)} />
            </g>
          )}
          {tool === 'calibrate' && calibrationStart && (
            <g className="calibration-segment" pointerEvents="none" strokeWidth={px(2)}>
              {calibrationEnd && (
                <line
                  x1={calibrationStart.x}
                  y1={calibrationStart.y}
                  x2={calibrationEnd.x}
                  y2={calibrationEnd.y}
                  strokeDasharray={`${px(6)} ${px(4)}`}
                />
              )}
              <circle cx={calibrationStart.x} cy={calibrationStart.y} r={px(6)} />
              {calibrationEnd && <circle cx={calibrationEnd.x} cy={calibrationEnd.y} r={px(6)} />}
            </g>
          )}
          {tool === 'edit' &&
            track.centerline.map((point, index) => (
              <g key={index}>
                <circle
                  className="control-hit"
                  cx={point.x}
                  cy={point.y}
                  r={px(phone ? 22 : 13)}
                  data-point={index}
                />
                <circle className="control-point" cx={point.x} cy={point.y} r={px(5)} strokeWidth={px(2)} />
              </g>
            ))}
        </g>
      </svg>
      {tool === 'calibrate' && calibrationStart && calibrationEnd && (
        <div className="calibration-overlay">
          <label htmlFor="calibration-distance">
            {t('canvas.calibrationLabel')}
            <span className="calibration-input-row">
              <input
                id="calibration-distance"
                type="number"
                min={1}
                max={2000}
                step={1}
                value={calibrationMeters}
                onChange={(event) => setCalibrationMeters(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') confirmCalibration()
                  if (event.key === 'Escape') cancelCalibration()
                }}
              />
              <span className="unit">m</span>
            </span>
          </label>
          {calibrationError && (
            <p className="calibration-error">
              {'key' in calibrationError
                ? t(calibrationError.key, calibrationError.params)
                : calibrationError.text}
            </p>
          )}
          <div className="calibration-actions">
            <button onClick={confirmCalibration}>{t('canvas.calibrationApply')}</button>
            <button className="ghost" onClick={cancelCalibration}>
              {t('canvas.calibrationCancel')}
            </button>
          </div>
          <p className="calibration-note">{t('canvas.calibrationNote')}</p>
        </div>
      )}
      {phone && !editing && track.attribution && (
        <p className="map-credit">
          {track.attribution}
          {widthIsEstimate(track) && ` · ${t('panel.widthEstimateShort')}`}
        </p>
      )}
      <div className="canvas-foot">
        {editing ? (
          <>
            {phone && historyTools}
            <p className="canvas-hint">{hint}</p>
          </>
        ) : phone && picked ? (
          <MapReadout sample={picked} corner={activeCorner} />
        ) : (
          <>
            <div className="canvas-legend" role="group" aria-label={t('canvas.legendLabel')}>
              <span>
                <i className="dot brake" />
                {t('canvas.legendBrake')}
              </span>
              <span>
                <i className="dot coast" />
                {t('canvas.legendCoast')}
              </span>
              <span>
                <i className="dot throttle" />
                {t('canvas.legendThrottle')}
              </span>
            </div>
            <span className="scale-bar" style={{ width: scaleBarM * scale }}>
              {scaleBarM} m
            </span>
          </>
        )}
        <button className="watch-lap" onClick={onPlaybackToggle} disabled={!result}>
          {playbackEnabled ? (
            <Square size={14} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
          {t(playbackEnabled ? 'canvas.stop' : 'canvas.play')}
        </button>
      </div>
    </section>
  )
}

/**
 * What a tap on the map asked for, in the place of the legend: on a phone the
 * table that has it is a screen further down.
 */
function MapReadout({ sample, corner }: { sample: LapSample; corner: LapCorner | null }) {
  const { t, n } = useI18n()
  const speed = t('canvas.readoutSpeed', { speed: n(sample.speedMps * 3.6) })
  if (!corner)
    return (
      <p className="map-readout">
        <span>
          <strong>{speed}</strong>
          <small>{t('results.distanceAfterStart', { distance: n(sample.distanceM) })}</small>
        </span>
      </p>
    )
  const slowest = t('results.copyApex', { speed: n(corner.apex.speedMps * 3.6) })
  const throttle = corner.throttle && t('results.copyThrottle', { distance: n(corner.throttle.distanceM) })
  return (
    <p className="map-readout">
      <b className="corner-number">{corner.number}</b>
      <span>
        <strong className="brake">
          {corner.brake
            ? t('canvas.readoutBrake', { distance: n(corner.brake.distanceM) })
            : t('canvas.readoutLift')}
        </strong>
        <small>{throttle ? `${slowest}, ${throttle}` : slowest}</small>
      </span>
    </p>
  )
}

/** From a corner's number to the nearer end of its braking line. */
function leaderLine([left, right]: [Point, Point], label: Point) {
  const end = distance(left, label) < distance(right, label) ? left : right
  return { x1: end.x, y1: end.y, x2: label.x, y2: label.y }
}

interface StartLineProps {
  left: Point
  right: Point
  /** Pixels to metres at the current zoom. */
  px: (pixels: number) => number
  label: string
  /** The end of the line the label goes off, if there is room for it. */
  side: 'left' | 'right' | null
}

/** The line the distances count from, and which way the lap goes. */
function StartLine({ left, right, px, label, side }: StartLineProps) {
  // Left to right across the road, turned a quarter to the left, is forwards.
  const heading = (Math.atan2(left.y - right.y, left.x - right.x) * 180) / Math.PI - 90
  const across = distance(left, right)
  const line = { x1: left.x, y1: left.y, x2: right.x, y2: right.y }
  // Beside the road, not on it, where the racing line would cover them.
  const [end, other] = side === 'right' ? [right, left] : [left, right]
  const [arrow, word] = pastTheLine(end, other, [px(START_ARROW_PX), px(START_WORD_PX)])
  return (
    <g className="start-line">
      <line {...line} strokeWidth={px(7)} />
      <line
        {...line}
        className="start-checks"
        strokeWidth={px(7)}
        strokeDasharray={`${across / 8} ${across / 8}`}
      />
      <path
        className="start-arrow"
        transform={`translate(${arrow.x} ${arrow.y}) rotate(${heading}) scale(${px(6)})`}
        d="M -1 .8 L 1 0 L -1 -.8 Z"
      />
      {side && (
        <text
          transform={`translate(${word.x} ${word.y}) scale(1, -1)`}
          y={px(4.5)}
          fontSize={px(13)}
          textAnchor="middle"
        >
          {label}
        </text>
      )}
    </g>
  )
}
