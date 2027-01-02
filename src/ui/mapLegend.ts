/** Legende der großen Karte. `stadt`: gibt es nur in der alten Stadt, in Bonn ausgeblendet; `bonn`: umgekehrt. */
import { BUS_COLOR, SCRAP_SYMBOL, SHOP_COLORS, SIGHT_SYMBOL, STATION_SYMBOLS, STUNT_SYMBOL } from './mapSymbols';
import { TRAM_COLOR } from './minimap';

/** Zeile der Legende: Eintrag (mit `key` anklickbar) oder Überschrift einer Gruppe. */
export type LegendEntry = { color: string; label: string; key?: string; glyph?: string; stadt?: boolean; bonn?: boolean } | { heading: string };

const CIVIC_NAMES = { hospital: 'Krankenhaus', prison: 'Gefängnis', school: 'Schule', military: 'Militär', airport: 'Flughafen', fire: 'Feuerwache', ems: 'Rettungswache', fbi: 'FBI-Hauptquartier' };

export const LEGENDE: readonly LegendEntry[] = [
  { heading: 'Läden' },
  { color: '#ff9d2e', label: 'Burger-Bude / Imbiss', glyph: 'E', key: 'food' }, { color: '#ff5a4a', label: 'Waffen & Schutz', glyph: 'W', key: 'gun', stadt: true }, { color: '#3fd0ff', label: 'Werkstatt', glyph: 'K', key: 'garage', stadt: true }, { color: '#e07b1a', label: 'Tankstelle', glyph: 'T', key: 'kiosk', stadt: true }, { color: '#ff6bd5', label: 'Autohaus', glyph: 'A', key: 'dealer', stadt: true }, { color: '#e8c64a', label: 'Juwelier', glyph: 'J', key: 'jewelry' }, { color: '#a8324a', label: 'Friseur', glyph: '✂', key: 'barber' }, { color: '#2e9e5b', label: 'Bank / Geldautomat', glyph: '€', key: 'bank' }, { color: '#3fa34d', label: 'Markt', key: 'market', stadt: true }, { color: '#b57edc', label: 'Hotel', glyph: 'H', key: 'hotel' }, { color: '#e8c64a', label: 'Immobilienmakler', glyph: 'I', key: 'realtor', stadt: true },
  { heading: 'Gebäude' },
  { color: '#2a6bff', label: 'Polizeiwache', glyph: 'P', key: 'police' }, ...(['hospital', 'prison', 'school', 'military', 'airport', 'fire', 'ems', 'fbi'] as const).map((k) => ({ color: STATION_SYMBOLS[k].color, label: CIVIC_NAMES[k], glyph: STATION_SYMBOLS[k].glyph, key: 'civic', stadt: k !== 'hospital' })), { color: SIGHT_SYMBOL.color, label: 'Wahrzeichen', stadt: true, glyph: SIGHT_SYMBOL.glyph, key: 'civic' }, { color: '#3ddc84', label: 'Immobilien', key: 'home' }, { color: SHOP_COLORS.house, label: 'Wohnhaus (begehbar)', key: 'house', stadt: true }, { color: SHOP_COLORS.office, label: 'Büro (begehbar)', key: 'office', stadt: true }, { color: SHOP_COLORS.kinder, label: 'Kindergarten', key: 'kinder', stadt: true },
  { heading: 'Verkehr' },
  { color: '#6fa8ff', label: 'Parkplatz / Parkhaus (PH)', glyph: 'PH', key: 'parking', stadt: true }, { color: BUS_COLOR, label: 'Bushaltestelle', key: 'bus' }, { color: TRAM_COLOR, label: 'Straßenbahn', key: 'tram', stadt: true }, { color: '#5a63c8', label: 'Bahnhof / Zug', glyph: 'B', key: 'rail', stadt: true }, { color: '#1f9e6a', label: 'Ringbahn (Hochbahn)', key: 'rail', stadt: true }, { color: '#e08a1e', label: 'Ringbahn zum Hbf', key: 'rail', stadt: true }, { color: SCRAP_SYMBOL.color, label: 'Schrottplatz', glyph: SCRAP_SYMBOL.glyph, key: 'scrap', stadt: true }, { color: '#4cff8a', label: 'Deine Fahrzeuge', key: 'owned' }, { color: '#ffffff', label: 'Autoankauf (Ring)', stadt: true },
  { color: '#4cae2b', label: 'Bahn (Ringfarbe: Linie)', key: 'rail', bonn: true },
  { heading: 'Ziele' },
  { color: '#b06bff', label: 'Geschichte' }, { color: '#2fe0c0', label: 'Nebenauftrag' }, { color: '#4a8cff', label: 'FBI-Auftrag', stadt: true }, { color: '#ffd21f', label: 'Mission' }, { color: '#ff9f1a', label: 'Taxi' }, { color: STUNT_SYMBOL.color, label: 'Stunt-Rampe (grau: geschafft)', glyph: STUNT_SYMBOL.glyph, key: 'stunt', stadt: true }, { color: '#3a7bff', label: 'Polizei (blinkt: Fahndung)' }, { color: '#ffffff', label: 'Markierung' },
];
