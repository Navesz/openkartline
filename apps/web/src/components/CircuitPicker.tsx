import { useMemo } from 'react'
import { ChevronDown } from 'lucide-react'
import { CIRCUITS } from '../domain/circuits'
import { widthIsEstimate } from '../domain/presets'
import type { TrackInput } from '../domain/types'
import { usePhone } from '../hooks/usePhone'
import { useI18n } from '../i18n/context'
import type { Locale } from '../i18n/locales'

interface CircuitPickerProps {
  track: TrackInput
  /** Which preset the track currently is, or `''` when it came from a file. */
  trackPresetKey: string
  onPreset: (key: string) => void
}

/** The real circuits under the country each is in, both in the reader's alphabetical order. */
function circuitsByCountry(locale: Locale): { country: string; keys: string[] }[] {
  const { compare } = new Intl.Collator(locale)
  const nameOf = new Intl.DisplayNames(locale, { type: 'region' })
  const groups = new Map<string, string[]>()
  for (const [key, { country }] of Object.entries(CIRCUITS))
    groups.set(country, [...(groups.get(country) ?? []), key])
  return [...groups]
    .map(([code, keys]) => ({
      country: nameOf.of(code) ?? code,
      keys: keys.sort((a, b) => compare(CIRCUITS[a].name, CIRCUITS[b].name)),
    }))
    .sort((a, b) => compare(a.country, b.country))
}

/** Which circuit, first of all. On a phone it is also the title of the map under it. */
export function CircuitPicker({ track, trackPresetKey, onPreset }: CircuitPickerProps) {
  const { t, n, locale } = useI18n()
  const phone = usePhone()
  const note = CIRCUITS[trackPresetKey]?.note
  const countries = useMemo(() => circuitsByCountry(locale), [locale])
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
            {/* The names come from the list the shapes are named by. These are
                proper nouns, identical in every locale, so a second copy buys
                nothing and can drift -- the option for Volta Redonda already
                read "Kartódromo Int." while the track it selects was named
                "Kartódromo Internacional". */}
            {countries.map(({ country, keys }) => (
              <optgroup key={country} label={country}>
                {keys.map((key) => (
                  <option key={key} value={key}>
                    {CIRCUITS[key].name}
                  </option>
                ))}
              </optgroup>
            ))}
            <optgroup label={t('panel.syntheticGroup')}>
              <option value="technical">{t('panel.trackAurora')}</option>
              <option value="oval">{t('panel.trackOval')}</option>
              <option value="hairpin">{t('panel.trackHairpin')}</option>
            </optgroup>
          </select>
          <ChevronDown size={15} />
        </span>
      </label>
      {note && <p className="circuit-note">{t(note)}</p>}
      {track.attribution && (
        <p className="track-attribution">
          {t('panel.trackAttribution', { attribution: track.attribution })}
          {widthIsEstimate(track) && ` ${t('panel.widthEstimate', { width: n(track.widthM) })}`}
        </p>
      )}
    </section>
  )
}
