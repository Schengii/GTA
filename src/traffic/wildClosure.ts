/**
 * Vollsperrung auf Landstraßen und der Autobahn (rein): Liegen im Umland mehrere Wracks auf derselben Straße (Massenkarambolage) oder
 * gehören sie zu einer Großschadenslage, wird die Straße zwischen den äußersten Wracks plus Sicherheitsabstand gesperrt. An beiden
 * Enden steht eine Zufahrt (Gitter, Schilder, Streife, siehe `closureDecor.ts`), der Überlandverkehr (`countryTraffic.ts`) biegt an
 * der letzten Kreuzung vor der Sperre ab (Umleitung) oder wendet.
 */
import { HW_HALF, ROAD_OFFSET, WILD_ROAD_HALF, WILD_ROAD_SPACING, HW_Z } from '../world/terrain';
import { isWild, nearestWildRoad } from './wildAccess';

/** Gesperrter Straßenabschnitt: `alongX` = Straße läuft in x-Richtung (Linie bei z = `line`), sonst in z. */
export interface Stretch { alongX: boolean; line: number; from: number; to: number; hw: number }
/** Sicherheitsabstand (m) der Zufahrten hinter dem äußersten Wrack, größter Abstand zweier Wracks einer Gruppe. */
export const STRETCH_MARGIN = 70, STRETCH_GAP = 60;
/** Kreuzung der Umleitung: mindestens so weit (m) vor der Sperre, höchstens so weit entfernt vom Fahrzeug. */
export const DETOUR_MIN = 30, DETOUR_REACH = 700;

/** Aktuell gesperrte Abschnitte (liest `countryTraffic.ts`; setzt der Wrack-Einsatz). */
export const wildClosure: { stretches: readonly Stretch[] } = { stretches: [] };

export interface WreckPt { x: number; z: number; /** gehört zur Großschadenslage: auch ein einzelnes Wrack sperrt */ force?: boolean }

/** Straße, auf der (x, z) liegt (Landstraße oder Autobahn, `slack` m neben der Fahrbahn), sonst null. */
export function roadAt(x: number, z: number, slack = 4): { alongX: boolean; line: number; pos: number; hw: number } | null {
  if (!isWild(x, z)) return null;
  const r = nearestWildRoad(x, z), hw = r.alongX && r.z === HW_Z ? HW_HALF : WILD_ROAD_HALF;
  if (r.d > hw + slack) return null;
  return { alongX: r.alongX, line: r.alongX ? r.z : r.x, pos: r.alongX ? x : z, hw };
}

export const stretchKey = (s: Stretch) => `${s.alongX ? 'x' : 'z'}${Math.round(s.line)}:${Math.round(s.from)}:${Math.round(s.to)}`;
const round10 = (v: number, up: boolean) => (up ? Math.ceil(v / 10) : Math.floor(v / 10)) * 10;

/** Gruppen von Wracks auf derselben Straße: mindestens zwei (oder ein erzwungenes) hintereinander. */
export function stretchesFor(wrecks: readonly WreckPt[]): Stretch[] {
  const roads = new Map<string, { alongX: boolean; line: number; hw: number; pts: { pos: number; force: boolean }[] }>();
  for (const w of wrecks) {
    const r = roadAt(w.x, w.z);
    if (!r) continue;
    const key = `${r.alongX}:${Math.round(r.line)}`;
    const e = roads.get(key) ?? { alongX: r.alongX, line: r.line, hw: r.hw, pts: [] };
    e.pts.push({ pos: r.pos, force: !!w.force });
    roads.set(key, e);
  }
  const out: Stretch[] = [];
  for (const e of roads.values()) {
    e.pts.sort((a, b) => a.pos - b.pos);
    let chain: typeof e.pts = [];
    const flush = () => {
      if (chain.length >= 2 || chain.some((p) => p.force)) out.push({ alongX: e.alongX, line: e.line, hw: e.hw, from: round10(chain[0].pos - STRETCH_MARGIN, false), to: round10(chain[chain.length - 1].pos + STRETCH_MARGIN, true) });
      chain = [];
    };
    for (const p of e.pts) { if (chain.length && p.pos - chain[chain.length - 1].pos > STRETCH_GAP) flush(); chain.push(p); }
    if (chain.length) flush();
  }
  return out;
}

const sameRoad = (a: Stretch, b: Stretch) => a.alongX === b.alongX && Math.abs(a.line - b.line) < 1;
/** Liegt (x, z) auf der Fahrbahn des Abschnitts (längs zwischen den Zufahrten, `pad` m weiter außen)? */
export function inStretch(s: Stretch, x: number, z: number, pad = 0): boolean {
  const along = s.alongX ? x : z, across = s.alongX ? z - s.line : x - s.line;
  return Math.abs(across) <= s.hw + 6 && along >= s.from - pad && along <= s.to + pad;
}

/**
 * Abschnitte fortschreiben: Ein bestehender bleibt, solange ein liegendes Wrack darin liegt (die Zufahrten springen nicht, wenn das
 * erste Wrack abgeschleppt wird); neue Gruppen werden mit überlappenden bestehenden zu einem verbunden.
 */
export function mergeStretches(prev: readonly Stretch[], fresh: readonly Stretch[], lying: readonly WreckPt[]): Stretch[] {
  const out: Stretch[] = [];
  const add = (s: Stretch) => {
    const k = out.findIndex((o) => sameRoad(o, s) && o.from <= s.to && s.from <= o.to);
    if (k < 0) out.push({ ...s });
    else out[k] = { ...out[k], from: Math.min(out[k].from, s.from), to: Math.max(out[k].to, s.to) };
  };
  for (const p of prev) if (lying.some((w) => inStretch(p, w.x, w.z))) add(p);
  for (const f of fresh) add(f);
  return out.sort((a, b) => stretchKey(a).localeCompare(stretchKey(b)));
}

/** Zufahrten an beiden Enden: Mitte der Straße, Fahrtrichtung in die Sperre hinein. */
export function stretchEnds(s: Stretch): { x: number; z: number; dx: number; dz: number }[] {
  const at = (along: number, dir: 1 | -1) => ({ x: s.alongX ? along : s.line, z: s.alongX ? s.line : along, dx: s.alongX ? dir : 0, dz: s.alongX ? 0 : dir });
  return [at(s.from, 1), at(s.to, -1)];
}

/**
 * Kreuzung, an der ein Fahrzeug bei `pos` in Richtung `sign` vor der Sperre (Einfahrt bei `entry`) abbiegen kann, sonst null.
 * Es gilt die erste Kreuzung mit Landstraße, die mindestens `DETOUR_MIN` m vor der Einfahrt liegt.
 */
export function detourCrossing(pos: number, sign: 1 | -1, entry: number): number | null {
  const k0 = (pos - ROAD_OFFSET) / WILD_ROAD_SPACING;
  const k = sign > 0 ? Math.ceil(k0 + 1e-6) : Math.floor(k0 - 1e-6);
  const c = ROAD_OFFSET + k * WILD_ROAD_SPACING;
  return sign * (entry - c) >= DETOUR_MIN && sign * (c - pos) <= DETOUR_REACH ? c : null;
}

/** Linien für die Karten (Mitte der gesperrten Straße). */
export const stretchLine = (s: Stretch) => (s.alongX ? { x0: s.from, z0: s.line, x1: s.to, z1: s.line } : { x0: s.line, z0: s.from, x1: s.line, z1: s.to });
