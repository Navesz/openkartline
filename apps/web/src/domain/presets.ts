import type { MessageKey } from '../i18n/messages'
import type { KartInput, Point, TrackInput } from './types'

export const DEFAULT_KART: KartInput = {
  powerHp: 13,
  kartMassKg: 115,
  driverMassKg: 75,
  topSpeedKph: 82,
  gripCoefficient: 1.05,
  brakeDecelMps2: 7.5,
}

/** The driver's own buffer to the edge, on top of half a kart, in metres. */
export const DEFAULT_MARGIN_M = 0.15

export const PRESETS: Record<string, TrackInput> = {
  technical: {
    name: 'Aurora Circuit',
    direction: 'clockwise',
    widthM: 8,
    centerline: [
      { x: 5, y: 50 },
      { x: 12, y: 23 },
      { x: 35, y: 8 },
      { x: 68, y: 7 },
      { x: 92, y: 21 },
      { x: 99, y: 43 },
      { x: 86, y: 59 },
      { x: 66, y: 52 },
      { x: 53, y: 65 },
      { x: 66, y: 83 },
      { x: 47, y: 96 },
      { x: 22, y: 89 },
      { x: 26, y: 69 },
    ],
  },
  oval: {
    name: 'Validation Oval',
    direction: 'clockwise',
    widthM: 9,
    centerline: [
      { x: 10, y: 50 },
      { x: 17, y: 25 },
      { x: 35, y: 12 },
      { x: 70, y: 12 },
      { x: 91, y: 27 },
      { x: 96, y: 50 },
      { x: 90, y: 73 },
      { x: 69, y: 87 },
      { x: 34, y: 87 },
      { x: 16, y: 74 },
    ],
  },
  hairpin: {
    name: 'Hairpin Complex',
    direction: 'counterclockwise',
    widthM: 7,
    centerline: [
      { x: 8, y: 76 },
      { x: 9, y: 25 },
      { x: 27, y: 10 },
      { x: 70, y: 10 },
      { x: 91, y: 23 },
      { x: 91, y: 43 },
      { x: 77, y: 50 },
      { x: 56, y: 43 },
      { x: 42, y: 50 },
      { x: 45, y: 69 },
      { x: 72, y: 78 },
      { x: 73, y: 92 },
      { x: 39, y: 94 },
      { x: 22, y: 83 },
    ],
  },
  voltaRedonda: {
    name: 'Kartódromo Internacional de Volta Redonda',
    direction: 'clockwise',
    widthM: 8.0,
    attribution: '© OpenStreetMap contributors · ODbL 1.0',
    centerline: [
      { x: -71.5, y: -22.2 },
      { x: -67.3, y: -11.9 },
      { x: -63.1, y: -1.7 },
      { x: -59.0, y: 8.5 },
      { x: -54.8, y: 18.7 },
      { x: -48.4, y: 27.6 },
      { x: -39.2, y: 33.7 },
      { x: -29.4, y: 38.8 },
      { x: -19.6, y: 43.9 },
      { x: -9.8, y: 49.0 },
      { x: -0.1, y: 54.1 },
      { x: 10.1, y: 58.1 },
      { x: 21.1, y: 58.1 },
      { x: 31.8, y: 55.4 },
      { x: 42.3, y: 52.1 },
      { x: 52.9, y: 48.8 },
      { x: 63.1, y: 44.8 },
      { x: 71.4, y: 37.7 },
      { x: 76.7, y: 28.1 },
      { x: 79.5, y: 17.4 },
      { x: 78.9, y: 6.5 },
      { x: 75.0, y: -3.8 },
      { x: 67.4, y: -11.6 },
      { x: 57.6, y: -16.6 },
      { x: 47.4, y: -20.9 },
      { x: 37.1, y: -24.9 },
      { x: 26.9, y: -28.9 },
      { x: 16.5, y: -32.8 },
      { x: 6.2, y: -36.6 },
      { x: -4.2, y: -40.3 },
      { x: -14.7, y: -44.0 },
      { x: -25.1, y: -47.8 },
      { x: -35.8, y: -49.2 },
      { x: -43.4, y: -42.1 },
      { x: -42.1, y: -31.6 },
      { x: -32.1, y: -28.0 },
      { x: -21.1, y: -28.6 },
      { x: -10.3, y: -26.6 },
      { x: 0.1, y: -22.8 },
      { x: 10.5, y: -19.1 },
      { x: 20.6, y: -14.7 },
      { x: 26.4, y: -5.8 },
      { x: 21.1, y: 3.0 },
      { x: 10.4, y: 3.0 },
      { x: 1.0, y: -2.7 },
      { x: -7.8, y: -9.3 },
      { x: -18.0, y: -12.7 },
      { x: -27.6, y: -8.0 },
      { x: -27.8, y: 2.5 },
      { x: -19.5, y: 9.5 },
      { x: -9.8, y: 14.9 },
      { x: -0.1, y: 20.3 },
      { x: 10.0, y: 24.2 },
      { x: 21.0, y: 23.3 },
      { x: 31.1, y: 19.1 },
      { x: 39.4, y: 11.8 },
      { x: 49.3, y: 7.5 },
      { x: 59.8, y: 9.9 },
      { x: 64.5, y: 19.5 },
      { x: 61.5, y: 29.8 },
      { x: 52.1, y: 35.1 },
      { x: 41.6, y: 38.7 },
      { x: 31.2, y: 42.3 },
      { x: 20.3, y: 43.9 },
      { x: 9.6, y: 41.9 },
      { x: -0.2, y: 36.8 },
      { x: -9.9, y: 31.5 },
      { x: -19.6, y: 26.2 },
      { x: -29.3, y: 20.9 },
      { x: -38.6, y: 15.1 },
      { x: -43.1, y: 5.0 },
      { x: -46.8, y: -5.4 },
      { x: -50.5, y: -15.8 },
      { x: -54.2, y: -26.2 },
      { x: -60.1, y: -34.8 },
      { x: -70.6, y: -32.6 },
    ],
  },
  adria: {
    name: 'Adria Karting Raceway',
    direction: 'clockwise',
    widthM: 8.0,
    attribution: '© OpenStreetMap contributors · ODbL 1.0',
    centerline: [
      { x: -73.7, y: 45.9 },
      { x: -71.5, y: 56.7 },
      { x: -69.2, y: 67.5 },
      { x: -67.0, y: 78.3 },
      { x: -64.8, y: 89.1 },
      { x: -62.1, y: 99.8 },
      { x: -57.7, y: 109.8 },
      { x: -50.8, y: 118.3 },
      { x: -41.1, y: 123.5 },
      { x: -30.3, y: 125.8 },
      { x: -19.3, y: 125.4 },
      { x: -8.4, y: 123.5 },
      { x: 2.3, y: 121.0 },
      { x: 13.1, y: 118.4 },
      { x: 23.8, y: 115.8 },
      { x: 34.5, y: 113.3 },
      { x: 45.3, y: 110.7 },
      { x: 56.0, y: 108.1 },
      { x: 66.5, y: 104.6 },
      { x: 76.2, y: 99.6 },
      { x: 84.6, y: 92.4 },
      { x: 90.2, y: 82.9 },
      { x: 92.9, y: 72.3 },
      { x: 92.5, y: 61.3 },
      { x: 88.6, y: 51.0 },
      { x: 79.8, y: 45.0 },
      { x: 68.9, y: 43.6 },
      { x: 58.2, y: 45.8 },
      { x: 49.5, y: 52.4 },
      { x: 42.4, y: 60.9 },
      { x: 35.1, y: 69.2 },
      { x: 27.5, y: 77.1 },
      { x: 19.5, y: 84.7 },
      { x: 9.8, y: 89.5 },
      { x: -1.1, y: 91.0 },
      { x: -12.2, y: 90.7 },
      { x: -22.8, y: 88.2 },
      { x: -28.3, y: 79.0 },
      { x: -27.6, y: 68.1 },
      { x: -26.5, y: 57.2 },
      { x: -30.8, y: 47.1 },
      { x: -36.3, y: 37.6 },
      { x: -41.6, y: 27.9 },
      { x: -46.5, y: 18.0 },
      { x: -51.4, y: 8.1 },
      { x: -55.9, y: -2.0 },
      { x: -60.5, y: -12.0 },
      { x: -64.6, y: -22.2 },
      { x: -65.9, y: -33.1 },
      { x: -61.4, y: -42.6 },
      { x: -51.2, y: -42.6 },
      { x: -43.0, y: -35.5 },
      { x: -37.1, y: -26.2 },
      { x: -32.2, y: -16.3 },
      { x: -28.1, y: -6.1 },
      { x: -24.4, y: 4.3 },
      { x: -20.9, y: 14.8 },
      { x: -17.6, y: 25.3 },
      { x: -13.1, y: 35.4 },
      { x: -5.5, y: 43.0 },
      { x: 4.8, y: 46.5 },
      { x: 15.4, y: 43.9 },
      { x: 24.5, y: 37.6 },
      { x: 32.1, y: 29.7 },
      { x: 39.6, y: 21.6 },
      { x: 46.5, y: 13.0 },
      { x: 52.6, y: 3.8 },
      { x: 57.5, y: -6.1 },
      { x: 62.3, y: -16.0 },
      { x: 65.8, y: -26.5 },
      { x: 67.2, y: -37.3 },
      { x: 61.5, y: -46.2 },
      { x: 50.8, y: -47.2 },
      { x: 40.9, y: -42.7 },
      { x: 34.3, y: -34.1 },
      { x: 30.7, y: -23.7 },
      { x: 27.6, y: -13.1 },
      { x: 21.9, y: -4.2 },
      { x: 11.8, y: -6.3 },
      { x: 7.2, y: -16.2 },
      { x: 3.3, y: -26.5 },
      { x: -0.6, y: -36.9 },
      { x: -4.0, y: -47.4 },
      { x: -3.4, y: -58.2 },
      { x: 4.8, y: -65.3 },
      { x: 14.9, y: -69.7 },
      { x: 25.1, y: -73.9 },
      { x: 35.3, y: -78.1 },
      { x: 44.9, y: -83.4 },
      { x: 49.2, y: -93.2 },
      { x: 43.8, y: -101.9 },
      { x: 32.9, y: -102.1 },
      { x: 22.0, y: -100.0 },
      { x: 11.2, y: -97.7 },
      { x: 0.8, y: -94.1 },
      { x: -9.1, y: -89.2 },
      { x: -18.4, y: -83.2 },
      { x: -27.6, y: -77.4 },
      { x: -38.4, y: -75.7 },
      { x: -48.5, y: -79.4 },
      { x: -57.9, y: -85.1 },
      { x: -68.5, y: -88.0 },
      { x: -79.3, y: -87.1 },
      { x: -89.2, y: -82.5 },
      { x: -94.7, y: -73.1 },
      { x: -95.7, y: -62.3 },
      { x: -94.0, y: -51.4 },
      { x: -91.9, y: -40.6 },
      { x: -89.7, y: -29.8 },
      { x: -87.4, y: -18.9 },
      { x: -85.1, y: -8.2 },
      { x: -82.8, y: 2.7 },
      { x: -80.6, y: 13.5 },
      { x: -78.3, y: 24.3 },
      { x: -76.0, y: 35.1 },
    ],
  },
  casteloBranco: {
    name: 'Kartódromo de Castelo Branco',
    direction: 'clockwise',
    widthM: 8.0,
    attribution: '© OpenStreetMap contributors · ODbL 1.0',
    centerline: [
      { x: 82.2, y: 51.8 },
      { x: 90.6, y: 44.6 },
      { x: 99.0, y: 37.4 },
      { x: 107.3, y: 30.2 },
      { x: 113.0, y: 20.9 },
      { x: 115.4, y: 10.3 },
      { x: 116.2, y: -0.7 },
      { x: 116.7, y: -11.7 },
      { x: 116.7, y: -22.7 },
      { x: 116.7, y: -33.8 },
      { x: 113.2, y: -44.1 },
      { x: 103.1, y: -47.0 },
      { x: 93.1, y: -42.9 },
      { x: 83.9, y: -36.8 },
      { x: 75.5, y: -29.7 },
      { x: 67.2, y: -22.5 },
      { x: 58.0, y: -16.6 },
      { x: 47.4, y: -13.4 },
      { x: 36.8, y: -10.3 },
      { x: 26.2, y: -7.1 },
      { x: 15.5, y: -4.8 },
      { x: 5.5, y: -7.8 },
      { x: 0.8, y: -17.2 },
      { x: 2.6, y: -28.1 },
      { x: 8.2, y: -37.4 },
      { x: 15.2, y: -45.9 },
      { x: 24.7, y: -50.5 },
      { x: 35.7, y: -50.8 },
      { x: 46.8, y: -51.0 },
      { x: 57.1, y: -53.3 },
      { x: 64.5, y: -61.1 },
      { x: 67.1, y: -71.7 },
      { x: 66.9, y: -82.7 },
      { x: 66.6, y: -93.8 },
      { x: 65.1, y: -104.6 },
      { x: 58.4, y: -113.0 },
      { x: 48.1, y: -115.9 },
      { x: 38.4, y: -110.9 },
      { x: 29.4, y: -104.6 },
      { x: 20.4, y: -98.2 },
      { x: 11.3, y: -91.9 },
      { x: 3.0, y: -84.9 },
      { x: -3.8, y: -76.2 },
      { x: -10.6, y: -67.5 },
      { x: -17.4, y: -58.8 },
      { x: -24.1, y: -50.0 },
      { x: -31.6, y: -42.0 },
      { x: -42.0, y: -39.0 },
      { x: -52.8, y: -38.5 },
      { x: -63.5, y: -41.3 },
      { x: -73.9, y: -44.9 },
      { x: -84.5, y: -46.0 },
      { x: -94.7, y: -42.7 },
      { x: -103.0, y: -35.5 },
      { x: -109.6, y: -26.6 },
      { x: -116.2, y: -17.8 },
      { x: -122.8, y: -8.9 },
      { x: -126.3, y: 1.4 },
      { x: -122.3, y: 11.6 },
      { x: -112.8, y: 16.5 },
      { x: -102.1, y: 15.7 },
      { x: -91.9, y: 11.6 },
      { x: -82.2, y: 6.3 },
      { x: -72.4, y: 1.4 },
      { x: -61.5, y: 1.0 },
      { x: -50.8, y: 3.6 },
      { x: -41.0, y: 8.6 },
      { x: -31.3, y: 13.9 },
      { x: -21.7, y: 19.4 },
      { x: -11.8, y: 24.1 },
      { x: -1.0, y: 25.2 },
      { x: 9.8, y: 23.1 },
      { x: 20.1, y: 19.3 },
      { x: 30.6, y: 15.8 },
      { x: 41.2, y: 13.4 },
      { x: 51.4, y: 17.5 },
      { x: 55.0, y: 27.4 },
      { x: 53.4, y: 38.2 },
      { x: 44.4, y: 44.5 },
      { x: 34.4, y: 49.2 },
      { x: 24.4, y: 53.7 },
      { x: 14.3, y: 58.2 },
      { x: 4.2, y: 62.6 },
      { x: -5.9, y: 67.0 },
      { x: -16.9, y: 67.9 },
      { x: -27.1, y: 63.7 },
      { x: -36.9, y: 58.8 },
      { x: -46.7, y: 53.6 },
      { x: -56.6, y: 49.2 },
      { x: -67.4, y: 48.9 },
      { x: -75.4, y: 55.9 },
      { x: -76.2, y: 66.9 },
      { x: -72.1, y: 76.8 },
      { x: -66.8, y: 86.5 },
      { x: -60.0, y: 94.8 },
      { x: -49.6, y: 98.1 },
      { x: -38.8, y: 98.2 },
      { x: -27.9, y: 98.1 },
      { x: -17.4, y: 101.3 },
      { x: -6.9, y: 104.8 },
      { x: 3.8, y: 106.8 },
      { x: 14.8, y: 106.5 },
      { x: 25.5, y: 103.8 },
      { x: 34.1, y: 97.3 },
      { x: 42.1, y: 89.7 },
      { x: 50.2, y: 82.1 },
      { x: 58.2, y: 74.5 },
      { x: 66.2, y: 67.0 },
      { x: 74.2, y: 59.4 },
    ],
  },
  baltar: {
    name: 'Kartódromo de Baltar',
    direction: 'counterclockwise',
    widthM: 8.0,
    attribution: '© OpenStreetMap contributors · ODbL 1.0',
    centerline: [
      { x: 17.2, y: 86.4 },
      { x: 9.8, y: 94.6 },
      { x: 2.4, y: 102.8 },
      { x: -5.0, y: 111.0 },
      { x: -12.4, y: 119.1 },
      { x: -20.3, y: 126.8 },
      { x: -29.7, y: 132.1 },
      { x: -40.2, y: 130.4 },
      { x: -46.3, y: 121.7 },
      { x: -44.2, y: 111.2 },
      { x: -37.5, y: 102.5 },
      { x: -30.5, y: 94.0 },
      { x: -24.1, y: 85.0 },
      { x: -20.9, y: 74.6 },
      { x: -21.0, y: 63.6 },
      { x: -24.5, y: 53.1 },
      { x: -27.9, y: 42.6 },
      { x: -31.4, y: 32.1 },
      { x: -36.4, y: 22.4 },
      { x: -44.8, y: 15.3 },
      { x: -53.7, y: 8.8 },
      { x: -61.4, y: 1.0 },
      { x: -65.6, y: -8.7 },
      { x: -62.2, y: -18.8 },
      { x: -52.9, y: -24.5 },
      { x: -42.0, y: -25.8 },
      { x: -32.1, y: -21.9 },
      { x: -26.3, y: -12.7 },
      { x: -22.4, y: -2.4 },
      { x: -19.0, y: 8.1 },
      { x: -15.5, y: 18.6 },
      { x: -12.1, y: 29.1 },
      { x: -8.7, y: 39.6 },
      { x: -5.2, y: 50.1 },
      { x: 0.1, y: 59.6 },
      { x: 9.9, y: 62.7 },
      { x: 18.5, y: 56.6 },
      { x: 23.4, y: 47.0 },
      { x: 19.5, y: 36.8 },
      { x: 14.6, y: 26.9 },
      { x: 11.7, y: 16.3 },
      { x: 13.6, y: 5.5 },
      { x: 15.7, y: -5.4 },
      { x: 17.7, y: -16.2 },
      { x: 13.6, y: -25.9 },
      { x: 4.6, y: -32.3 },
      { x: -0.9, y: -41.7 },
      { x: -0.6, y: -52.6 },
      { x: -0.0, y: -63.5 },
      { x: -7.3, y: -70.6 },
      { x: -17.0, y: -66.5 },
      { x: -22.0, y: -56.7 },
      { x: -27.0, y: -46.9 },
      { x: -35.6, y: -40.6 },
      { x: -45.5, y: -43.5 },
      { x: -47.8, y: -53.6 },
      { x: -42.9, y: -63.5 },
      { x: -37.4, y: -73.0 },
      { x: -31.4, y: -82.3 },
      { x: -25.4, y: -91.5 },
      { x: -16.9, y: -98.1 },
      { x: -6.0, y: -99.8 },
      { x: 4.2, y: -96.3 },
      { x: 11.7, y: -88.4 },
      { x: 15.5, y: -78.1 },
      { x: 18.4, y: -67.4 },
      { x: 21.2, y: -56.7 },
      { x: 24.1, y: -46.1 },
      { x: 26.9, y: -35.4 },
      { x: 29.8, y: -24.7 },
      { x: 32.7, y: -14.1 },
      { x: 34.5, y: -3.2 },
      { x: 32.8, y: 7.7 },
      { x: 30.7, y: 18.5 },
      { x: 33.1, y: 28.7 },
      { x: 43.1, y: 31.3 },
      { x: 50.6, y: 24.2 },
      { x: 53.5, y: 13.5 },
      { x: 55.9, y: 2.8 },
      { x: 59.8, y: -7.4 },
      { x: 69.1, y: -12.0 },
      { x: 78.9, y: -7.5 },
      { x: 84.2, y: 1.9 },
      { x: 83.7, y: 12.8 },
      { x: 77.6, y: 21.9 },
      { x: 70.1, y: 29.9 },
      { x: 62.5, y: 38.0 },
      { x: 55.0, y: 46.1 },
      { x: 47.5, y: 54.1 },
      { x: 39.9, y: 62.2 },
      { x: 32.3, y: 70.3 },
      { x: 24.8, y: 78.3 },
    ],
  },
}

/**
 * Coherent kart categories, so the editor cannot be used to build a machine
 * that does not exist — 80 hp paired with an 82 km/h top speed was the failure
 * mode these replace.
 *
 * Power and class minimum weight are published figures (Rotax and IAME
 * datasheets, Motorsport UK 2026 yearbook, CIK-FIA technical regulations for
 * Superkart). Top speeds are engineering estimates, and every grip and braking
 * value is an estimate: nobody publishes them. Single-speed karts brake on the
 * rear axle only, which is why their braking sits well below their cornering
 * grip; KZ and Superkart add front brakes and close that gap.
 *
 * These want a review against the current season's regulations before anyone
 * treats them as authoritative. See docs/PHYSICS.md.
 */
export interface KartPreset extends KartInput {
  labelKey: MessageKey
}

export const KART_PRESETS: Record<string, KartPreset> = {
  rentalIndoor: {
    labelKey: 'presets.rentalIndoor.label',
    powerHp: 15,
    kartMassKg: 186,
    driverMassKg: 75,
    topSpeedKph: 60,
    gripCoefficient: 0.85,
    brakeDecelMps2: 6,
  },
  rentalOutdoor: {
    labelKey: 'presets.rentalOutdoor.label',
    powerHp: 12,
    kartMassKg: 159,
    driverMassKg: 75,
    topSpeedKph: 78,
    gripCoefficient: 0.95,
    brakeDecelMps2: 7,
  },
  cadete: {
    labelKey: 'presets.cadete.label',
    powerHp: 9.5,
    kartMassKg: 65,
    driverMassKg: 40,
    topSpeedKph: 88,
    gripCoefficient: 1.35,
    brakeDecelMps2: 9,
  },
  junior: {
    labelKey: 'presets.junior.label',
    powerHp: 23,
    kartMassKg: 85,
    driverMassKg: 60,
    topSpeedKph: 115,
    gripCoefficient: 1.5,
    brakeDecelMps2: 10,
  },
  senior: {
    labelKey: 'presets.senior.label',
    powerHp: 30,
    kartMassKg: 85,
    driverMassKg: 77,
    topSpeedKph: 120,
    gripCoefficient: 1.6,
    brakeDecelMps2: 11,
  },
  shifter: {
    labelKey: 'presets.shifter.label',
    powerHp: 50,
    kartMassKg: 95,
    driverMassKg: 85,
    topSpeedKph: 145,
    gripCoefficient: 1.7,
    brakeDecelMps2: 15,
  },
  superkart: {
    labelKey: 'presets.superkart.label',
    powerHp: 95,
    kartMassKg: 133,
    driverMassKg: 85,
    topSpeedKph: 175,
    gripCoefficient: 1.8,
    brakeDecelMps2: 18,
  },
}

/** Strip the presentation fields, leaving only what the solver models. */
export function toKartInput(preset: KartPreset): KartInput {
  const { labelKey, ...values } = preset
  void labelKey
  return values
}

/**
 * The circuits traced from OpenStreetMap, in the order the picker offers them.
 *
 * Exported so the picker renders their names from here instead of repeating
 * them, which is how the two came to disagree.
 */
export const REAL_TRACK_KEYS = ['voltaRedonda', 'adria', 'casteloBranco', 'baltar'] as const

/** The circuit the app opens on: a real one, so the first lap on screen is of a place. */
export const DEFAULT_TRACK_KEY = 'voltaRedonda'

/**
 * Whether two tracks are the same circuit with a point or two moved, rather
 * than two circuits.
 *
 * Every edit keeps the points it does not touch as they were, and every loader
 * makes new ones, so a track that shares at least half of its points came from
 * the other by editing.
 */
export function sharesLayout(a: TrackInput, b: TrackInput): boolean {
  const points = new Set(a.centerline)
  const shared = b.centerline.filter((point) => points.has(point)).length
  return shared * 2 >= Math.max(a.centerline.length, b.centerline.length)
}

/**
 * The preset key a track currently matches, or `''` for one that is not a
 * preset any more -- imported, traced from GPS, edited away from it, or
 * carrying a background photo none of the presets ship with.
 *
 * Derived rather than remembered. The key used to be state the picker was told
 * about at each load, which undo and redo never reconciled: loading Technical,
 * loading Oval, then undoing gave back Technical's geometry under a picker
 * still reading "Oval".
 *
 * Every field is compared, not just the geometry. A track carrying a calibrated
 * satellite photo is not the preset it started from, since no preset ships
 * with one. Naming the preset anyway used to leave the picker one click from
 * throwing that photo away, when re-selecting a preset loaded a fresh copy with
 * no image; loading a preset now keeps the photo. `attribution` likewise -- a
 * circuit stripped of its ODbL credit is not the circuit the picker would be
 * naming.
 */
export function trackPresetKeyFor(track: TrackInput): string {
  if (track.background) return ''
  const entry = Object.entries(PRESETS).find(
    ([, preset]) =>
      preset.name === track.name &&
      preset.direction === track.direction &&
      preset.widthM === track.widthM &&
      preset.attribution === track.attribution &&
      preset.centerline.length === track.centerline.length &&
      preset.centerline.every(
        (point, index) => point.x === track.centerline[index].x && point.y === track.centerline[index].y,
      ),
  )
  return entry ? entry[0] : ''
}

/**
 * The preset key a kart currently matches, or `''` for a custom one.
 *
 * The picker was uncontrolled, so it went on naming a category after the
 * values under it had been edited away from it -- and after a project load
 * replaced them outright. Deriving the label from the values means it can only
 * say what is true.
 */

export function kartPresetKeyFor(kart: KartInput): string {
  const entry = Object.entries(KART_PRESETS).find(([, preset]) => {
    const values = toKartInput(preset)
    return (
      values.powerHp === kart.powerHp &&
      values.kartMassKg === kart.kartMassKg &&
      values.driverMassKg === kart.driverMassKg &&
      values.topSpeedKph === kart.topSpeedKph &&
      values.gripCoefficient === kart.gripCoefficient &&
      values.brakeDecelMps2 === kart.brakeDecelMps2
    )
  })
  return entry ? entry[0] : ''
}

export const clonePoints = (points: Point[]): Point[] => points.map((point) => ({ ...point }))
