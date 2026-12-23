import type { PlaneVariant } from '../vehicles/aircraft';
import { AIRPORT } from './terrain';

/** Landebahn (Ost-West): Mittellinie z, Anfang (Schwelle West) und Ende (Ost), Breite. */
export const RUNWAY = { z: -400, x0: 1935, x1: 2600, w: 26 };
export const TAXI_Z = -440;
/** Vor dem Terminal-Eingang (Ziel für Navi und Taxi). */
export const AIRPORT_DOOR = { x: 2155, z: -566 };
export const AIRPORT_CENTER = { x: (AIRPORT.x0 + AIRPORT.x1) / 2, z: (AIRPORT.z0 + AIRPORT.z1) / 2 };
/** Hubschrauberlandeplätze. */
export const HELIPADS = [{ x: 2252, z: -495 }, { x: 2252, z: -525 }, { x: 2262, z: -548 }];

/** Flugfähige Maschinen (Abstellplätze, Heading nach Osten = π/2): Propellermaschine am Bahnanfang, Kleinjet am Rollweg, Hubschrauber am zweiten Landeplatz. */
export const FLYABLES: { kind: 'plane' | 'heli'; name: string; x: number; z: number; heading: number; color: number; jet?: boolean; variant?: PlaneVariant; scale?: number; speed?: number }[] = [
  { kind: 'plane', name: 'Propellermaschine', x: 1975, z: -402, heading: Math.PI / 2, color: 0xe0a21f, scale: 0.75 },
  { kind: 'plane', name: 'Kleinjet', x: 2030, z: -470, heading: Math.PI / 2, color: 0x7a2fbf, jet: true, scale: 1.0 },
  { kind: 'heli', name: 'Hubschrauber', x: HELIPADS[1].x, z: HELIPADS[1].z, heading: 0, color: 0xe8e8f0 },
  { kind: 'plane', name: 'Reiseflugzeug', x: 2010, z: -505, heading: Math.PI / 2, color: 0xf2f2f2, scale: 1.0 },
  { kind: 'plane', name: 'Business-Jet', x: 2025, z: -535, heading: Math.PI / 2, color: 0xdfe3e8, jet: true, scale: 1.2, speed: 1.15 },
  { kind: 'plane', name: 'Kunstflugmaschine', variant: 'biplane', x: 1975, z: -427, heading: Math.PI / 2, color: 0xd9261c, scale: 0.7, speed: 1.2 },
  { kind: 'heli', name: 'Rettungshubschrauber', x: HELIPADS[0].x, z: HELIPADS[0].z, heading: 0, color: 0xe0401c },
  { kind: 'heli', name: 'Polizeihubschrauber', x: HELIPADS[2].x, z: HELIPADS[2].z, heading: 0, color: 0x1b2a4a },
];
