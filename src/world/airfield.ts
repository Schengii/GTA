import type { PlaneVariant } from '../vehicles/aircraft';
import { FIELD_HELIPADS } from './siteLayout';

/**
 * Stadtflughafen im Westen (Wunsch 2026-12-09, ausgebaut 2026-12-10): ummauertes Gelände mit zwei Startbahnen, Rollwegen,
 * zwei Vorfeldern, Terminal, Tower, Hallen, Feuerwache, Tanklager und Parkplatz. Beide Bahnen laufen in Ost-West-Richtung.
 * Detailmodelle (Masten, Fahrzeuge, abgestellte Maschinen) baut siteDecor.ts aus den Listen in siteLayout.ts.
 */
export const FIELD_RUNWAY = { z: -130, x0: -1400, x1: -1100, w: 18 };
export const FIELD_RUNWAY2 = { z: -228, x0: -1405, x1: -1090, w: 22 };
export const FIELD_HELIPAD = FIELD_HELIPADS[0];
/** Anlaufpunkt für Navi und Taxi: vor dem Terminal. */
export const FIELD_DOOR = { x: -1215, z: 11 };
/** Rollwege und Vorfelder als Rechtecke (Mitte, Breite in x, Tiefe in z), auch für die Karte. */
export const FIELD_PAVED = [
  { x: -1247.5, z: -180, w: 294, d: 9 }, // Rollweg zwischen den Bahnen
  ...[-1390, -1250, -1105].map((x) => ({ x, z: -178, w: 9, d: 78 })), // Querverbindungen
  { x: -1170, z: -116, w: 9, d: 10 }, { x: -1300, z: -116, w: 9, d: 10 }, // Zufahrten zum Südvorfeld
  { x: -1219, z: -70, w: 182, d: 84 }, // Südvorfeld
  { x: -1310, z: -256, w: 160, d: 28 }, // Nordvorfeld
];
/** Flugfähige Maschinen des Stadtflughafens (Höhe `fieldY()`). */
export const FIELD_FLYABLES: { kind: 'plane' | 'heli'; name: string; x: number; z: number; heading: number; color: number; jet?: boolean; variant?: PlaneVariant; scale?: number }[] = [
  { kind: 'plane', name: 'Sportflugzeug', variant: 'low', x: -1385, z: -127, heading: Math.PI / 2, color: 0x2f8fd0, scale: 0.75 },
  { kind: 'plane', name: 'Ultraleichtflugzeug', variant: 'ultra', x: -1215, z: -85, heading: Math.PI / 2, color: 0xe8b100, scale: 0.6 },
  { kind: 'heli', name: 'Stadt-Hubschrauber', x: FIELD_HELIPAD.x, z: FIELD_HELIPAD.z, heading: 0, color: 0xd04a2f },
  { kind: 'plane', name: 'Stadt-Jet', x: -1385, z: -228, heading: Math.PI / 2, color: 0x1f5fbf, jet: true, scale: 1 },
  { kind: 'plane', name: 'Pendlerflugzeug', x: -1282, z: -85, heading: Math.PI / 2, color: 0xf2f2f2, scale: 0.9 },
  { kind: 'plane', name: 'Kunstflieger', variant: 'biplane', x: -1248, z: -85, heading: Math.PI / 2, color: 0xd9261c, scale: 0.65 },
  { kind: 'plane', name: 'Schulflugzeug', variant: 'low', x: -1268, z: -256, heading: Math.PI / 2, color: 0x2f9e5a, scale: 0.65 },
  { kind: 'heli', name: 'Presse-Hubschrauber', x: FIELD_HELIPADS[1].x, z: FIELD_HELIPADS[1].z, heading: 0, color: 0x3a4a9a },
];
