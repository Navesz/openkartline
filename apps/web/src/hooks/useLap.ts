import { useCallback, useEffect, useState } from 'react'
import { notesForError } from '../domain/localisedError'
import { simulateInBrowser } from '../domain/simulator'
import type { KartInput, ResultNote, SimulationResult, SimulationSettings, TrackInput } from '../domain/types'
import { runSimulation } from '../services/api'

/** How long inputs have to hold still before an edit is solved, in milliseconds. */
export const SOLVE_DELAY_MS = 150

export interface LapInputs {
  track: TrackInput
  kart: KartInput
  settings: SimulationSettings
}

/** The parts of a question that are not the inputs: who is asked, and which time of asking. */
interface Asked {
  inputs: LapInputs
  engine: boolean
  round: number
}

interface Answer extends Asked {
  result: SimulationResult
}

interface Refusal extends Asked {
  notes: ResultNote[]
}

/**
 * Whether a line solved on one track can be drawn on the other.
 *
 * By identity of the centreline, which every edit replaces. The name and the
 * photo are left out on purpose: neither moves the road, so neither may blank
 * or fade the line.
 */
function sameRoad(a: TrackInput, b: TrackInput): boolean {
  return a.centerline === b.centerline && a.widthM === b.widthM && a.direction === b.direction
}

function sameQuestion(a: LapInputs, b: LapInputs): boolean {
  return (
    sameRoad(a.track, b.track) &&
    a.kart === b.kart &&
    a.settings.safetyMarginM === b.settings.safetyMarginM &&
    a.settings.sampleCount === b.settings.sampleCount
  )
}

interface UseLapOptions {
  /** False while an input is out of range: there is no lap to ask for. */
  valid: boolean
  /** Whether the local Python engine answers. */
  engineReady: boolean
  /**
   * Bumped, in the same commit, whenever the circuit is replaced rather than
   * edited: a preset, a GPS trace, a project, an undo back to another circuit.
   */
  replacement: number
  /** The engine was asked and the browser had to answer for it. */
  onEngineSilent: () => void
}

/**
 * Keeps a solved lap for the inputs on screen, with nobody pressing a button.
 *
 * A replaced circuit is solved before the next paint, so no frame shows the old
 * line, or the old lap time, over a new track. An edit keeps the last lap up,
 * marked as belonging to the previous shape, until the inputs hold still.
 *
 * Every answer carries the inputs it was computed for and is compared against
 * the ones on screen, which is what stops a late reply from the engine posing
 * as the lap for a track that has moved on.
 */
export function useLap(
  inputs: LapInputs,
  { valid, engineReady, replacement, onEngineSilent }: UseLapOptions,
) {
  const [round, setRound] = useState(0)
  const solveHere = (): Answer => ({ inputs, engine: false, round, result: simulateInBrowser(inputs) })
  const [answer, setAnswer] = useState<Answer | null>(solveHere)
  const [refusal, setRefusal] = useState<Refusal | null>(null)

  // Adjusted while rendering rather than in an effect: React runs this again
  // before it paints, and an effect would paint the old lap once first.
  const [seenReplacement, setSeenReplacement] = useState(replacement)
  if (seenReplacement !== replacement) {
    setSeenReplacement(replacement)
    if (!answer || !sameQuestion(answer.inputs, inputs)) {
      setAnswer(valid && !engineReady ? solveHere() : null)
      setRefusal(null)
    }
  }

  // An answer from the browser stops counting once there is an engine to ask.
  const settles = (asked: Asked | null) =>
    asked !== null &&
    asked.round === round &&
    (asked.engine || !engineReady) &&
    sameQuestion(asked.inputs, inputs)
  const current = settles(answer)
  const refused = settles(refusal)
  const waiting = valid && !current && !refused
  const delayMs = answer ? SOLVE_DELAY_MS : 0

  useEffect(() => {
    if (!waiting) return
    let superseded = false
    const asked: Asked = { inputs, engine: engineReady, round }
    const timer = window.setTimeout(() => {
      runSimulation(inputs, engineReady).then(
        (result) => {
          if (superseded) return
          setAnswer({ ...asked, result })
          setRefusal(null)
          if (engineReady && result.source === 'browser') onEngineSilent()
        },
        (error: unknown) => {
          if (superseded) return
          // The engine can reject several fields at once, one note each.
          setRefusal({ ...asked, notes: notesForError(error, { key: 'app.statusSolveFailed' }) })
        },
      )
    }, delayMs)
    return () => {
      superseded = true
      window.clearTimeout(timer)
    }
  }, [waiting, inputs, engineReady, round, delayMs, onEngineSilent])

  return {
    /** The last lap solved, or `null` when the circuit it was for is gone. */
    result: answer?.result ?? null,
    /** The kart that lap was driven with, which is not the one on screen once it is edited. */
    kart: answer?.inputs.kart ?? inputs.kart,
    /** Whether that lap answers the inputs on screen. */
    current,
    /** Whether its line can be drawn on the track on screen. */
    onThisRoad: answer !== null && sameRoad(answer.inputs.track, inputs.track),
    waiting,
    refusal: refused ? refusal!.notes : [],
    solveAgain: useCallback(() => setRound((value) => value + 1), []),
  }
}
