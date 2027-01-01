import { CHUNK_SIZE } from './dims';
import {
  airportDist, fieldDist, baseDist, distToCity, highwayDist, isCityChunk, PIER_X, PIER_Z, riverCenter, roadDistance, SEA_LEVEL,
  terrainHeight, TUNNEL_X, TUNNEL_Z,
} from './terrain';

/**
 * Stunt-Rampen im Umland: Keile, die zum hohen Ende ansteigen und dort steil abbrechen. Wer schnell genug darüber
 * fährt, hebt ab (Flugphase in `vehicles/vehicle.ts`). Lage fest und deterministisch (kein Zufallsstrom der Stadt):
 * je Richtung ein Fächer von Suchstrahlen ab dem Stadtrand; die erste Stelle mit ebener Rampe und freier Landezone gilt.
 */
export interface Ramp {
  id: number;
  /** Mitte der Rampe und Fahrtrichtung zum hohen Ende (heading wie bei Fahrzeugen: sin → x, cos → z). */
  x: number; z: number; heading: number;
  /** Geländehöhe unter der Rampe. */
  base: number;
  /** Weite, ab der der Sprung als geschafft gilt. */
  goal: number;
}

/** Rampen der alten Karte; so viele zählen für den Gesamtfortschritt, die Bonner kommen dazu. */
export const RAMP_COUNT = 20;
/** Suchrichtungen rund um die Stadt; nicht jede liefert eine passende Stelle. */
const DIRECTIONS = 24;
/** Länge, Höhe am Absprung, halbe Breite (Meter). */
export const RAMP_LEN = 14, RAMP_H = 3.2, RAMP_HALF_W = 3;
/** Landezone hinter dem Absprung: Länge und halbe Breite; dort stehen keine Bäume oder Felsen. */
export const LAND_LEN = 70, LAND_HALF_W = 9;
/** Anlauf vor der Rampe, ebenfalls frei. */
export const RUN_LEN = 40;

/** Abstand zu allem, worauf gefahren oder gebaut wird (Landstraßen, Autobahn, Stützpunkt, Flughafen). */
const clearance = (x: number, z: number) => Math.min(roadDistance(x, z), highwayDist(x, z) - 11, baseDist(x, z), airportDist(x, z), fieldDist(x, z));

/** Prüft eine mögliche Rampe: ebene Grundfläche, Landezone über dem Meer und frei von Straßen und Bauten. */
function fits(x: number, z: number, heading: number): number | null {
  const s = Math.sin(heading), c = Math.cos(heading);
  const at = (along: number, side: number) => [x + s * along - c * side, z + c * along + s * side] as const;
  const base = terrainHeight(x, z);
  if (base < SEA_LEVEL + 1) return null;
  for (const a of [-RAMP_LEN / 2, 0, RAMP_LEN / 2]) for (const w of [-RAMP_HALF_W, RAMP_HALF_W]) {
    const [px, pz] = at(a, w);
    if (Math.abs(terrainHeight(px, pz) - base) > 0.35) return null;
  }
  for (let a = -RAMP_LEN / 2 - RUN_LEN; a <= RAMP_LEN / 2 + LAND_LEN; a += 10) for (const w of [-LAND_HALF_W, 0, LAND_HALF_W]) {
    const [px, pz] = at(a, w);
    const h = terrainHeight(px, pz);
    if (h < SEA_LEVEL + 0.6 || Math.abs(h - base) > (a < 0 ? 1.2 : 3) || clearance(px, pz) < 14) return null;
    if (isCityChunk(Math.floor(px / CHUNK_SIZE), Math.floor(pz / CHUNK_SIZE))) return null;
    if (Math.abs(px - riverCenter(pz)) < 45 && pz < -900) return null; // Fluss im Norden
    if (Math.hypot(px - PIER_X, pz - PIER_Z) < 120 || Math.hypot(px - TUNNEL_X, pz - TUNNEL_Z) < 140) return null;
  }
  return base;
}

function place(): Ramp[] {
  const out: Ramp[] = [];
  for (let k = 0; k < DIRECTIONS && out.length < RAMP_COUNT; k++) {
    const a0 = (k / DIRECTIONS) * Math.PI * 2 + 0.11;
    search: for (let tries = 0; tries < 10; tries++) {
      const a = a0 + ((tries % 5) - 2) * 0.05;
      const dx = Math.cos(a), dz = Math.sin(a);
      // vom Ursprung nach außen bis zum Stadtrand, dann Kandidaten in 20-m-Schritten
      let r = 400;
      while (distToCity(dx * r, dz * r) === 0 && r < 4000) r += 40;
      for (let d = r + 60 + Math.floor(tries / 5) * 7; d < r + 900; d += 20) {
        const x = dx * d, z = dz * d;
        for (const turn of [Math.PI / 2, -Math.PI / 2, 0]) { // quer zum Strahl (am Stadtrand entlang), sonst nach außen
          const heading = Math.atan2(dx, dz) + turn;
          const base = fits(x, z, heading);
          if (base === null || out.some((o) => Math.hypot(o.x - x, o.z - z) < 160)) continue;
          out.push({ id: out.length, x, z, heading, base, goal: 24 });
          break search;
        }
      }
    }
  }
  return out;
}

/** Rampen auf freien Wiesen und Feldern in Bonn: x, z, Richtung, Bodenhöhe. Gemessen an den Kacheln (`ramps.test.ts` prüft Gefälle, Häuser, Bäume und Straßen), die Nummern schließen an die der alten Karte an. */
const BONN_RAMPEN: readonly (readonly [number, number, number, number])[] = [
  [-6665, 2666, 4.712, 7.74], [-7223, 1116, 4.712, 12.05], // Rheinaue, beide Ufer
  [-7781, -3503, 3.142, 11.46], [-12338, 186, 3.534, 23.62], [-14415, -2821, 5.498, 10.38], // Geislar, Endenich, Grünzug Nord
  [-13361, 4836, 5.105, 114.85], [-10602, 5642, 4.712, 130.39], [-5797, -186, 5.105, 101.54], // Brüser Berg, Röttgen, Küdinghoven
];

let cache: Ramp[] | null = null;
/** Alle Rampen (einmal berechnet); die Nummer ist die Stelle in der Liste. */
export function ramps(): readonly Ramp[] { return cache ??= [...place(), ...BONN_RAMPEN.map(([x, z, heading, base], i) => ({ id: RAMP_COUNT + i, x, z, heading, base, goal: 24 }))]; }

/** Rampe an (x, z) und der Anteil entlang der Rampe (0 Anfang, 1 Absprung), sonst null. */
export function rampAt(x: number, z: number): { ramp: Ramp; t: number } | null {
  for (const r of ramps()) {
    const dx = x - r.x, dz = z - r.z;
    if (dx * dx + dz * dz > 100) continue;
    const s = Math.sin(r.heading), c = Math.cos(r.heading);
    const along = dx * s + dz * c, side = -dx * c + dz * s;
    if (Math.abs(side) > RAMP_HALF_W || Math.abs(along) > RAMP_LEN / 2) continue;
    return { ramp: r, t: along / RAMP_LEN + 0.5 };
  }
  return null;
}

/** Höhe der Rampenoberfläche über ihrem Fuß an (x, z), 0 außerhalb. */
export function rampLift(x: number, z: number): number {
  const h = rampAt(x, z);
  return h ? h.t * RAMP_H : 0;
}

/** Liegt (x, z) im Freiraum einer Rampe (Anlauf, Rampe, Landezone)? Dort entfernt `fillWild` Bäume, Felsen und Kleinkram. */
export function inRampZone(x: number, z: number): boolean {
  for (const r of ramps()) {
    const dx = x - r.x, dz = z - r.z;
    if (dx * dx + dz * dz > 120 * 120) continue;
    const s = Math.sin(r.heading), c = Math.cos(r.heading);
    const along = dx * s + dz * c, side = -dx * c + dz * s;
    if (Math.abs(side) <= LAND_HALF_W + 2 && along >= -RAMP_LEN / 2 - RUN_LEN && along <= RAMP_LEN / 2 + LAND_LEN) return true;
  }
  return false;
}
