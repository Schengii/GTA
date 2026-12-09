import { hashCoords } from './rng';
import { isMainLine } from './network';
import { isCityChunk } from './terrain';
import { BLOCK, CELL, CHUNK_SIZE, ROAD } from './dims';
import { TRAM_LINES } from './tramRoute';

/**
 * Überführungen in der Stadt: Eine Hauptstraße steigt auf rund 40 m an, läuft auf einer Brücke über eine Nebenstraße und senkt sich wieder.
 * Die Lage ist rein aus den Koordinaten bestimmt (kein Zufallsstrom), die Höhe liefert `overpassHeight` für groundHeight().
 */
export const OP = { flat: 13, ramp: 38, h: 4.6, half: 7.5 };
export const OP_REACH = OP.flat + OP.ramp;
const ROAD0 = BLOCK + ROAD / 2;

export type OverpassAxis = 'z' | 'x';

/** Hat die Kreuzung (i, j) eine Überführung? 'z' = die Nord-Süd-Hauptstraße steigt über die Querstraße, 'x' = die Ost-West-Hauptstraße. */
/** Liegt die Kreuzung (i, j) auf der Strecke der Straßenbahn (Ost-West-Zeilen j0/j1 zwischen i0 und i1, Nord-Süd-Spalten i0/i1 zwischen j0 und j1)? */
export function onTramRing(i: number, j: number): boolean {
  const { i0, i1, j0, j1 } = TRAM_LINES;
  return ((j === j0 || j === j1) && i >= i0 && i <= i1) || ((i === i0 || i === i1) && j >= j0 && j <= j1);
}

export function overpassAxis(i: number, j: number): OverpassAxis | null {
  if (Math.abs(i) < 2 && Math.abs(j) < 2) return null;
  if (j >= 2 && j <= 6) return null; // Bahnstrecke und Autobahn-Anschluss
  if (onTramRing(i, j)) return null; // die Rampen würden das Rasengleis der Straßenbahn kreuzen (Berliner Allee)
  const cx = ROAD0 + i * CELL, cz = ROAD0 + j * CELL, R = OP_REACH + 8;
  for (const [dx, dz] of [[0, 0], [R, R], [-R, R], [R, -R], [-R, -R]]) if (!isCityChunk(Math.floor((cx + dx) / CHUNK_SIZE), Math.floor((cz + dz) / CHUNK_SIZE))) return null;
  if (isMainLine(i) && !isMainLine(j) && hashCoords(i, j, 1301) % 100 < 13) return 'z';
  if (isMainLine(j) && !isMainLine(i) && hashCoords(i, j, 1302) % 100 < 13) return 'x';
  return null;
}

export const overpassCenter = (i: number, j: number) => ({ x: ROAD0 + i * CELL, z: ROAD0 + j * CELL });

/** Höhe des Brückenprofils im Abstand s längs der Achse (flaches Mittelstück, dann Rampen), -1 außerhalb. */
export function profileAt(s: number): number {
  const a = Math.abs(s);
  if (a <= OP.flat) return OP.h;
  if (a >= OP_REACH) return -1;
  return OP.h * (1 - (a - OP.flat) / OP.ramp);
}

/** Fahrbahnhöhe einer Überführung an (x, z), oder -1. Schnelle Ablehnung für Punkte abseits der Hauptstraßen. */
export function overpassHeight(x: number, z: number): number {
  const ci = Math.round((x - ROAD0) / CELL), cj = Math.round((z - ROAD0) / CELL);
  const lx = x - (ROAD0 + ci * CELL), lz = z - (ROAD0 + cj * CELL);
  if (Math.abs(lx) < OP.half && isMainLine(ci)) { // Nord-Süd-Hauptstraße
    const j0 = Math.floor((z - ROAD0) / CELL);
    for (let j = j0; j <= j0 + 1; j++) {
      if (overpassAxis(ci, j) !== 'z') continue;
      const h = profileAt(z - (ROAD0 + j * CELL));
      if (h >= 0) return h;
    }
  }
  if (Math.abs(lz) < OP.half && isMainLine(cj)) { // Ost-West-Hauptstraße
    const i0 = Math.floor((x - ROAD0) / CELL);
    for (let i = i0; i <= i0 + 1; i++) {
      if (overpassAxis(i, cj) !== 'x') continue;
      const h = profileAt(x - (ROAD0 + i * CELL));
      if (h >= 0) return h;
    }
  }
  return -1;
}
