import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  Check,
  CircleAlert,
  LoaderCircle,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Undo2,
  Upload,
  X,
} from 'lucide-react'
import { BrandMark } from './components/BrandMark'
import { CircuitPicker } from './components/CircuitPicker'
import { ControlPanel, type OpenForms } from './components/ControlPanel'
import { GithubIcon } from './components/GithubIcon'
import { LapCharts } from './components/LapCharts'
import { PlaybackBar } from './components/PlaybackBar'
import { ResultsPanel } from './components/ResultsPanel'
import { TrackCanvas, type EditorTool } from './components/TrackCanvas'
import { CIRCUITS } from './domain/circuits'
import { lapCorners } from './domain/corners'
import { GPS_LIMITS, parseGpsFile, type DrivenLap } from './domain/gpx'
import { frameAtElapsed, wrapElapsed, type PlaybackRate } from './domain/playback'
import {
  clonePoints,
  DEFAULT_KART,
  DEFAULT_MARGIN_M,
  DEFAULT_TRACK_KEY,
  isExampleKart,
  loadCircuits,
  PRESETS,
  sharesLayout,
  trackPresetKeyFor,
} from './domain/presets'
import { clampSelectedSample } from './domain/selection'
import { stationCountFor } from './domain/stations'
import {
  calibratedTrack,
  downscaleTrackImage,
  readImageFile,
  scaleFromCalibration,
} from './domain/trackImage'
import type { KartInput, Point, ResultNote, TrackInput } from './domain/types'
import { INPUT_LIMITS, validateSimulationInput, validationErrorNotes } from './domain/validation'
import { useCircuits } from './hooks/useCircuits'
import { useHistory } from './hooks/useHistory'
import { useLap } from './hooks/useLap'
import { usePhone } from './hooks/usePhone'
import { useI18n } from './i18n/context'
import { formatLapTime } from './i18n/formatNumber'
import { LOCALES, LOCALE_LABEL } from './i18n/locales'
import { checkApiHealth } from './services/api'
import { keepLap, keptLap } from './services/keptLap'
import {
  addressFragment,
  lapFragment,
  namesUnfetchedCircuit,
  readLapFragment,
  type SharedLap,
} from './services/lapLink'
import { downloadProject, parseProject, toProject } from './services/projectFile'
import { noteForError, notesForError } from './domain/localisedError'

/** How long a lap has to stand before it is kept for a reload. A photo makes that a megabyte. */
const KEEP_DELAY_MS = 300

function freshPreset(key: string): TrackInput {
  const preset = PRESETS[key] ?? PRESETS[DEFAULT_TRACK_KEY]
  return { ...preset, centerline: clonePoints(preset.centerline) }
}

/** The lap in an address, or why it cannot be opened, or `null` when there is none. */
function lapIn(hash: string): SharedLap | ResultNote[] | null {
  try {
    return readLapFragment(hash)
  } catch (error) {
    return [
      { key: 'share.openFailed' },
      ...notesForError(error, { key: 'share.linkDamaged' }).filter(
        (note) => !('key' in note && note.key === 'share.openFailed'),
      ),
    ]
  }
}

/** The name a track read from a file goes by: the file's, without its extension. */
function trackNameFrom(fileName: string, otherwise: string): string {
  const name = fileName.replace(/\.[^.]+$/, '').trim()
  // Cut to what a project may hold, and not through the middle of a character.
  const cut = name.slice(0, INPUT_LIMITS.projectNameMax).replace(/[\uD800-\uDBFF]$/, '')
  return cut.trim() || otherwise
}

/** What the last action has to say, until the next edit. */
interface Notice {
  level: 'success' | 'error'
  /**
   * Parts, not rendered text. A message written in one locale used to sit in
   * the run bar unchanged after the language toggle, because the string was
   * built when the action happened rather than when it is shown. `{ text }`
   * covers the pieces that come from somewhere else -- a thrown Error, or the
   * engine's own wording -- which cannot be re-rendered.
   */
  notes: ResultNote[]
  /** For what the screen shows anyway. A phone, short of room, leaves it out. */
  quiet?: boolean
}

export default function App() {
  const { t, locale, setLocale } = useI18n()
  const phone = usePhone()
  // Read once, before anything is drawn, so that whoever opens a link sees that
  // lap and not the example first.
  const [opening] = useState(() => lapIn(window.location.hash))
  // Without a link, or with one that cannot be opened, a tab that is loaded
  // again goes on where it was.
  const [kept] = useState(() => (opening && !Array.isArray(opening) ? null : keptLap()))
  const opened = opening && !Array.isArray(opening) ? opening : kept
  const trackHistory = useHistory<TrackInput>(opened?.track ?? freshPreset(DEFAULT_TRACK_KEY))
  const track = trackHistory.value
  const setTrack = trackHistory.set
  /**
   * Read off the track rather than remembered. Undo and redo move the track
   * without going through any of the loaders, so a remembered key drifted:
   * loading Technical, loading Oval, then undoing left the picker naming Oval
   * over Technical's geometry.
   */
  const circuits = useCircuits()
  const trackPresetKey = useMemo(() => trackPresetKeyFor(track, circuits), [track, circuits])
  const [kart, setKart] = useState<KartInput>(opened?.kart ?? DEFAULT_KART)
  const [safetyMarginM, setSafetyMarginM] = useState(opened?.safetyMarginM ?? DEFAULT_MARGIN_M)
  // The station count follows the track. A project file carries one too, and it
  // is written back, but a lap is never solved with a count nobody can see.
  const sampleCount = useMemo(() => stationCountFor(track), [track])
  const settings = useMemo(() => ({ safetyMarginM, sampleCount }), [safetyMarginM, sampleCount])
  // Validation names its messages rather than rendering them, so it no longer
  // depends on the locale and no longer re-runs on a language switch.
  const issues = useMemo(() => validateSimulationInput(track, kart, settings), [track, kart, settings])
  const hasErrors = issues.some((issue) => issue.level === 'error')

  const [selectedSample, setSelectedSample] = useState<number | null>(null)
  const [tool, setTool] = useState<EditorTool>('view')
  const [playbackEnabled, setPlaybackEnabled] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState<PlaybackRate>(1)
  const [elapsedS, setElapsedS] = useState(0)
  const [apiAvailable, setApiAvailable] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(() => {
    if (Array.isArray(opening)) return { level: 'error', notes: opening }
    if (!kept) return null
    const notes: ResultNote[] = [{ key: 'app.statusKeptLap', params: { name: kept.track.name } }]
    return { level: 'success', notes, quiet: true }
  })
  const [openForms, setOpenForms] = useState<OpenForms>({ track: false, kart: false })
  /**
   * What was driven on a track that came from a GPS file, held against the very
   * centreline it was driven on: an edit is no longer that track, and an undo
   * brings back both.
   */
  const [driven, setDriven] = useState<{ on: Point[]; lap: DrivenLap } | null>(
    () => kept && kept.driven && { on: kept.track.centerline, lap: kept.driven },
  )
  const drivenHere = driven?.on === track.centerline ? driven.lap : null
  /** How often the address was changed to one that opened nothing. */
  const [strayAddresses, setStrayAddresses] = useState(0)
  /** The circuit that was picked before its shape was here. The map keeps the one it has. */
  const [awaited, setAwaited] = useState<string | null>(null)
  const latestRequest = useRef<object | null>(null)
  const unmounted = useRef(false)
  /**
   * Bumped with every change that replaces the circuit rather than editing it.
   * The map re-frames on it and the lap is solved on it, both before the next
   * paint, so it has to go in the same commit as the change itself.
   */
  const [replacement, setReplacement] = useState(0)
  const replaced = useCallback(() => {
    setReplacement((value) => value + 1)
    // Whatever was still on its way has been overtaken.
    latestRequest.current = null
    setAwaited(null)
  }, [])

  const inputs = useMemo(() => ({ track, kart, settings }), [track, kart, settings])
  // A browser result does not mean the engine is gone. `runSimulation` falls
  // back on 429, and MAX_CONCURRENT_COMPUTATIONS is 2, so a second tab can
  // momentarily take both slots -- latching false here stranded this tab on
  // the browser solver until the window lost and regained focus. `/health`
  // sits outside the compute semaphore, so it answers while both are busy.
  const recheckEngine = useCallback(() => {
    void checkApiHealth().then((available) => {
      if (!unmounted.current) setApiAvailable(available)
    })
  }, [])
  const lap = useLap(inputs, {
    valid: !hasErrors,
    engineReady: apiAvailable,
    replacement,
    onEngineSilent: recheckEngine,
  })
  const { result } = lap
  const corners = useMemo(() => (result ? lapCorners(result.samples) : []), [result])

  /**
   * A solved lap is a new clock and a new sample range, so all three change
   * together: adjusted while rendering, before anything is painted.
   *
   * The clock reset used to be an effect keyed on the result, and an effect is
   * a render late: the commit that installed the lap painted once with the
   * previous elapsed time -- folded modulo the new lap length by `wrapElapsed`.
   * With playback open that put the kart, the chart cursor and the readout at an
   * arbitrary point of the new lap before they snapped back to the start line.
   */
  const [seenResult, setSeenResult] = useState(result)
  if (seenResult !== result) {
    setSeenResult(result)
    setElapsedS(0)
    setSelectedSample((current) => clampSelectedSample(current, result))
  }

  const fileInput = useRef<HTMLInputElement>(null)
  const playbackFrame = useMemo(
    () => (playbackEnabled ? frameAtElapsed(result, elapsedS) : null),
    [playbackEnabled, result, elapsedS],
  )
  // While the lap is playing back, the charts and the results panel follow the
  // kart instead of the pointer, so every panel reads the same instant.
  const safeSelectedSample = playbackFrame ? playbackFrame.index : clampSelectedSample(selectedSample, result)
  const cursor =
    playbackFrame ?? (result && safeSelectedSample !== null ? result.samples[safeSelectedSample] : null)
  const selectSample = (index: number | null) => setSelectedSample(clampSelectedSample(index, result))

  // One clock drives the whole replay. `rate` scales wall-clock advance only:
  // the simulated lap time and every channel stay exactly as solved, so 3x
  // simply finishes the same lap in a third of the real time.
  useEffect(() => {
    if (!playbackEnabled || !playing || !result || !(result.lapTimeS > 0)) return
    let frame = 0
    let previous = performance.now()
    const tick = (now: number) => {
      const deltaS = Math.min(0.25, (now - previous) / 1000)
      previous = now
      setElapsedS((current) => wrapElapsed(current + deltaS * rate, result.lapTimeS))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playbackEnabled, playing, rate, result])

  useEffect(() => {
    unmounted.current = false
    return () => {
      unmounted.current = true
    }
  }, [])

  // The other circuits, as soon as the first one is on screen. Whoever picks one
  // sooner asks for them again, and hears about it if they cannot be had.
  useEffect(() => {
    const timer = window.setTimeout(() => void loadCircuits().catch(() => undefined))
    return () => window.clearTimeout(timer)
  }, [])

  /** Do something that needs the shape of a circuit, now or as soon as it is here. */
  const whenFetched = useCallback((waits: boolean, action: () => void, failed: () => void) => {
    if (!waits) {
      action()
      return
    }
    const request = {}
    latestRequest.current = request
    const settle = (then: () => void) => () => {
      if (latestRequest.current !== request || unmounted.current) return
      latestRequest.current = null
      setAwaited(null)
      then()
    }
    loadCircuits().then(settle(action), settle(failed))
  }, [])

  useEffect(() => {
    let cancelled = false
    const probe = () => {
      checkApiHealth().then((available) => {
        if (!cancelled) setApiAvailable(available)
      })
    }
    probe()
    // The engine is a separate local process, so it can appear or disappear
    // after load. Re-probing on focus lets a user start it in a terminal and
    // come back without reloading the page.
    window.addEventListener('focus', probe)
    return () => {
      cancelled = true
      window.removeEventListener('focus', probe)
    }
  }, [])

  /**
   * Stepping through history is one press for one change, so it says nothing
   * and leaves the lap to follow, like any other edit. Stepping back to another
   * circuit is a replacement: the old line has to go, and the map has to move,
   * because the view was fitted to a track that may lie somewhere else.
   */
  const stepHistory = useCallback(
    (target: TrackInput | undefined, step: () => void) => {
      // The toolbar buttons are disabled at the ends of the history; the
      // keyboard is not.
      if (!target) return
      if (!sharesLayout(track, target)) replaced()
      setNotice(null)
      step()
    },
    [replaced, track],
  )
  const undoEdit = useCallback(
    () => stepHistory(trackHistory.previous, trackHistory.undo),
    [stepHistory, trackHistory.previous, trackHistory.undo],
  )
  const redoEdit = useCallback(
    () => stepHistory(trackHistory.next, trackHistory.redo),
    [stepHistory, trackHistory.next, trackHistory.redo],
  )

  const hasPhoto = track.background !== undefined
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.matches('input, select, textarea') || target.isContentEditable)
      ) {
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redoEdit()
        else undoEdit()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        redoEdit()
        return
      }
      // The single-letter tool shortcuts are unmodified keys only. Without this
      // Ctrl+A to select the page armed the add tool, and the next canvas click
      // inserted a control point into the track.
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key.toLowerCase() === 'v') setTool('edit')
      else if (event.key.toLowerCase() === 'a') setTool('add')
      else if (event.key.toLowerCase() === 'h' || event.key === 'Escape') setTool('view')
      else if (event.key.toLowerCase() === 'c' && hasPhoto) setTool('calibrate')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hasPhoto, redoEdit, undoEdit])

  /**
   * What was on screen stays in the history, as when a circuit is picked: a link
   * followed over an hour of tracing must not be the end of it.
   */
  const openLap = useCallback(
    (lap: SharedLap) => {
      setTrack(lap.track)
      setKart(lap.kart)
      setSafetyMarginM(lap.safetyMarginM)
      replaced()
      setSelectedSample(null)
    },
    [replaced, setTrack],
  )

  // Another link put in the address of an open page changes the fragment and
  // loads nothing. One that cannot be opened leaves what is on screen alone.
  useEffect(() => {
    const onHashChange = () => {
      // Kept as it came: the address goes back to what is on screen meanwhile.
      const { hash } = window.location
      // Without the shape, reading it is what says why it cannot be opened.
      whenFetched(
        namesUnfetchedCircuit(hash),
        () => open(hash),
        () => open(hash),
      )
    }
    const open = (hash: string) => {
      const found = lapIn(hash)
      if (!found || Array.isArray(found)) {
        if (found) setNotice({ level: 'error', notes: found })
        // The lap on screen stays, so the address has to go back to it.
        setStrayAddresses((count) => count + 1)
        return
      }
      openLap(found)
      setTool('view')
      setNotice({
        level: 'success',
        notes: [{ key: 'share.opened', params: { name: found.track.name } }],
        quiet: true,
      })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [openLap, whenFetched])

  const fragment = useMemo(
    () => (hasErrors ? null : lapFragment({ track, kart, safetyMarginM }, circuits)),
    [circuits, hasErrors, kart, safetyMarginM, track],
  )
  /**
   * The address says what is on screen or says nothing, so that a copy of it,
   * a reload and a bookmark never bring up another lap. A lap picked from the
   * app's own lists is written there; anything else goes in only on request,
   * through "Copy link", because the browser keeps what the address held.
   */
  useEffect(() => {
    const { hash, pathname, search } = window.location
    if (hash.length > 1 && hash.slice(1) === fragment) return
    const wanted = hasErrors ? '' : addressFragment({ track, kart, safetyMarginM }, circuits)
    let ours = true
    try {
      ours = readLapFragment(hash) !== null
    } catch {
      // Ours, and broken: it describes nothing, so it goes too.
    }
    if (hash === (wanted && `#${wanted}`) || (!wanted && !ours)) return
    try {
      window.history.replaceState(window.history.state, '', `${pathname}${search}${wanted && `#${wanted}`}`)
    } catch {
      // Some embedded pages may not touch their address. The lap is unaffected.
    }
  }, [circuits, fragment, hasErrors, kart, safetyMarginM, strayAddresses, track])

  // What the address does not say, this tab remembers. While a figure is out of
  // range there is no lap to go back to, so the last one that could be solved stays.
  const isExample =
    trackPresetKey === DEFAULT_TRACK_KEY && isExampleKart(kart) && safetyMarginM === DEFAULT_MARGIN_M
  useEffect(() => {
    if (hasErrors) return
    const timer = window.setTimeout(() => {
      const inAddress = window.location.hash.slice(1) === fragment
      keepLap(isExample || inAddress ? null : { track, kart, safetyMarginM, driven: drivenHere })
    }, KEEP_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [drivenHere, fragment, hasErrors, isExample, kart, safetyMarginM, strayAddresses, track])

  const updateTrack = (patch: Partial<TrackInput>) => {
    trackHistory.set((current) => ({ ...current, ...patch }))
    setNotice(null)
  }
  const updateKart = (patch: Partial<KartInput>) => {
    setKart((current) => ({ ...current, ...patch }))
    setNotice(null)
  }
  const updateMargin = (next: number) => {
    setSafetyMarginM(next)
    setNotice(null)
  }

  const succeed = (...notes: ResultNote[]) => setNotice({ level: 'success', notes })
  const fail = (...notes: ResultNote[]) => setNotice({ level: 'error', notes })

  const latestTrack = useRef(track)
  useEffect(() => {
    latestTrack.current = track
  }, [track])

  const loadPreset = (key: string) => {
    const next = freshPreset(key)
    const photo = latestTrack.current.background
    // The photo stays, whichever circuit is loaded. What a photograph shows is
    // known only to the person looking at it: this app never reads the picture,
    // so a rule for when to drop it can only guess, and the run bar stated the
    // guess as fact. It went by the track name, which is free text: a renamed
    // Oval lost its own photo with a message blaming a different circuit, and a
    // Hairpin saved under Oval's name kept its photo over Oval. Nothing else the
    // app holds does better. The circuit that was open when the photo arrived
    // is wrong for a photo of Adria attached over Technical, and an exact
    // centreline match stops matching after one nudged point.
    //
    // A GPS trace, the other way to replace the geometry under a photo, keeps
    // it too. The run bar says the photo is still there, so one left over the
    // wrong circuit is not left there in silence, and "remove" sits beside it
    // in the panel.
    trackHistory.set(photo ? { ...next, background: photo } : next)
    replaced()
    setSelectedSample(null)
    setNotice({
      level: 'success',
      notes: [
        { key: 'app.statusPresetLoaded', params: { name: next.name } },
        ...(photo ? ([{ key: 'app.statusPresetKeptImage' }] as const) : []),
      ],
      quiet: !photo,
    })
  }

  const selectPreset = (key: string) => {
    const waits = !(key in PRESETS)
    if (waits) {
      setAwaited(key)
      setNotice(null)
    }
    whenFetched(
      waits,
      () => loadPreset(key),
      () => fail({ key: 'app.statusCircuitNotFetched', params: { name: CIRCUITS[key].name } }),
    )
  }

  /** On a phone the table and the forms are under the map, which is where what they do shows. */
  const showMap = () => {
    if (phone) document.getElementById('workspace')?.scrollIntoView({ block: 'start' })
  }
  const showTop = () => {
    if (phone) window.scrollTo({ top: 0 })
  }
  const showKartForm = () => {
    flushSync(() => setOpenForms((current) => ({ ...current, kart: true })))
    const heading = document.getElementById('kart-form-heading')
    heading?.scrollIntoView({ block: 'start' })
    heading?.focus({ preventScroll: true })
  }

  const exportFile = () => {
    if (hasErrors) {
      fail({ key: 'app.statusFixBeforeSaving' })
      return
    }
    const built = toProject(track, kart, settings)
    downloadProject(built.project)
    succeed({ key: 'app.statusProjectSaved' }, ...built.warnings)
  }

  const importFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > INPUT_LIMITS.projectBytes) {
      fail({ key: 'app.statusProjectTooLarge' })
      return
    }
    try {
      const imported = parseProject(await file.text())
      openLap({ ...imported, safetyMarginM: imported.settings.safetyMarginM })
      showTop()
      succeed({
        key:
          imported.track.background && imported.track.background.scaleMPerPx === undefined
            ? 'app.statusImportedNeedsScale'
            : 'app.statusImported',
        params: { name: file.name },
      })
    } catch (error) {
      // A project can fail validation for several reasons at once, and the
      // run bar renders a list, so show all of them rather than the first.
      fail(...notesForError(error, { key: 'app.statusInvalidFile' }))
    }
  }

  const importBackgroundImage = async (file: File) => {
    try {
      const image = await readImageFile(file)
      const background = downscaleTrackImage(image)
      trackHistory.set((current) => ({ ...current, background }))
      replaced()
      succeed({ key: 'app.statusImageAdded' })
      setTool('calibrate')
      showMap()
    } catch (error) {
      fail(noteForError(error, { key: 'app.statusImageFailed' }))
    }
  }

  const removeBackgroundImage = () => {
    trackHistory.set((current) => {
      const next = { ...current }
      delete next.background
      return next
    })
    if (tool === 'calibrate') setTool('view')
    succeed({ key: 'app.statusImageRemoved' })
  }

  const applyCalibration = (pixelDistance: number, realMeters: number) => {
    const newScale = scaleFromCalibration(pixelDistance, realMeters)
    trackHistory.set((current) => calibratedTrack(current, newScale))
    replaced()
    // Tracing comes next: the photo now has a scale and the points are still
    // the ones of whatever circuit was open.
    setTool('edit')
    succeed({ key: 'app.statusScaleApplied', params: { scale: newScale.toFixed(3) } })
  }

  const importGpsFile = async (file: File) => {
    // Before the read, as the project and image uploads do. `file.text()`
    // decodes the whole file first, so a limit applied afterwards is one the
    // browser has already paid for.
    if (file.size > GPS_LIMITS.uploadBytes) {
      fail({ key: 'imports.gpsTooLarge', params: { limit: GPS_LIMITS.uploadBytes / 1024 / 1024 } })
      return
    }
    try {
      const imported = parseGpsFile(file.name, await file.text())
      trackHistory.set((current) => {
        // The user's own trace replaces the geometry, so any credit carried by
        // what it replaced no longer describes it. Keeping it would credit
        // OpenStreetMap for a lap somebody drove themselves.
        const { attribution: _replaced, ...rest } = current
        void _replaced
        return {
          ...rest,
          name: trackNameFrom(file.name, current.name),
          centerline: imported.centerline,
          direction: imported.direction,
        }
      })
      setDriven(imported.driven && { on: imported.centerline, lap: imported.driven })
      replaced()
      setSelectedSample(null)
      showTop()
      succeed(
        imported.laps > 1
          ? { key: 'app.statusSessionImported', params: { laps: imported.laps } }
          : {
              key: 'app.statusGpsImported',
              params: { raw: imported.pointCountRaw, kept: imported.centerline.length },
            },
      )
    } catch (error) {
      fail(noteForError(error, { key: 'app.statusGpsFailed' }))
    }
  }

  const reset = () => {
    trackHistory.reset(freshPreset(DEFAULT_TRACK_KEY))
    setKart(DEFAULT_KART)
    setSafetyMarginM(DEFAULT_MARGIN_M)
    replaced()
    setSelectedSample(null)
    setTool('view')
    succeed({ key: 'app.statusExampleRestored' })
  }

  /**
   * The run bar: what the last action said, or else where the lap stands. A lap
   * that could not be solved is never left out, whatever else there is to say.
   */
  const solving = lap.waiting && apiAvailable
  const status: 'running' | 'success' | 'error' = awaited
    ? 'running'
    : lap.refusal.length || notice?.level === 'error' || (hasErrors && !notice)
      ? 'error'
      : solving
        ? 'running'
        : 'success'
  const lapStatus = (): ResultNote[] => {
    // On a phone the panel that lists them may be closed, or a screen away.
    if (awaited) return [{ key: 'app.statusFetchingCircuit', params: { name: CIRCUITS[awaited].name } }]
    if (hasErrors) return phone ? validationErrorNotes(issues) : [{ key: 'app.statusFixInputs' }]
    if (lap.refusal.length) return lap.refusal
    if (solving || !result) return [{ key: 'app.statusSolving' }]
    return [
      {
        key: result.source === 'api' ? 'app.statusSolvedApi' : 'app.statusSolvedLocal',
        params: { time: formatLapTime(result.lapTimeS) },
      },
    ]
  }
  const message = notice ? [...notice.notes, ...lap.refusal] : lapStatus()
  /** Nothing that a phone has to make room for: the lap itself is right there. */
  const quiet = status === 'success' && (!notice || notice.quiet === true)

  const projectFile = (
    <>
      <button onClick={() => fileInput.current?.click()}>
        <Upload size={16} />
        <span>{t('app.import')}</span>
      </button>
      <button onClick={exportFile}>
        <Save size={16} />
        <span>{t('app.save')}</span>
      </button>
    </>
  )
  const historyTools = (
    <>
      <button
        onClick={undoEdit}
        disabled={!trackHistory.canUndo}
        title={t('app.undo')}
        aria-label={t('app.undo')}
      >
        <Undo2 size={16} />
      </button>
      <button
        onClick={redoEdit}
        disabled={!trackHistory.canRedo}
        title={t('app.redo')}
        aria-label={t('app.redo')}
      >
        <Redo2 size={16} />
      </button>
    </>
  )

  const forms = (
    <ControlPanel
      key="forms"
      track={track}
      kart={kart}
      safetyMarginM={safetyMarginM}
      issues={issues}
      onTrack={updateTrack}
      onKart={updateKart}
      onSafetyMargin={updateMargin}
      onPointChange={(index, point) =>
        updateTrack({
          centerline: track.centerline.map((candidate, candidateIndex) =>
            candidateIndex === index ? point : candidate,
          ),
        })
      }
      onPointRemove={(index) =>
        updateTrack({
          centerline: track.centerline.filter((_, candidateIndex) => candidateIndex !== index),
        })
      }
      onImageFile={importBackgroundImage}
      onRemoveImage={removeBackgroundImage}
      onGpsFile={(file) => void importGpsFile(file)}
      onCalibrate={applyCalibration}
      open={openForms}
      onOpen={setOpenForms}
      projectTools={
        phone && (
          <div className="project-file">
            <span className="field-label">{t('panel.projectFile')}</span>
            <div className="import-tools-row">{projectFile}</div>
            <button className="link-button" onClick={reset}>
              {t('app.restoreExample')}
            </button>
          </div>
        )
      }
    />
  )
  const lapView = (
    <div key="lap" className="visual-workspace">
      <TrackCanvas
        track={track}
        result={result}
        corners={corners}
        lineFits={lap.onThisRoad}
        selectedSample={safeSelectedSample}
        tool={tool}
        fitRequest={replacement}
        playbackEnabled={playbackEnabled}
        playbackFrame={playbackFrame}
        onPlaybackToggle={() => {
          // State updaters must stay pure: StrictMode runs them twice, so
          // driving the other three pieces of playback state from inside
          // one would fire their side effects twice as well.
          const next = !playbackEnabled
          setPlaybackEnabled(next)
          setPlaying(next)
          if (!next) setElapsedS(0)
        }}
        onToolChange={setTool}
        onPointsChange={(centerline, checkpoint = true) => {
          trackHistory.set((current) => ({ ...current, centerline }), checkpoint)
          setNotice(null)
        }}
        onSelectedSample={selectSample}
        onCalibrate={applyCalibration}
        historyTools={historyTools}
      />
      {playbackFrame && result && (
        <PlaybackBar
          frame={playbackFrame}
          lapTimeS={result.lapTimeS}
          playing={playing}
          rate={rate}
          onPlayingChange={setPlaying}
          onRateChange={setRate}
          onSeek={(next) => setElapsedS(wrapElapsed(next, result.lapTimeS))}
        />
      )}
      {result && (
        <LapCharts
          result={result}
          corners={corners}
          selectedSample={safeSelectedSample}
          cursor={cursor}
          onSelectedSample={(index) => (playbackEnabled ? undefined : selectSample(index))}
        />
      )}
    </div>
  )
  const results = (
    <ResultsPanel
      key="results"
      track={track}
      kart={lap.kart}
      result={result}
      corners={corners}
      current={lap.current}
      selectedSample={safeSelectedSample}
      onSelect={(index) => {
        selectSample(index)
        showMap()
      }}
      driven={drivenHere}
      link={fragment === null ? null : `${window.location.origin}${window.location.pathname}#${fragment}`}
      onChangeKart={phone ? showKartForm : undefined}
    />
  )

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#workspace"
        onClick={(event) => {
          // Followed as a link, it would put its own fragment where the lap is.
          const map = document.getElementById('workspace')
          if (!map) return
          event.preventDefault()
          map.scrollIntoView({ block: 'start' })
          map.focus({ preventScroll: true })
        }}
      >
        {t('app.skipToTrack')}
      </a>
      <header className="app-header">
        <a className="brand" href="./">
          <span className="brand-mark">
            <BrandMark size={30} />
          </span>
          <span>
            <strong>{t('app.brandName')}</strong>
            <small>{t('app.brandTagline')}</small>
            {/* Text, not an aria-label: a label replaces what the link shows,
                so it has to repeat all of it and falls behind when it changes. */}
            <span className="visually-hidden">{t('app.brandHome')}</span>
          </span>
        </a>
        <p className="header-status">{t(apiAvailable ? 'app.engineConnected' : 'app.engineLocal')}</p>
        <nav className="header-actions" aria-label={t('app.projectActions')}>
          <div className="language-switch" role="group" aria-label={t('app.language')}>
            {LOCALES.map((option) => (
              <button
                key={option}
                className={option === locale ? 'active' : ''}
                onClick={() => setLocale(option)}
                aria-pressed={option === locale}
                lang={option}
              >
                {LOCALE_LABEL[option]}
              </button>
            ))}
          </div>
          {!phone && projectFile}
          <input
            ref={fileInput}
            type="file"
            accept=".json,.okl.json,application/json"
            className="visually-hidden"
            // The button before it opens it, on the way that Tab goes.
            tabIndex={-1}
            // Named, as the image and GPS inputs beside it already are. Hidden
            // by class rather than by `hidden`, so it stays in the accessibility
            // tree and an unnamed file input is announced as just "file upload".
            aria-label={t('app.importProjectAria')}
            onChange={importFile}
          />
          <a
            href="https://github.com/Navesz/openkartline"
            target="_blank"
            rel="noreferrer"
            aria-label={t('app.githubAria')}
          >
            <GithubIcon size={18} />
            <span className="desktop-only">{t('app.github')}</span>
          </a>
        </nav>
      </header>

      <main>
        <div className="lead">
          <div className="lead-text">
            <h1>{t('app.introTitle')}</h1>
            <p>{t('app.introSubtitle')}</p>
          </div>
          {/* The live region is the message alone. Wrapping the whole bar would
              include the button, whose appearance a screen reader would then
              announce in place of the result. */}
          <div className={`run-bar ${status}${quiet ? ' quiet' : ''}`}>
            <span className="run-message" role="status" aria-live="polite">
              {status === 'running' ? (
                <LoaderCircle className="spin" size={16} />
              ) : status === 'error' ? (
                <CircleAlert size={16} />
              ) : (
                <Check size={16} />
              )}
              <span>
                {message.map((part) => ('key' in part ? t(part.key, part.params) : part.text)).join(' ')}
              </span>
            </span>
            {/* It sticks to the top of a phone, over the page, until it is put away. */}
            {phone && notice && !quiet && (
              <button className="dismiss" onClick={() => setNotice(null)} aria-label={t('app.dismiss')}>
                <X size={18} />
              </button>
            )}
            {/* Only with the engine: the browser solver is deterministic, so
                asking it again could not change anything. */}
            {apiAvailable && (
              <button className="solve-again" onClick={lap.solveAgain} disabled={solving || hasErrors}>
                <RefreshCw size={15} /> {t('app.runAgain')}
              </button>
            )}
          </div>
          {!phone && (
            <div className="project-actions">
              {historyTools}
              <button onClick={reset} title={t('app.restoreExample')} aria-label={t('app.restoreExample')}>
                <RotateCcw size={16} />
              </button>
            </div>
          )}
        </div>
        {/* The forms come first on a desktop, beside the map, and last on a
            phone, under everything else. Moved in the document and not only by
            the stylesheet, so that Tab and a screen reader go the same way as
            the eye. The keys keep it one tree: turning a phone loses nothing. */}
        <div className="workspace-grid">
          <CircuitPicker track={track} trackPresetKey={awaited ?? trackPresetKey} onPreset={selectPreset} />
          {phone ? [lapView, results, forms] : [forms, lapView, results]}
        </div>
      </main>
      <footer>
        <span>{t('app.footerDisclaimer')}</span>
        <a href="https://github.com/Navesz/openkartline" target="_blank" rel="noreferrer">
          {t('app.footerSource')}
        </a>
      </footer>
    </div>
  )
}
