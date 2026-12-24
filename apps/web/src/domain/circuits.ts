import type { MessageKey } from '../i18n/messages'

/**
 * The real circuits the picker offers: what each is called and where it is.
 *
 * Their shapes are the project files in `examples/tracks/`, fetched together
 * once the app is up (`presets.ts`), so that their outlines do not stand
 * between a visitor and the first lap. The names stay here, because the picker
 * has to list a circuit before its shape has arrived.
 *
 * To add one: run `scripts/import_osm_kart_track.py`, name its source in
 * `examples/tracks/sources.json` and `README.md`, and add a line below. The key
 * is the name of the file, `leMans` for `le-mans.okl.json`, and it is also what
 * a link says: `#track=le-mans`.
 */
export interface Circuit {
  /** What drivers call it, with the town where the name alone does not say. */
  name: string
  /** ISO 3166-1, which the browser turns into a country name in either language. */
  country: string
  /** What somebody who races there has to be told before they read the lap time. */
  note?: MessageKey
}

export const CIRCUITS: Record<string, Circuit> = {
  adria: { name: 'Adria Karting Raceway', country: 'IT' },
  argenton: { name: "Circuit du Val d'Argenton", country: 'FR' },
  aunayLesBois: { name: "Circuit d'Aunay-les-Bois, Essay", country: 'FR' },
  baltar: { name: 'Kartódromo de Baltar', country: 'PT' },
  campillos: { name: 'Kartcenter Campillos', country: 'ES' },
  casteloBranco: { name: 'Kartódromo de Castelo Branco', country: 'PT' },
  fozDoIguacu: { name: 'Kartódromo de Foz do Iguaçu', country: 'BR' },
  genk: { name: 'Karting Genk', country: 'BE' },
  gregMoore: { name: 'Greg Moore Raceway, Chilliwack', country: 'CA' },
  larkhall: { name: 'Larkhall Circuit', country: 'GB' },
  leMans: { name: 'Le Mans Karting International', country: 'FR' },
  limeira: { name: 'Kartódromo de Limeira', country: 'BR' },
  lonato: { name: 'South Garda Karting, Lonato', country: 'IT' },
  macau: { name: 'Kartódromo de Coloane, Macau', country: 'MO' },
  motorlandAragon: { name: 'MotorLand Aragón, Alcañiz', country: 'ES' },
  newCastle: { name: 'New Castle Motorsports Park', country: 'US' },
  ostricourt: { name: 'Racing Kart JPR, Ostricourt', country: 'FR' },
  rodby: { name: 'Rødby Karting Ring', country: 'DK' },
  sarno: { name: 'Circuito Internazionale Napoli, Sarno', country: 'IT' },
  shenington: { name: 'Shenington Kart Circuit', country: 'GB' },
  slovakKarting: { name: 'Slovak Karting Center, Orechová Potôň', country: 'SK' },
  speedsportz: { name: 'SpeedSportz Racing Park, New Caney', country: 'US' },
  taruma: { name: 'Kartódromo de Tarumã', country: 'BR' },
  varennes: { name: 'Circuit Jean Brun, Varennes-sur-Allier', country: 'FR' },
  viterbo: { name: 'Leopard Circuit, Viterbo', country: 'IT' },
  voltaRedonda: {
    name: 'Kartódromo Internacional de Volta Redonda (traçado curto)',
    country: 'BR',
    note: 'panel.shortLayout',
  },
  wackersdorf: { name: 'ProKart Raceland, Wackersdorf', country: 'DE' },
  zuera: { name: 'Circuito Internacional de Zuera', country: 'ES' },
}

/** `leMans` as it reads in an address and in a file name. */
export const circuitSlug = (key: string) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
