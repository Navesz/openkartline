import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Maximize, PenLine, Play, Plus, Ruler, Spline, Square, Trash2 } from 'lucide-react'
import { cornerAt, type LapCorner } from '../domain/corners'
import { closedModeRuns } from '../domain/driveMode'
import { insertPointNearestSegment } from '../domain/editorGeometry'
import { distance, pathLength } from '../domain/geometry'
import { useI18n } from '../i18n/context'
import type { PlaybackFrame } from '../domain/playback'
import { buildCanonicalTrackGeometry } from '../domain/trackGeometry'
import { noteForError } from '../domain/localisedError'
import { imagePixelsFromWorld, scaleFromCalibration } from '../domain/trackImage'
import type { DriveMode, LapSample, Point, ResultNote, SimulationResult, TrackInput } from '../domain/types'
import { INPUT_LIMITS } from '../domain/validation'
import { useElementSize } from '../hooks/useElementSize'
import { placeCornerLabels, startLabelSide, type MapArea } from './cornerLabels'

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

function fitPoints(points: Point[]): MapArea {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const width = Math.max(40, maxX - minX + 28)
  const height = Math.max(40, maxY - minY + 28)
  return { x: (minX + maxX - width) / 2, y: (minY + maxY - height) / 2, width, height }
}

/** What the surface shows: the view box, and the bands its shape leaves on either side. */
function shownArea(view: MapArea, surface: { width: number; height: number }): MapArea {
  const scale = Math.min(surface.width / view.width, surface.height / view.height)
  const width = surface.width / scale
  const height = surface.height / scale
  return {
    x: view.x + (view.width - width) / 2,
    y: view.y + (view.height - height) / 2,
    width,
    height,
  }
}

/**
 * Where the view box really lands inside the surface.
 *
 * The surface is sized by the stylesheet and the view box by the track, so
 * their aspect ratios rarely agree. SVG settles that with the default
 * `preserveAspectRatio` -- `xMidYMid meet` -- one uniform scale, and the slack
 * split into equal bands on the longer side. Scaling each axis by its own
 * rect/view ratio instead, as the pointer mapping used to, stretched the pointer
 * across those bands. A point dragged near the top of the Aurora Circuit on a
 * 1280x720 desktop came to rest 14 px below the cursor, pan ran slower than the
 * hand along that axis, and a calibration span along it measured short.
 */
function surfaceFrame(rect: DOMRect, view: MapArea) {
  const scale = Math.min(rect.width / view.width, rect.height / view.height)
  return {
    /** CSS pixels per world metre, the same on both axes. */
    scale,
    left: rect.left + (rect.width - view.width * scale) / 2,
    top: rect.top + (rect.height - view.height * scale) / 2,
  }
}

/** Client coordinates to world metres, through the frame above. */
function worldAt(rect: DOMRect, view: MapArea, clientX: number, clientY: number): Point {
  const frame = surfaceFrame(rect, view)
  return {
    x: view.x + (clientX - frame.left) / frame.scale,
    // Undo the render flip: the drawing group negates y, so moving the pointer
    // down the screen decreases world y.
    y: view.y + view.height - (clientY - frame.top) / frame.scale,
  }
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
}: TrackCanvasProps) {
  const { t, n } = useI18n()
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
  /**
   * The pointer that owns each gesture, not just what it is doing. A bare index
   * meant a second finger landing on another control point overwrote it, and
   * both pointers then steered the newly grabbed one while the first was
   * abandoned mid-drag.
   */
  const [drag, setDrag] = useState<{ pointerId: number; index: number } | null>(null)
  const [panOrigin, setPanOrigin] = useState<{
    pointerId: number
    clientX: number
    clientY: number
    view: MapArea
  } | null>(null)
  /** Whether this drag has already pushed its undo checkpoint. */
  const dragCheckpointed = useRef(false)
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
  const labels = useMemo(
    () =>
      result && lineFits
        ? placeCornerLabels(
            corners,
            result.samples,
            track.widthM / 2,
            labelRadius,
            shownArea(fitted, surface),
          )
        : [],
    [corners, fitted, labelRadius, lineFits, result, surface, track.widthM],
  )
  const activeCorner = result ? cornerAt(corners, selectedSample, result.samples.length) : null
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

  const clientToWorld = (clientX: number, clientY: number): Point => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return worldAt(rect, viewBox, clientX, clientY)
  }

  // React registers `wheel` passively on the root, so a JSX `onWheel` handler
  // cannot call preventDefault: the page would scroll while the canvas zoomed.
  // Binding it directly with `{ passive: false }` is the only way to stop that.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = svg.getBoundingClientRect()
      setViewBox((current) => {
        const cursor = worldAt(rect, current, event.clientX, event.clientY)
        // Holding the cursor's ratio across the view is enough to hold it on
        // screen: the aspect ratio does not change, so neither do the bands.
        const factor = event.deltaY > 0 ? 1.12 : 0.89
        const width = Math.min(600, Math.max(25, current.width * factor))
        const height = (current.height * width) / current.width
        const ratioX = (cursor.x - current.x) / current.width
        const ratioY = (cursor.y - current.y) / current.height
        return { x: cursor.x - ratioX * width, y: cursor.y - ratioY * height, width, height }
      })
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const onCorner = (event.target as SVGElement).closest('.corner-marker') !== null
    // Capturing the pointer would send the click to the surface, so a press on
    // a corner's number is left alone. Under the edit tool the handles stop the
    // event themselves; what reaches here is empty road or ground, and dragging
    // that moves the map as it does when viewing.
    if (event.button === 1 || ((tool === 'view' || tool === 'edit') && !onCorner)) {
      event.currentTarget.setPointerCapture(event.pointerId)
      setPanOrigin({
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        view: viewBox,
      })
      return
    }
    if (tool === 'calibrate' && background) {
      const point = clientToWorld(event.clientX, event.clientY)
      if (!calibrationStart || calibrationEnd) {
        setCalibrationStart(point)
        setCalibrationEnd(null)
        setCalibrationError(null)
      } else {
        setCalibrationEnd(point)
        setCalibrationError(null)
      }
      return
    }
    if (tool === 'add' && track.centerline.length < INPUT_LIMITS.controlPointsMax && !onCorner) {
      onPointsChange(insertPointNearestSegment(track.centerline, clientToWorld(event.clientX, event.clientY)))
    }
  }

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

  const endGesture = (event: React.PointerEvent<SVGSVGElement>) => {
    if (drag && drag.pointerId === event.pointerId) setDrag(null)
    if (panOrigin && panOrigin.pointerId === event.pointerId) setPanOrigin(null)
  }

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (panOrigin && panOrigin.pointerId === event.pointerId && rect) {
      const { scale } = surfaceFrame(rect, panOrigin.view)
      setViewBox({
        ...panOrigin.view,
        x: panOrigin.view.x - (event.clientX - panOrigin.clientX) / scale,
        y: panOrigin.view.y + (event.clientY - panOrigin.clientY) / scale,
      })
    }
    if (drag && drag.pointerId === event.pointerId) {
      const next = [...track.centerline]
      next[drag.index] = clientToWorld(event.clientX, event.clientY)
      // The checkpoint belongs to the first real movement, not to pointerdown:
      // `set` snapshots whatever the present value is at that moment, which is
      // still the unmoved centerline, so undo lands where the drag started.
      onPointsChange(next, !dragCheckpointed.current)
      dragCheckpointed.current = true
    }
  }

  const surfaceCursor = panOrigin ? 'grabbing' : tool === 'add' || tool === 'calibrate' ? 'crosshair' : 'grab'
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
          <button onClick={fitAll} title={t('canvas.fitTitle')}>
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
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
        style={{ cursor: surfaceCursor }}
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
                px(26),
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
          {!playbackEnabled && lineFits && selectedSample !== null && result?.samples[selectedSample] && (
            <g className="selected-kart" pointerEvents="none">
              <circle
                cx={result.samples[selectedSample].position.x}
                cy={result.samples[selectedSample].position.y}
                r={px(9)}
                strokeWidth={px(2.5)}
              />
              <circle
                cx={result.samples[selectedSample].position.x}
                cy={result.samples[selectedSample].position.y}
                r={px(3.5)}
              />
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
                  r={px(13)}
                  onPointerDown={(event) => {
                    event.stopPropagation()
                    event.currentTarget.setPointerCapture(event.pointerId)
                    // No checkpoint here. Pushing one on pointerdown made a
                    // plain click mark the project dirty and leave an undo
                    // entry identical to the present, so the first Ctrl+Z did
                    // nothing.
                    dragCheckpointed.current = false
                    setDrag({ pointerId: event.pointerId, index })
                  }}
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
      <div className="canvas-foot">
        {editing ? (
          <p className="canvas-hint">{hint}</p>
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
        <button
          className="watch-lap"
          onClick={onPlaybackToggle}
          disabled={!result}
          aria-pressed={playbackEnabled}
        >
          {playbackEnabled ? (
            <Square size={14} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
          {t('canvas.play')}
        </button>
      </div>
    </section>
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
  const across = Math.max(1e-6, distance(left, right))
  const line = { x1: left.x, y1: left.y, x2: right.x, y2: right.y }
  // Beside the road, not on it, where the racing line would cover them.
  const [end, other] = side === 'right' ? [right, left] : [left, right]
  const outward = { x: (end.x - other.x) / across, y: (end.y - other.y) / across }
  const beside = (pixels: number) => ({
    x: end.x + outward.x * px(pixels),
    y: end.y + outward.y * px(pixels),
  })
  const arrow = beside(11)
  const word = beside(START_WORD_PX)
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
