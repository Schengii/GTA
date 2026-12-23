import { KIND, Mesher, type Frame, type ProfilePoint } from '../render/mesher';
import { RAIL_TOP, wireSupports } from '../world/rail';
import { bracket, rails, sleeper, wireSpan } from '../world/railGeo';
import { PLATFORM_HALF, pathAt, type Path } from '../world/ringLine';
import { SPUR_Z } from '../world/ringSpur';
import { terrainHeight } from '../world/terrain';
import { carModel } from '../vehicles/carData';
import type { NearItem } from '../world/nearSwap';

/**
 * Bauwerk der Ringbahn (rein, Teil des nachgeladenen `ringTrain.ts`): Hohlkastenträger mit Brüstung und fester Fahrbahn, flacher
 * Rampenfuß zwischen Stützmauern, Pfeiler mit Kopf, Oberleitung auf schlanken Masten, Bahnsteige mit Dach und Aufzugturm.
 * Streckenhöhe = Schienenoberkante; Seitenlage `s` wie in `Mesher.sweep`.
 */
const CONCRETE = 0xb3b1ab, CONCRETE_D = 0x96948e, STEEL = 0x8a9299, STEEL_D = 0x59616a, GREEN = 0x1f8f62, GLASS = 0x9cc4d6;
const K = KIND.concrete;
/** Bis zu dieser Höhe über Grund liegt die Rampe zwischen Stützmauern, darüber auf Pfeilern. */
export const WALL_H = 2.4;
/** Abstand der Oberleitungsmasten auf dem Ring und in den engeren Rampenbögen (m). */
const MAST_RING = 48, MAST_RAMP = 24;

export const frameAt = (path: Path, s: number): Frame => { const p = pathAt(path, s); return { x: p.x, y: p.y, z: p.z, h: p.heading }; };
const frames = (path: Path, from: number, to: number, step: number): Frame[] => { const n = Math.max(1, Math.round((to - from) / step)); return Array.from({ length: n + 1 }, (_, k) => frameAt(path, from + ((to - from) * k) / n)); };
/** Querschnitt spiegeln (`inner` = -1), damit die Flächen weiter nach außen zeigen. */
function mirror(p: ProfilePoint[], inner: number): ProfilePoint[] {
  return inner > 0 ? p : p.map((_, i) => { const a = p[p.length - 1 - i], seg = p[p.length - 2 - i]; return { s: -a.s, u: a.u, color: seg?.color, kind: seg?.kind }; });
}
/** Punkt neben der Strecke. */
const beside = (f: Frame, s: number, u: number): [number, number, number] => [f.x + Math.cos(f.h) * s, f.y + u, f.z - Math.sin(f.h) * s];

/** Liegt der Punkt auf der Fahrbahn eines anderen Gleises (dort darf keine Brüstung stehen)? */
export function onOtherTrack(others: readonly Path[], x: number, y: number, z: number, reach = 2.7): boolean {
  for (const o of others) for (let k = 0; k < o.pts.length - (o.loop ? 0 : 1); k++) {
    const a = o.pts[k], b = o.pts[(k + 1) % o.pts.length];
    if (Math.abs(a.x - x) > 12 || Math.abs(a.z - z) > 12 || Math.abs(a.y - y) > 2.5) continue;
    const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < reach) return true;
  }
  return false;
}

/** Trasse von `from` bis `to`: Träger oder Rampenfuß, Brüstung, feste Fahrbahn, Schienen. `drop` senkt das Netz minimal ab, damit sich überdeckende Trassen am Abzweig nicht flimmern. */
export function buildSector(m: Mesher, path: Path, from: number, to: number, others: readonly Path[] = [], drop = 0) {
  const lay = (a: number, b: number, step: number) => frames(path, a, b, step).map((f) => ({ ...f, y: f.y - drop }));
  for (let s = from; s < to - 0.1;) {
    const e = Math.min(to, s + 12), fr = lay(s, e, 12), mid = frameAt(path, (s + e) / 2), low = mid.y - terrainHeight(mid.x, mid.z) < WALL_H;
    const wall = (o: number) => { const p = beside(mid, o * 2.3, 0); return !onOtherTrack(others, p[0], p[1], p[2]); };
    const L = wall(-1), R = wall(1), bottom = low ? -WALL_H - 1.4 : -0.62, deck = low ? { color: 0x807a72, kind: KIND.striped } : { color: CONCRETE, kind: K };
    const p: ProfilePoint[] = [];
    if (L) p.push({ s: -2.42, u: bottom, color: CONCRETE, kind: K }, { s: -2.42, u: 0.28, color: 0xc6c4bd, kind: K }, { s: -2.2, u: 0.28, color: CONCRETE_D, kind: K });
    p.push({ s: -2.2, u: -0.3, color: CONCRETE_D, kind: K });
    if (low) p.push({ s: -1.75, u: -0.16, ...deck }, { s: 1.75, u: -0.16, color: CONCRETE_D, kind: K });
    else p.push({ s: -1.3, u: -0.3, color: CONCRETE_D, kind: K }, { s: -1.3, u: -0.13, ...deck }, { s: 1.3, u: -0.13, color: CONCRETE_D, kind: K }, { s: 1.3, u: -0.3, color: CONCRETE_D, kind: K });
    p.push({ s: 2.2, u: -0.3, color: CONCRETE, kind: K });
    if (R) p.push({ s: 2.2, u: 0.28, color: 0xc6c4bd, kind: K }, { s: 2.42, u: 0.28, color: CONCRETE, kind: K }, { s: 2.42, u: bottom });
    m.sweep(fr, p, CONCRETE, K);
    if (!low) { // Kragarme und Hohlkasten
      m.sweep(fr, [{ s: 2.42, u: -0.62 }, { s: 1.25, u: -0.85 }, { s: 1.0, u: -1.7 }, { s: -1.0, u: -1.7 }, { s: -1.25, u: -0.85 }, { s: -2.42, u: -0.62 }], CONCRETE_D, K);
      for (const o of [-1, 1]) if (o < 0 ? L : R) { // Geländerholm auf der Brüstung
        const a = beside(fr[0], o * 2.31, 0.62), b = beside(fr[1], o * 2.31, 0.62);
        m.rod(a, b, 0.03, STEEL, 4); m.rod([a[0], a[1] - 0.36, a[2]], a, 0.025, STEEL, 4);
      }
    } else for (let d = s + 0.4; d < e; d += 1.2) { const f = frameAt(path, d); sleeper(m, f.x, f.y - RAIL_TOP, f.z, f.h - Math.PI / 2); }
    s = e;
  }
  rails(m, lay(from, to, 6), 0, -0.14);
}

/** Pfeiler: achteckiger Schaft auf Fundament mit Hammerkopf quer zur Strecke. */
export function pillar(m: Mesher, x: number, z: number, ground: number, top: number, heading: number) {
  const y = top - 1.7;
  m.box(x, ground - 0.4, z, 2.4, 0.7, 2.4, CONCRETE_D, K, heading);
  m.rod([x, ground, z], [x, y - 0.9, z], 0.72, CONCRETE, 10, 0.62);
  m.box(x, y - 0.9, z, 2.6, 0.75, 1.3, CONCRETE, K, heading, true);
  m.box(x, y - 0.15, z, 1.9, 0.17, 0.9, STEEL_D, 0, heading); // Lager
}

/** Oberleitung von `from` bis `to`: Maste außen (`side`), Ausleger, Draht; `lead` verbindet den Anfang mit der Oberleitung von Gleis 2. */
export function ringCatenary(m: Mesher, path: Path, from: number, to: number, side: 1 | -1, spacing: number, others: readonly Path[] = [], lead = false) {
  const n = Math.max(1, Math.round((to - from) / spacing)), at = (k: number) => frameAt(path, from + ((to - from) * k) / n);
  const base = (f: Frame): [number, number, number] => [f.x, f.y - RAIL_TOP, f.z], zig = (k: number) => (k % 2 ? 0.18 : -0.18);
  for (let k = 0; k <= n; k++) {
    const f = at(k), q = k < n ? at(k + 1) : null;
    const spot = ([side, -side] as const).find((o) => { const p = beside(f, o * 2.31, 0); return !onOtherTrack(others, p[0], p[1], p[2], 2.2); });
    if (spot && (k < n || !path.loop)) {
      const a = beside(f, spot * 2.31, -RAIL_TOP);
      m.rod([a[0], a[1] - 0.6, a[2]], [a[0], a[1] + 7.3, a[2]], 0.12, STEEL_D, 8, 0.085);
      m.box(a[0], a[1] + 0.3, a[2], 0.34, 0.5, 0.5, STEEL_D, 0, f.h);
      bracket(m, a, base(f), zig(k) * spot);
    }
    if (q) wireSpan(m, base(f), base(q), -zig(k), -zig(k + 1));
  }
  if (lead) { // Feld über den Bahnübergang zum letzten Stützpunkt von Gleis 2
    const sup = wireSupports(1), w = sup[sup.length - 1], f = at(path.pts[0].x < path.pts[path.pts.length - 1].x ? 0 : n);
    wireSpan(m, [w.x, f.y - RAIL_TOP, SPUR_Z], base(f), 0, 0);
  }
}
export const mastSpacing = (path: Path) => (path.loop ? MAST_RING : MAST_RAMP);

/** Stadtseite eines Bahnsteigs: das Vorzeichen der Seitenlage, das zum Aufgang zeigt. */
export function platformSide(path: Path, s: number, ex: number, ez: number): 1 | -1 {
  const p = pathAt(path, s);
  return (ex - p.x) * Math.cos(p.heading) - (ez - p.z) * Math.sin(p.heading) >= 0 ? 1 : -1;
}

/** Bahnsteig auf der Stadtseite: Platte auf Kragarmen, Leitstreifen, Rückwand aus Glas, Dach, Bänke, Aufzugturm mit Steg. */
export function buildStation(m: Mesher, path: Path, s: number, ex: number, ez: number, items?: NearItem[]) {
  const fine = items && carModel('Ringstuetze') ? items : null; // Gruppen, die in der Nähe als Modell erscheinen (`NearSwap`)
  const p = pathAt(path, s), inner = platformSide(path, s, ex, ez), H = PLATFORM_HALF, top = 0.65;
  const fr = frames(path, s - H, s + H, 8), roof = frames(path, s - H + 2, s + H - 2, 8);
  const prof = (pts: ProfilePoint[]) => mirror(pts, inner);
  m.sweep(fr, prof([
    { s: 1.8, u: 0.05, color: CONCRETE_D, kind: K }, { s: 1.8, u: top, color: 0xf2f2ee }, { s: 1.95, u: top, color: 0xb9b6ae, kind: KIND.paving }, { s: 2.5, u: top, color: 0xe9e4d2 },
    { s: 2.8, u: top, color: 0xb9b6ae, kind: KIND.paving }, { s: 4.9, u: top, color: CONCRETE_D, kind: K }, { s: 4.9, u: 0.15, color: CONCRETE_D, kind: K }, { s: 2.4, u: -0.5, color: CONCRETE_D, kind: K }, { s: 1.8, u: 0.05 },
  ]), CONCRETE);
  for (const f of [fr[0], fr[fr.length - 1]]) { const c = beside(f, inner * 3.35, 0.1); m.box(c[0], c[1], c[2], 3.1, 0.54, 0.08, CONCRETE_D, K, f.h); for (const u of [1.1, 1.65]) m.rod(beside(f, inner * 2.0, u), beside(f, inner * 4.85, u), 0.03, STEEL, 4); }
  m.sweep(roof, prof([{ s: 1.5, u: 4.15, color: GREEN }, { s: 1.5, u: 4.4, color: 0x6f7880 }, { s: 5.2, u: 4.15, color: GREEN }, { s: 5.2, u: 3.95, color: 0xc9ced2, kind: KIND.ceiling }, { s: 1.5, u: 4.15 }]), GREEN);
  for (let k = 0; k + 1 < roof.length; k++) { // Leuchtband unter dem Dach
    const a = roof[k], b = roof[k + 1], q = (f: Frame, o: number) => beside(f, inner * o, 4.06 - (o - 3) * 0.054);
    m.quad(q(a, 3.0), q(b, 3.0), q(b, 3.18), q(a, 3.18), 0xfff4d8, KIND.glow, true);
  }
  // Stützen, Glasrückwand und Holme; die Lücke in der Mitte führt zum Aufzug
  for (let k = 0; k < 12; k++) {
    const d0 = -H + k * 4, f = frameAt(path, s + d0), g = frameAt(path, s + d0 + 4), open = Math.abs(d0 + 2) < 2.1, start = m.tris * 3, c = beside(f, inner * 4.75, top), w = frameAt(path, s + d0 + 2), v = beside(w, inner * 4.8, top), turn = inner > 0 ? 0 : Math.PI;
    const done = () => fine?.push({ x: v[0], z: v[2], r: 2.5, from: start, to: m.tris * 3, near: (kit) => { kit.put('Ringstuetze', ...c, f.h + turn); if (!open) kit.put('Ringglaswand', ...v, w.h + turn); } });
    m.rod(beside(f, inner * 4.75, top), beside(f, inner * 4.75, 4.1), 0.06, STEEL_D, 6);
    if (open) { done(); continue; }
    m.quad(beside(f, inner * 4.8, top + 0.15), beside(g, inner * 4.8, top + 0.15), beside(g, inner * 4.8, top + 1.25), beside(f, inner * 4.8, top + 1.25), GLASS, 0, true);
    m.rod(beside(f, inner * 4.8, top + 1.3), beside(g, inner * 4.8, top + 1.3), 0.035, STEEL, 4);
    done();
  }
  for (const d of [-16, -8, 8, 16]) { // Bänke
    const f = frameAt(path, s + d), c = beside(f, inner * 4.3, top), start = m.tris * 3;
    for (const o of [-0.6, 0.6]) m.box(c[0] + Math.sin(f.h) * o, c[1], c[2] + Math.cos(f.h) * o, 0.4, 0.42, 0.06, STEEL_D, 0, f.h);
    m.box(c[0], c[1] + 0.42, c[2], 0.46, 0.06, 1.7, 0x9a6a3c, 0, f.h);
    if (carModel('Bahnsteigbank')) fine?.push({ x: c[0], z: c[2], r: 1, from: start, to: m.tris * 3, near: (kit) => { kit.put('Bahnsteigbank', ...c, f.h + Math.PI / 2); } });
  }
  // Aufzugturm: Stahlrahmen mit Glasfeldern, heller Eingang unten
  const g = terrainHeight(ex, ez), h = p.y + 4.4 - g, ry = Math.atan2(p.x - ex, p.z - ez);
  m.box(ex, g - 0.2, ez, 3.2, 0.32, 3.2, CONCRETE, K, ry).box(ex, g + 0.12, ez, 2.4, h - 0.3, 2.4, GLASS, 0, ry).box(ex, g + h - 0.18, ez, 3.0, 0.2, 3.0, GREEN, 0, ry, true);
  const corner = (a: number, b: number): [number, number] => [ex + Math.cos(ry) * a + Math.sin(ry) * b, ez - Math.sin(ry) * a + Math.cos(ry) * b];
  for (const a of [-1.2, 1.2]) for (const b of [-1.2, 1.2]) { const c = corner(a, b); m.box(c[0], g, c[1], 0.16, h, 0.16, STEEL_D, 0, ry); }
  for (let u = 2.6; u < h - 0.5; u += 2.6) m.box(ex, g + u, ez, 2.52, 0.12, 2.52, STEEL_D, 0, ry);
  const door = corner(0, -1.23), start = m.tris * 3;
  m.box(door[0], g + 0.12, door[1], 1.3, 2.15, 0.06, 0xc3c9d0, 0, ry).box(door[0], g + 2.32, door[1], 1.7, 0.2, 0.1, 0xfff4d8, KIND.glow, ry);
  fine?.push({ x: door[0], z: door[1], r: 1.5, from: start, to: m.tris * 3, near: (kit) => { kit.put('Aufzugportal', door[0], g + 0.12, door[1], ry + Math.PI); } });
  const len = Math.hypot(p.x - ex, p.z - ez) - 4.9 - 1.1; // Steg vom Turm zum Bahnsteig
  if (len > 0.2) { const c = corner(0, 1.1 + len / 2); m.box(c[0], p.y + top - 0.22, c[1], 1.8, 0.22, len + 0.3, 0xb9b6ae, KIND.paving, ry, true); }
}
