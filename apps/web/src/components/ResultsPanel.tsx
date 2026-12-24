import { ChevronDown, Copy, Link, Printer, Share2, TriangleAlert } from 'lucide-react'
import { cornerAt, type LapCorner, type LapPoint } from '../domain/corners'
import type { DrivenLap } from '../domain/gpx'
import type { KartInput, ResultNote, SimulationResult, TrackInput } from '../domain/types'
import { useCopy } from '../hooks/useCopy'
import { usePhone } from '../hooks/usePhone'
import { useI18n } from '../i18n/context'
import { formatLapTime } from '../i18n/formatNumber'
import type { MessageKey } from '../i18n/messages'
import { distanceNote, kartLine, lapSummary } from './lapSummary'

interface ResultsPanelProps {
  track: TrackInput
  /** The kart `result` was solved for. */
  kart: KartInput
  result: SimulationResult | null
  corners: LapCorner[]
  /** Whether the lap on screen answers the inputs on screen. */
  current: boolean
  /** What was driven here, when the track on screen came off a GPS file with a clock in it. */
  driven: DrivenLap | null
  /** The address that opens this track with this kart, or `null` while they cannot be opened. */
  link: string | null
  /** Goes to the form for the kart. Only given on a phone, where that is at the end of the page. */
  onChangeKart?: () => void
  selectedSample: number | null
  onSelect: (sampleIndex: number) => void
}

/**
 * The notes a driver has to see without opening anything: the lap came from the
 * coarser model, or the line is closer to the edge than they asked.
 */
const URGENT: ReadonlySet<MessageKey> = new Set<MessageKey>([
  'project.warningSolverFallback',
  'project.warningEdgeGap',
  'project.warningOverEdge',
])
const isUrgent = (note: ResultNote) => 'key' in note && URGENT.has(note.key)

export function ResultsPanel({
  track,
  kart,
  result,
  corners,
  current,
  driven,
  link,
  onChangeKart,
  selectedSample,
  onSelect,
}: ResultsPanelProps) {
  const { t, n } = useI18n()

  if (!result)
    return (
      <aside className="results-panel empty-results" aria-label={t('results.ariaEmpty')}>
        <h2>{t('results.emptyTitle')}</h2>
        <p>{t('results.emptyBody')}</p>
      </aside>
    )

  const rendered = (note: ResultNote) => ('key' in note ? t(note.key, note.params) : note.text)
  const urgent = result.warnings.filter(isUrgent)
  const assumptions = result.warnings.filter((note) => !isUrgent(note))
  const active = cornerAt(corners, selectedSample, result.samples.length)
  const metres = (point: LapPoint | null) =>
    point ? (
      <>
        {n(point.distanceM)}
        <span className="unit"> m</span>
      </>
    ) : (
      '–'
    )

  return (
    <aside className={`results-panel${current ? '' : ' outdated'}`} aria-label={t('results.ariaLabel')}>
      <section className="lap-time">
        <h2>{current ? t('results.estimatedLap') : t('results.previousLap')}</h2>
        <p className="lap-figure">
          <strong>{formatLapTime(result.lapTimeS)}</strong>
          <span className="line-kind">{t('results.smoothBaseline')}</span>
        </p>
        <p className="line-note">{t('results.baselineNote')}</p>
        {onChangeKart && (
          <button className="kart-jump" onClick={onChangeKart}>
            <span>{kartLine(kart, t, n)}</span>
            <span>{t('results.changeKart')}</span>
          </button>
        )}
        <p className="kart-line">{kartLine(kart, t, n)}</p>
        {driven && <DrivenNote driven={driven} estimatedS={result.lapTimeS} />}
        <ShareLink link={link} track={track} />
        <dl className="lap-stats">
          <div>
            <dt>{t('results.trackLength')}</dt>
            <dd>{n(result.trackLengthM)} m</dd>
          </div>
          <div>
            <dt>{t('results.maxSpeed')}</dt>
            <dd>{n(result.maxSpeedMps * 3.6)} km/h</dd>
          </div>
          <div>
            <dt>{t('results.minSpeed')}</dt>
            <dd>{n(result.minSpeedMps * 3.6)} km/h</dd>
          </div>
        </dl>
      </section>

      {urgent.length > 0 && (
        <div className="urgent-notes">
          <TriangleAlert size={16} />
          <div>
            {urgent.map((note, index) => (
              <p key={index}>{rendered(note)}</p>
            ))}
          </div>
        </div>
      )}

      <section className="braking">
        <h2 id="braking-title">{t('results.whereToBrake')}</h2>
        {corners.length === 0 ? (
          <p className="table-note">{t('results.noCorners')}</p>
        ) : (
          <>
            <table className="braking-table" aria-labelledby="braking-title">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="visually-hidden">{t('results.columnCorner')}</span>
                  </th>
                  <th scope="col">{t('results.columnBrake')}</th>
                  <th scope="col">{t('results.columnApex')}</th>
                  <th scope="col">{t('results.columnThrottle')}</th>
                  <th scope="col" className="own-notes">
                    {t('results.columnNotes')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {corners.map((corner) => (
                  <tr key={corner.number} className={corner.number === active?.number ? 'active' : ''}>
                    <th scope="row">
                      {/* Stretched over the row by the stylesheet, so the whole
                          row takes the click and the table keeps its cells. */}
                      <button
                        onClick={() => onSelect(corner.startIndex)}
                        aria-label={t('results.showCorner', { number: corner.number })}
                        aria-pressed={corner.number === active?.number}
                      >
                        <span className="corner-number">{corner.number}</span>
                      </button>
                    </th>
                    <td className="brake">{corner.brake ? metres(corner.brake) : t('results.liftOnly')}</td>
                    <td>
                      {n(corner.apex.speedMps * 3.6)}
                      <span className="unit"> km/h</span>
                    </td>
                    <td className="throttle">{metres(corner.throttle)}</td>
                    <td className="own-notes" />
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="table-note">{t(distanceNote(track))}</p>
          </>
        )}
        <TakeAway text={lapSummary({ track, kart, result, corners }, t, n)} disabled={!current} />
      </section>

      <p className="print-note">
        {t('app.footerDisclaimer')}
        {track.attribution ? ` ${t('panel.trackAttribution', { attribution: track.attribution })}` : ''}
      </p>

      <details className="assumptions">
        <summary>
          {t('results.howSolved')} <ChevronDown size={16} />
        </summary>
        <ul>
          {assumptions.map((note, index) => (
            <li key={index}>{rendered(note)}</li>
          ))}
          <li>
            {t('results.stationsNote', {
              count: n(result.samples.length),
              spacing: n(result.trackLengthM / result.samples.length, 1),
            })}
          </li>
          {/* Over the edge there is no distance to give, and the warning above says so. */}
          {result.edgeGapM !== null && result.edgeGapM >= 0 && (
            <li>{t('results.edgeGapNote', { gap: n(result.edgeGapM * 100) })}</li>
          )}
          <li>{t('results.solverLabel', { solver: result.solver })}</li>
        </ul>
      </details>
    </aside>
  )
}

/**
 * The lap somebody really drove, beside the one the model thinks they could.
 * To the tenth: a file of positions does not time a lap any better.
 */
function DrivenNote({ driven, estimatedS }: { driven: DrivenLap; estimatedS: number }) {
  const { t, n } = useI18n()
  const gapS = Math.round((driven.timeS - estimatedS) * 10) / 10
  return (
    <div className="driven-lap">
      <h3>{driven.laps > 1 ? t('results.drivenBest', { laps: driven.laps }) : t('results.drivenLap')}</h3>
      <p>
        <strong>{formatLapTime(driven.timeS, 1)}</strong>
        <span>
          {gapS === 0
            ? t('results.drivenSame')
            : t(gapS > 0 ? 'results.drivenSlower' : 'results.drivenFaster', { gap: n(Math.abs(gapS), 1) })}
        </span>
      </p>
      <p className="line-note">{t('results.drivenNote')}</p>
    </div>
  )
}

/**
 * The lap as an address. A phone has a sheet of its own to send it from, and
 * copying is one of the things on that sheet.
 */
function ShareLink({ link, track }: { link: string | null; track: TrackInput }) {
  const { t } = useI18n()
  const phone = usePhone()
  const { state, copy, fallback } = useCopy(link ?? '')
  const sends = phone && typeof navigator.share === 'function'

  const send = async () => {
    try {
      await navigator.share({ title: track.name, url: link! })
    } catch (error) {
      // Closing the sheet is an answer. Anything else leaves the link unsent.
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copy()
    }
  }

  return (
    <div className="share">
      <button onClick={() => void (sends ? send() : copy())} disabled={link === null}>
        {sends ? <Share2 size={16} /> : <Link size={16} />}
        {state === 'copied' ? t('share.copied') : t(sends ? 'share.send' : 'share.copyLink')}
      </button>
      {/* Mounted before it has anything to say, or nothing is announced. */}
      <p
        role="status"
        className={
          state === 'refused' ? 'copy-failed' : state && track.background ? 'line-note' : 'visually-hidden'
        }
      >
        {state === 'copied' && t(track.background ? 'share.copyDoneNoPhoto' : 'share.copyDone')}
        {state === 'refused' && t('share.copyFailed')}
      </p>
      {state === 'refused' && (
        <textarea ref={fallback} readOnly rows={3} value={link ?? ''} aria-label={t('share.linkAria')} />
      )}
    </div>
  )
}

/**
 * Copy and print: the two ways the table leaves the screen. Off while the lap
 * belongs to earlier inputs, because on paper nothing says it is out of date.
 */
function TakeAway({ text, disabled }: { text: string; disabled: boolean }) {
  const { t } = useI18n()
  const { state, copy, fallback } = useCopy(text)

  return (
    <div className="take-away">
      <div className="take-away-buttons">
        <button onClick={() => void copy()} disabled={disabled}>
          <Copy size={16} /> {state === 'copied' ? t('results.copied') : t('results.copy')}
        </button>
        <button onClick={() => window.print()} disabled={disabled}>
          <Printer size={16} /> {t('results.print')}
        </button>
      </div>
      {/* Mounted before it has anything to say, or nothing is announced. */}
      <p role="status" className={state === 'refused' ? 'copy-failed' : 'visually-hidden'}>
        {state ? t(state === 'copied' ? 'results.copyDone' : 'results.copyFailed') : ''}
      </p>
      {state === 'refused' && (
        <textarea ref={fallback} readOnly rows={8} value={text} aria-label={t('results.copyTextAria')} />
      )}
    </div>
  )
}
