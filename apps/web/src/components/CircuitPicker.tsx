import { ChevronDown } from 'lucide-react'
import { PRESETS, REAL_TRACK_KEYS } from '../domain/presets'
import type { TrackInput } from '../domain/types'
import { usePhone } from '../hooks/usePhone'
import { useI18n } from '../i18n/context'

interface CircuitPickerProps {
  track: TrackInput
  /** Which preset the track currently is, or `''` when it came from a file. */
  trackPresetKey: string
  onPreset: (key: string) => void
}

/** Which circuit, first of all. On a phone it is also the title of the map under it. */
export function CircuitPicker({ track, trackPresetKey, onPreset }: CircuitPickerProps) {
  const { t } = useI18n()
  const phone = usePhone()
  return (
    <section className="circuit">
      <h2>{t('panel.trackHeading')}</h2>
      <label className="field" htmlFor="preset">
        <span className="field-label">{t('panel.startFromExample')}</span>
        <span className="select-wrap">
          {/* A select cuts a long name short and cannot wrap it. On a phone it
              is the only title the map has, so there the name is written out
              and the select lies over it, unseen. */}
          {phone && (
            <span className="circuit-name" aria-hidden="true">
              {track.name}
            </span>
          )}
          <select id="preset" value={trackPresetKey} onChange={(event) => onPreset(event.target.value)}>
            {/* Reachable whenever the track is not a preset: imported,
                traced from GPS, or edited away from one. Naming a preset in
                any of those cases would be a lie. */}
            {trackPresetKey === '' && (
              <option value="" disabled>
                {t('panel.trackCustom', { name: track.name })}
              </option>
            )}
            <optgroup label={t('panel.realGroup')}>
              {/* Rendered from the presets rather than retyped. These are
                  proper nouns, identical in every locale, so a second copy
                  buys nothing and can drift -- the option for Volta Redonda
                  already read "Kartódromo Int." while the track it selects
                  was named "Kartódromo Internacional". */}
              {REAL_TRACK_KEYS.map((key) => (
                <option key={key} value={key}>
                  {PRESETS[key].name}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('panel.syntheticGroup')}>
              <option value="technical">{t('panel.trackAurora')}</option>
              <option value="oval">{t('panel.trackOval')}</option>
              <option value="hairpin">{t('panel.trackHairpin')}</option>
            </optgroup>
          </select>
          <ChevronDown size={15} />
        </span>
      </label>
      {track.attribution && (
        <p className="track-attribution">{t('panel.trackAttribution', { attribution: track.attribution })}</p>
      )}
    </section>
  )
}
