import * as THREE from 'three';
import { CELL, groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { isCityChunk } from '../world/terrain';
import { ROAD_WIDTH, canLeave, segmentFrom } from '../world/network';
import { DIRS, intersectionCenter } from './trafficAI';
import { decorGroup, putBake, putBarrier, putCone, putSign, type DecorBox, type PutBox, type PutLabel } from '../npc/roadblockDecor';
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
  const o = intersectionCenter(0, 0), i = Math.round((x - o.x) / CELL) + 0, j = Math.round((z - o.z) / CELL) + 0, c = intersectionCenter(i, j);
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


/** Erste Abbiegung der Umleitung, gesehen aus der Fahrtrichtung in die Sperre: links, rechts, geradeaus. */
export type DetourTurn = 'l' | 'r' | 's';
export function turnOf(from: { dx: number; dz: number }, to: { dx: number; dz: number }): DetourTurn {
  if (to.dx === from.dx && to.dz === from.dz) return 's';
  return to.dx === from.dz && to.dz === -from.dx ? 'l' : 'r'; // links = (dz, -dx) wie `left` in trafficAI.ts
}
/** Abstand (m) der Schilder „Unfall“ und „Umleitung“ vor der Kreuzung, hinter der gesperrt ist. */
export const ACCIDENT_SIGN_BACK = 42, DETOUR_SIGN_BACK = 18;

/**
 * Kästen (Gitter = `gate` mit Tafeln `gateLabels`, Rest = `fixed`, Masten der Schilder auf den Zuläufen = `approach`) und Schilder einer Zufahrt;
 * y = Höhe über dem Boden plus `ground`. Auf jedem Zulauf zur Kreuzung vor der Sperre steht „Unfall“, auf dem geradeaus
 * hineinführenden dazu „Umleitung“ mit der ersten Abbiegung (`turn`, ohne Angabe nach rechts).
 */
export function closureDecorSpecs(s: ClosureSpot, ground: (x: number, z: number) => number = () => 0, turn: DetourTurn | null = null): { gate: DecorBox[]; gateLabels: Label[]; fixed: DecorBox[]; approach: DecorBox[]; labels: Label[] } {
  const gate: DecorBox[] = [], fixed: DecorBox[] = [], approach: DecorBox[] = [], labels: Label[] = [], gateLabels: Label[] = [];
  const acrossX = s.dz !== 0; // Straße läuft in z: quer dazu ist x
  const boxes = (out: DecorBox[]): PutBox => (along, across, y, len, thick, h, color, glow = false, shape, fine) => {
    const p = closurePoint(s, along, across);
    out.push({ x: p.x, y: ground(p.x, p.z) + y, z: p.z, w: acrossX ? len : thick, h, d: acrossX ? thick : len, color, glow, shape, fine, ...((shape === 'bake' || fine) && { ry: acrossX ? 0 : Math.PI / 2 }) });
  };
  const faceRy = Math.atan2(-s.dx, -s.dz); // dem Verkehr zugewandt
  const tafeln = (out: Label[]): PutLabel => (along, across, y, w, h, style, text, back) => { const p = closurePoint(s, along, across); out.push({ x: p.x, y: ground(p.x, p.z) + y, z: p.z, ry: faceRy + (back ? Math.PI : 0), w, h, text, style }); };
  const F = boxes(fixed), A = boxes(approach), L = tafeln(labels);
  // Absperrgitter über der Einfahrtspur (Mittellinie bis kurz vor den Bordstein), in Stücken von rund 2,8 m
  const from = 0.5, to = s.hw - 0.4, pieces = Math.max(1, Math.round((to - from) / 2.8)), len = (to - from) / pieces;
  for (let k = 0; k < pieces; k++) putBarrier(boxes(gate), tafeln(gateLabels), 0, from + len * (k + 0.5), len - 0.04);
  // Baken und Leitkegel auf der Mittellinie hinter dem Gitter trennen Ein- und Ausfahrt (nie auf der Kreuzung)
  for (let along = 2, k = 0; along <= Math.min(14, s.room - 1); along += 4, k++) if (k % 2) putCone(F, along, 0); else putBake(F, along, 0);
  putSign(F, L, -1, s.hw + 0.6, 2.5, 0.85, 'closed', ''); // am rechten Rand
  if (s.wild) { // Landstraße: Warnschild „Unfall“ weit vor der Sperre, „Umleitung“ näher dran (Pfeil nach rechts, dort biegt der Verkehr ab)
    for (const [back, style, text] of [[-ACCIDENT_SIGN_BACK * 2, 'accident', ''], [-DETOUR_SIGN_BACK * 1.5, 'detour', 'r']] as const) {
      putSign(A, L, back, s.hw + 0.6, 2.7, 1.2, style, text);
    }
    return { gate, gateLabels, fixed, approach, labels };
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
      const z0 = { x: c.x, z: c.z, dx: a.dx, dz: a.dz };
      const box: PutBox = (along, across, y, len, thick, h, color, _glow, shape) => { const p = closurePoint(z0, along, across); approach.push({ x: p.x, y: ground(p.x, p.z) + y, z: p.z, w: a.dz ? len : thick, h, d: a.dz ? thick : len, color, shape }); };
      const label: PutLabel = (along, across, y, w, h, st, t) => { const p = closurePoint(z0, along, across); labels.push({ x: p.x, y: ground(p.x, p.z) + y, z: p.z, ry, w, h, text: t, style: st }); };
      putSign(box, label, -back, side, 2.7, 1.2, style, text);
    };
    put(ACCIDENT_SIGN_BACK, 'accident', '');
    if (a.dx === s.dx && a.dz === s.dz) put(DETOUR_SIGN_BACK, 'detour', turn ?? 'r');
  }
  return { gate, gateLabels, fixed, approach, labels };
}

/**
 * Gitter aufschwenken (k = 0 zu, 1 offen): dreht um das Ende am Bordstein in den gesperrten Teil hinein. Gibt Platz und Blick des
 * Polizisten, der es am anderen Ende führt und danach auf dem Gehweg steht.
 */
export function swingGate(s: ClosureSpot, gate: THREE.Object3D, k: number): { x: number; z: number; heading: number } {
  const P = closurePoint(s, 0, s.hw - 0.4), shut = Math.atan2(s.dz, -s.dx), turn = Math.atan2(s.dx, s.dz) - shut, a = Math.atan2(Math.sin(turn), Math.cos(turn)) * k * 0.97;
  const c = Math.cos(a), n = Math.sin(a);
  gate.rotation.y = a; gate.position.set(P.x - (P.x * c + P.z * n), 0, P.z - (-P.x * n + P.z * c));
  const dir = shut + a, ahead = dir + Math.sign(turn && Math.sin(turn)) * Math.PI / 2, r = s.hw - 1.4;
  return { x: P.x + Math.sin(dir) * r + Math.sin(ahead) * 0.75, z: P.z + Math.cos(dir) * r + Math.cos(ahead) * 0.75, heading: ahead + Math.PI };
}

/** Meshes einer Zufahrt: `group` (alles) und `gate` (Gitter, schwenkt für Einsatzwagen auf, `swingGate`). */
export function buildClosure(s: ClosureSpot, turn: DetourTurn | null = null): { group: THREE.Group; gate: THREE.Group } {
  const { gate, gateLabels, fixed, approach, labels } = closureDecorSpecs(s, (x, z) => groundHeight(x, z), turn);
  const group = decorGroup({ boxes: [...fixed, ...approach], labels }), g = decorGroup({ boxes: gate, labels: gateLabels });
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
