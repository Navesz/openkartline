import { expect, it } from 'vitest'
import { planRacingLine } from '../plannedLine'
import { DEFAULT_KART, DEFAULT_MARGIN_M, PRESETS } from '../presets'
import { stationCountFor } from '../stations'
import { searchLapTime } from './lapTimeSearch'

/*
 * The baseline moves by up to 2.1% when its stations are 15% closer or further
 * apart (`stations.test.ts`). A search that did the same would be fitting its
 * own grid. Half again as far apart moves this one by 0.16% at most.
 */
it.each(Object.entries(PRESETS))(
  'the lap found on %s hardly depends on how finely the line is cut',
  (_key, track) => {
    const baseline = planRacingLine(track, {
      safetyMarginM: DEFAULT_MARGIN_M,
      sampleCount: stationCountFor(track),
    }).path
    const [fine, coarse] = [2, 3].map(
      (stationSpacingM) =>
        searchLapTime(
          { track, kart: DEFAULT_KART, safetyMarginM: DEFAULT_MARGIN_M, baseline },
          { stationSpacingM },
        ).found!.lapTimeS,
    )
    expect(Math.abs(coarse / fine - 1)).toBeLessThan(0.005)
  },
  60_000,
)
