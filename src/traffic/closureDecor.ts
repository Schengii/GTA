import * as THREE from 'three';
import { CELL, groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { isCityChunk } from '../world/terrain';
import { ROAD_WIDTH, canLeave, segmentFrom } from '../world/network';
import { DIRS, intersectionCenter } from './trafficAI';
import { decorGroup, type DecorBox } from '../npc/roadblockDecor';
import type { Label } from '../render/labels';

/*
 * Vollsperrung einer Großschadenslage (`majorIncident.ts`): Gesperrt wird der Straßenabschnitt, auf dem ein Wrack liegt (bzw. die
 * Kreuzung, wenn es dort liegt), nicht ein Kreis um die Lage. An jeder Einfahrt in einen gesperrten Teil steht kurz hinter der
 * Kreuzung ein Absperrgitter über der Einfahrtspur (öffnet sich für Einsatzwagen), Leitkegel auf der Mittellinie, Schilder
 * „Einfahrt verboten“ und „Umleitung“, ein Polizist und auf Hauptstraßen ein Streifenwagen am Fahrbahnrand. Die Ausfahrtspur
 * bleibt frei. Lage und Aufbau sind reine Daten (testbar), `buildClosure` macht daraus Meshes.
 */

/** Gesperrter Teil: Abschnitt von Kreuzung (i, j) in +x bzw. +z bis zur nächsten, oder die Kreuzung (i, j) selbst. */
export type ClosedPiece = { kind: 'seg'; i: number; j: number; ax: 'x' | 'z' } | { kind: 'node'; i: number; j: number };
export const pieceKey = (p: ClosedPiece) => (p.kind === 'node' ? `n${p.i},${p.j}` : `${p.ax}${p.i},${p.j}`);

/** Halbe Breite der Kreuzungsfläche; so weit (m) neben der Straßenmitte zählt ein Wrack noch zur Straße (Fahrbahn und Gehweg). */
export const NODE_HALF = 7, ROAD_REACH = 11;

/** Gesperrter Teil, auf dem (x, z) liegt, oder null (im Block, außerhalb der Stadt, keine Straße). */
export function closedPieceAt(x: number, z: number): ClosedPiece | null {
  if (!isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) return null;
  const o = intersectionCenter(0, 0), i = Math.round((x - o.x) / CELL), j = Math.round((z - o.z) / CELL), c = intersectionCenter(i, j);
  const dx = x - c.x, dz = z - c.z;
  if (Math.abs(dx) <= NODE_HALF && Math.abs(dz) <= NODE_HALF) return { kind: 'node', i, j };
  let p: ClosedPiece | null = null;
  if (Math.abs(dz) <= ROAD_REACH && Math.abs(dz) <= Math.abs(dx)) p = { kind: 'seg', i: dx > 0 ? i : i - 1, j, ax: 'x' };
  else if (Math.abs(dx) <= ROAD_REACH) p = { kind: 'seg', i, j: dz > 0 ? j : j - 1, ax: 'z' };
  if (p && p.kind === 'seg' && segmentFrom(p.i, p.j, p.ax === 'x' ? 1 : 0, p.ax === 'z' ? 1 : 0).type === 'closed') return null; // keine Straße
  return p;
}

/** Liegt (x, z) auf dem gesperrten Teil (Fahrbahn; beim Abschnitt ohne die Kreuzungen an den Enden)? */
export function inPiece(p: ClosedPiece, x: number, z: number): boolean {
  const c = intersectionCenter(p.i, p.j), dx = x - c.x, dz = z - c.z;
  if (p.kind === 'node') return Math.abs(dx) <= NODE_HALF + 0.5 && Math.abs(dz) <= NODE_HALF + 0.5;
  const along = p.ax === 'x' ? dx : dz, across = p.ax === 'x' ? dz : dx;
  return along > NODE_HALF && along < CELL - NODE_HALF && Math.abs(across) <= NODE_HALF + 0.5;
}

/** Strecken eines gesperrten Teils für die Karten: beim Abschnitt längs zwischen den Kreuzungen, bei der Kreuzung ein Kreuz. */
export function pieceLines(p: ClosedPiece): { x0: number; z0: number; x1: number; z1: number }[] {
  const c = intersectionCenter(p.i, p.j), h = NODE_HALF;
  if (p.kind === 'node') return [{ x0: c.x - h, z0: c.z, x1: c.x + h, z1: c.z }, { x0: c.x, z0: c.z - h, x1: c.x, z1: c.z + h }];
  return [p.ax === 'x' ? { x0: c.x + h, z0: c.z, x1: c.x + CELL - h, z1: c.z } : { x0: c.x, z0: c.z + h, x1: c.x, z1: c.z + CELL - h }];
}

/** Zufahrt: Gitter quer über die Einfahrtspur bei (x, z), Fahrtrichtung (dx, dz) in den gesperrten Teil, von Kreuzung (i, j) aus. */
export interface ClosureSpot { x: number; z: number; dx: number; dz: number; /** halbe Fahrbahnbreite */ hw: number; i: number; j: number; /** Platz (m) hinter dem Gitter bis zur nächsten Kreuzung bzw. bis zur gesperrten Kreuzung */ room: number; /** Zufahrt an einer gesperrten Landstraße oder Autobahn (`wildClosure.ts`): keine Kreuzung dahinter, Schilder stehen an der Strecke. */ wild?: boolean }
/** Gitter so weit (m) von der Mitte der Kreuzung, hinter der der gesperrte Abschnitt beginnt (gleich hinter dem Fußgängerüberweg). */
export const CLOSURE_BACK = 10;
/** Streifenwagen nur auf Straßen, die breit genug sind (Hauptstraßen), und nur, wenn hinter dem Gitter Platz ist. */
export const CLOSURE_CAR_MIN_HW = 6, CLOSURE_CAR_ROOM = 14;

/** Einfahrten in die gesperrten Teile (je Richtung nur, wo der Verkehr hineinfahren darf; doppelte nur einmal). */
export function closureSpots(pieces: Iterable<ClosedPiece>): ClosureSpot[] {
  const out = new Map<string, ClosureSpot>();
  const add = (i: number, j: number, e: { dx: number; dz: number }, at: number, room: number) => {
    if (!canLeave(i, j, e.dx, e.dz)) return;
    const type = segmentFrom(i, j, e.dx, e.dz).type;
    if (type === 'deadend' || type === 'closed') return;
    const c = intersectionCenter(i, j), x = c.x + e.dx * at, z = c.z + e.dz * at;
    if (!isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) return;
    const key = `${i},${j},${e.dx},${e.dz},${at}`;
    if (!out.has(key)) out.set(key, { x, z, dx: e.dx, dz: e.dz, hw: ROAD_WIDTH[type] / 2, i, j, room });
  };
  for (const p of pieces) {
    if (p.kind === 'node') { // Kreuzung gesperrt: auf jedem Zulauf kurz davor
      for (const e of DIRS) add(p.i - e.dx, p.j - e.dz, e, CELL - CLOSURE_BACK, CLOSURE_BACK - NODE_HALF);
    } else { // Abschnitt gesperrt: an beiden Enden gleich hinter der Kreuzung
      const e = p.ax === 'x' ? { dx: 1, dz: 0 } : { dx: 0, dz: 1 };
      const room = CELL - 2 * CLOSURE_BACK;
      add(p.i, p.j, e, CLOSURE_BACK, room);
      add(p.i + e.dx, p.j + e.dz, { dx: -e.dx, dz: -e.dz }, CLOSURE_BACK, room);
    }
  }
  return [...out.values()];
}

/** Schlüssel einer Zufahrt (zum Abgleich, wenn sich die gesperrten Teile ändern). */
export const spotKey = (s: ClosureSpot) => `${s.i},${s.j},${s.dx},${s.dz},${Math.round(s.x)},${Math.round(s.z)}`;

/** Punkt in Straßenkoordinaten: `along` in Fahrtrichtung, `across` nach rechts (Einfahrtspur positiv). */
export function closurePoint(s: Pick<ClosureSpot, 'x' | 'z' | 'dx' | 'dz'>, along: number, across: number) {
  return { x: s.x + s.dx * along - s.dz * across, z: s.z + s.dz * along + s.dx * across };
}

/** Lage von Streifenwagen (auf Hauptstraßen) und Polizist an der Zufahrt. */
export function closureCrew(s: ClosureSpot) {
  const heading = Math.atan2(s.dx, s.dz);
  return {
    car: (s.wild || s.hw >= CLOSURE_CAR_MIN_HW) && s.room >= CLOSURE_CAR_ROOM ? { ...closurePoint(s, 9, s.hw - 1.15), heading } : null,
    officer: { ...closurePoint(s, 1.4, 0.9), heading: heading + Math.PI }, // schaut dem Verkehr entgegen
  };
}

const RED = 0xc4281c, WHITE = 0xf4f0e4, ORANGE = 0xe5671c, GREY = 0x6a7077, AMBER = 0xffa21f;

/** Erste Abbiegung der Umleitung, gesehen aus der Fahrtrichtung in die Sperre: links, rechts, geradeaus. */
export type DetourTurn = 'l' | 'r' | 's';
export function turnOf(from: { dx: number; dz: number }, to: { dx: number; dz: number }): DetourTurn {
  if (to.dx === from.dx && to.dz === from.dz) return 's';
  return to.dx === from.dz && to.dz === -from.dx ? 'l' : 'r'; // links = (dz, -dx) wie `left` in trafficAI.ts
}
/** Abstand (m) der Schilder „Unfall“ und „Umleitung“ vor der Kreuzung, hinter der gesperrt ist. */
export const ACCIDENT_SIGN_BACK = 42, DETOUR_SIGN_BACK = 18;

/**
 * Kästen (Gitter = `gate`, Rest = `fixed`, Masten der Schilder auf den Zuläufen = `approach`) und Schilder einer Zufahrt;
 * y = Höhe über dem Boden plus `ground`. Auf jedem Zulauf zur Kreuzung vor der Sperre steht „Unfall“, auf dem geradeaus
 * hineinführenden dazu „Umleitung“ mit der ersten Abbiegung (`turn`, ohne Angabe nach rechts).
 */
export function closureDecorSpecs(s: ClosureSpot, ground: (x: number, z: number) => number = () => 0, turn: DetourTurn | null = null): { gate: DecorBox[]; fixed: DecorBox[]; approach: DecorBox[]; labels: Label[] } {
  const gate: DecorBox[] = [], fixed: DecorBox[] = [], approach: DecorBox[] = [], labels: Label[] = [];
  const acrossX = s.dz !== 0; // Straße läuft in z: quer dazu ist x
  const B = (out: DecorBox[], along: number, across: number, y: number, len: number, thick: number, h: number, color: number, glow = false, shape?: DecorBox['shape']) => {
    const p = closurePoint(s, along, across);
    out.push({ x: p.x, y: ground(p.x, p.z) + y, z: p.z, w: acrossX ? len : thick, h, d: acrossX ? thick : len, color, glow, shape });
  };
  // Absperrgitter über der Einfahrtspur (Mittellinie bis kurz vor den Bordstein), in Stücken von rund 2,8 m
  const from = 0.5, to = s.hw - 0.4, pieces = Math.max(1, Math.round((to - from) / 2.8)), len = (to - from) / pieces;
  for (let k = 0; k < pieces; k++) {
    const c = from + len * (k + 0.5), slices = Math.max(2, Math.round(len / 0.56)), w = len / slices;
    for (let m = 0; m < slices; m++) {
      const a = c - len / 2 + w * (m + 0.5), alt = m % 2 === 0;
      B(gate, 0, a, 0.78, w, 0.07, 0.26, alt ? RED : WHITE);
      B(gate, 0, a, 0.46, w, 0.07, 0.26, alt ? WHITE : RED);
    }
    for (const l of [-1, 1]) { B(gate, 0, c + l * (len / 2 - 0.1), 0, 0.08, 0.08, 1.04, GREY, false, 'cyl'); B(gate, 0, c + l * (len / 2 - 0.1), 0, 0.1, 0.55, 0.05, GREY); }
  }
  for (const a of [from + 0.2, to - 0.2]) { B(gate, 0, a, 1.05, 0.22, 0.22, 0.2, AMBER, true, 'cyl'); B(gate, 0, a, 1.04, 0.26, 0.26, 0.03, 0x2a2c30, false, 'cyl'); } // Warnleuchten
  // Leitkegel auf der Mittellinie hinter dem Gitter trennen Ein- und Ausfahrt (nie auf der Kreuzung)
  for (let along = 2; along <= Math.min(14, s.room - 1); along += 4) { B(fixed, along, 0, 0, 0.4, 0.4, 0.7, ORANGE, false, 'cone'); B(fixed, along, 0, 0.34, 0.24, 0.24, 0.12, WHITE, false, 'cone'); B(fixed, along, 0, 0, 0.5, 0.5, 0.04, 0x2a2c30, false, 'cyl'); }
  // Schilder am rechten Rand, dem Verkehr zugewandt
  const faceRy = Math.atan2(-s.dx, -s.dz);
  const sign = (along: number, style: Label['style'], text: string, size: number, poleH: number) => {
    const p = closurePoint(s, along, s.hw + 0.6), gy = ground(p.x, p.z);
    B(fixed, along, s.hw + 0.6, 0, 0.1, 0.1, poleH, GREY, false, 'cyl');
    labels.push({ x: p.x, y: gy + poleH - size / 2 + 0.05, z: p.z, ry: faceRy, w: size, h: size, text, style });
  };
  sign(-1, 'closed', '', 0.9, 2.2);
  if (s.wild) { // Landstraße: Warnschild „Unfall“ weit vor der Sperre, „Umleitung“ näher dran (Pfeil nach rechts, dort biegt der Verkehr ab)
    for (const [back, style, text] of [[-ACCIDENT_SIGN_BACK * 2, 'accident', ''], [-DETOUR_SIGN_BACK * 1.5, 'detour', 'r']] as const) {
      const p = closurePoint(s, back, s.hw + 0.6), gy = ground(p.x, p.z);
      B(approach, back, s.hw + 0.6, 0, 0.1, 0.1, 2.4, GREY, false, 'cyl');
      labels.push({ x: p.x, y: gy + 2.4 - 0.6 + 0.05, z: p.z, ry: faceRy, w: 1.2, h: 1.2, text, style });
    }
    return { gate, fixed, approach, labels };
  }
  // Zuläufe zur Kreuzung (i, j): Warnung vor dem Unfall, auf dem geradeaus führenden die Umleitung
  const c = intersectionCenter(s.i, s.j);
  for (const a of DIRS) {
    if (a.dx === -s.dx && a.dz === -s.dz) continue; // kommt aus der Sperre
    if (!canLeave(s.i - a.dx, s.j - a.dz, a.dx, a.dz)) continue;
    const type = segmentFrom(s.i - a.dx, s.j - a.dz, a.dx, a.dz).type;
    if (type === 'deadend' || type === 'closed') continue;
    const side = ROAD_WIDTH[type] / 2 + 0.6, ry = Math.atan2(-a.dx, -a.dz);
    const put = (back: number, style: Label['style'], text: string) => {
      const x = c.x - a.dx * back - a.dz * side, z = c.z - a.dz * back + a.dx * side, gy = ground(x, z);
      approach.push({ x, y: gy, z, w: 0.1, h: 2.4, d: 0.1, color: GREY, shape: 'cyl' });
      labels.push({ x, y: gy + 2.4 - 0.6 + 0.05, z, ry, w: 1.2, h: 1.2, text, style });
    };
    put(ACCIDENT_SIGN_BACK, 'accident', '');
    if (a.dx === s.dx && a.dz === s.dz) put(DETOUR_SIGN_BACK, 'detour', turn ?? 'r');
  }
  return { gate, fixed, approach, labels };
}

/** Meshes einer Zufahrt: `group` (alles) und `gate` (Gitter, wird für Einsatzwagen ausgeblendet). */
export function buildClosure(s: ClosureSpot, turn: DetourTurn | null = null): { group: THREE.Group; gate: THREE.Group } {
  const { gate, fixed, approach, labels } = closureDecorSpecs(s, (x, z) => groundHeight(x, z), turn);
  const group = decorGroup({ boxes: [...fixed, ...approach], labels }), g = decorGroup({ boxes: gate, labels: [] });
  group.add(g);
  return { group, gate: g };
}

/** Fahrzeug, wie es `gateBusy` braucht. */
export interface GateCar { x: number; z: number; speed: number; aiControlled: boolean; spec: { name: string; style?: string } }
/** So nah (m) am Gitter öffnet es für jedes Fahrzeug, damit es nicht durch einen Wagen ragt. */
export const GATE_TOUCH = 4;
const emergency = (c: GateCar) => c.spec.style === 'police' || c.spec.style === 'ambulance' || c.spec.style === 'fire' || c.spec.name === 'Abschleppwagen';

/**
 * Muss das Gitter geöffnet werden? Für fahrende Einsatzwagen und den Spieler in der Nähe (Einfahrt- oder Ausfahrtspur),
 * nicht für Querverkehr, geparkte oder am Unfallort stehende Wagen; sonst nur für einen Wagen, der direkt im Gitter steht.
 */
export function gateBusy(s: ClosureSpot, cars: readonly GateCar[], reach = 16): boolean {
  const p = closurePoint(s, 0, s.hw / 2);
  return cars.some((c) => {
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    return d < GATE_TOUCH || (d < reach && Math.abs(c.speed) > 0.5 && (!c.aiControlled || emergency(c)));
  });
}
