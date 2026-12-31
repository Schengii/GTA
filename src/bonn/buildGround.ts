/**
 * Boden einer Bonner Kachel als Netz (reine Rechnung, läuft im Hintergrund): Jeder Belag folgt dem Gelände (Felder zu 3,875 m), die Fahrbahn
 * liegt eine Bordsteinhöhe tiefer. Dazu Bordsteine, Rinne, Fahrbahnmarkierungen und eine Karte der Aufhöhung (`raise`) für Füße und Räder.
 */
import { CHUNK_SIZE } from '../world/dims';
import { type Area, type BonnTile, type Deck, Ground, HN, LOW, LineKind, ThingKind, ZONE, beckenZu } from './format';
import { MeshOut, area2, clipHalf, triangulate, type Geo } from './mesh';
import { KERB, cutFloor, diagonale, meshHeight, profile } from './region';
import { tiefe } from './tunnel';
import { imSchacht, muendung } from './ubahn';
import { BODEN } from './bodenzeichen';

export const N = 64, CELL = CHUNK_SIZE / N, RN = 496;
/** Zusätzliche Beläge, die nur im Netz vorkommen. */
export const BORD = 40, RINNE = 41, UNTEN = 42;

/** Höhen der Kachel in Metern (65 × 65) und Steigungen je Punkt. */
export function heightField(t: BonnTile) {
  const h = new Float32Array((N + 1) * (N + 1)), nor = new Float32Array((N + 1) * (N + 1) * 2), at = (i: number, j: number) => t.heights[(j + 1) * HN + i + 1] / 100;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = j * (N + 1) + i; h[k] = at(i, j); nor[k * 2] = (at(i - 1, j) - at(i + 1, j)) / (2 * CELL); nor[k * 2 + 1] = (at(i, j - 1) - at(i, j + 1)) / (2 * CELL); }
  return { h, nor };
}
export type Field = ReturnType<typeof heightField>;

/** Stellen mit abgesenktem Bordstein: Mitte und Radius (m). */
export class Drops {
  private g = new Map<number, [number, number, number][]>();
  constructor(t: BonnTile) {
    for (const o of t.things) if (o.kind === ThingKind.senke) {
      const x = o.x / 100, z = o.z / 100, r = o.n / 100 + 1; for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++) for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++) { const k = i * 1000 + j, l = this.g.get(k); if (l) l.push([x, z, r - 1]); else this.g.set(k, [[x, z, r - 1]]); }
    }
  }
  /** Höhe des Gehwegs über der Fahrbahn (m), an Überwegen fast bündig. */
  raise(x: number, z: number): number {
    const l = this.g.get(Math.floor(x / 8) * 1000 + Math.floor(z / 8)); if (!l) return KERB; let f = 1;
    for (const [dx, dz, r] of l) { const d = Math.hypot(x - dx, z - dz) - r; if (d < 1) f = Math.min(f, Math.max(0, d)); }
    return 0.015 + (KERB - 0.015) * f;
  }
  get cells() { return this.g; }
}

const GRASS: ReadonlySet<number> = new Set([Ground.rasen, Ground.wiese, Ground.garten, Ground.gebuesch]);
/** Bahnsteig: Aufschüttung nur aus Platten, ihre Seiten sind aus Beton. */
const steig = (a: readonly Area[]) => a.length > 0 && a.every((q) => q.kind === Ground.platten);
/** Beläge mit Fugen: Sie richten sich nach der nächsten Straße; die Bögen großer Plätze laufen durch. */
const LAID: ReadonlySet<number> = new Set([...[...ZONE].filter((k) => k !== Ground.bogenrot), Ground.radpflaster, Ground.hofgrau, Ground.hofrot, Ground.terrasse, Ground.platten, Ground.pflaster, Ground.kopfstein, Ground.granit, Ground.fahrpflaster, Ground.parkplatz, Ground.grund, Ground.beton, Ground.spielfeld, Ground.acker]);
/** Richtung der nächsten Straße je Feld (3°-Schritte in 0–180°, 0–59): Darin liegen Platten und Pflaster. */
export function layAngles(t: BonnTile): Uint8Array {
  const out = new Uint8Array(N * N), best = new Float32Array(N * N).fill(1e9), REACH = 9;
  for (const l of t.lines) {
    if (l.kind !== LineKind.achse && l.kind !== LineKind.gasse) continue;
    for (let i = 2; i < l.pts.length; i += 2) {
      const ax = l.pts[i - 2] / 100 / CELL, az = l.pts[i - 1] / 100 / CELL, dx = l.pts[i] / 100 / CELL - ax, dz = l.pts[i + 1] / 100 / CELL - az, q = dx * dx + dz * dz; if (q < 1e-3) continue;
      const ang = Math.round((((Math.atan2(dz, dx) / Math.PI) * 180 + 720) % 180) / 3) % 60, len = Math.sqrt(q);
      for (let j = Math.max(0, Math.floor(Math.min(az, az + dz) - REACH)); j <= Math.min(N - 1, Math.max(az, az + dz) + REACH); j++) for (let c = Math.max(0, Math.floor(Math.min(ax, ax + dx) - REACH)); c <= Math.min(N - 1, Math.max(ax, ax + dx) + REACH); c++) {
        const px = c + 0.5 - ax, pz = j + 0.5 - az, k = Math.max(0, Math.min(1, (px * dx + pz * dz) / q)), d = Math.hypot(px - dx * k, pz - dz * k) - Math.min(1, len * 0.2); if (d < best[j * N + c]) { best[j * N + c] = d; out[j * N + c] = ang; }
      }
    }
  }
  return out;
}

/** Zeilenweise füllen: `put(i0, i1, j)` je Abschnitt innerhalb der Ringe (gerade-ungerade), Raster mit `n` Feldern zu `s` m. */
export function scan(rings: readonly (readonly number[])[], s: number, n: number, put: (i0: number, i1: number, j: number) => void) {
  let a = Infinity, b = -Infinity; for (const r of rings) for (let i = 1; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); }
  const xs: number[] = [];
  for (let j = Math.max(0, Math.floor(a / s)); j <= Math.min(n - 1, Math.floor(b / s)); j++) {
    const z = (j + 0.5) * s; xs.length = 0;
    for (const r of rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) { const az = r[i + 1], bz = r[k + 1]; if ((az > z) !== (bz > z)) xs.push(r[i] + ((r[k] - r[i]) * (z - az)) / (bz - az)); }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) { const i0 = Math.max(0, Math.ceil(xs[i] / s - 0.5)), i1 = Math.min(n - 1, Math.floor(xs[i + 1] / s - 0.5)); if (i1 >= i0) put(i0, i1, j); }
  }
}

/** Vieleck im Feld (`i`, `j`), an der Diagonale geteilt, wenn die vier Ecken nicht in einer Ebene liegen (ab 6 cm). */
function geknickt(p: number[], h: Float32Array, i: number, j: number): number[][] {
  const k = j * (N + 1) + i; if (Math.abs(h[k] + h[k + N + 2] - h[k + 1] - h[k + N + 1]) < 0.06) return [p];
  const quer = diagonale(h, k), seite = (x: number, z: number) => (quer ? x - i * CELL - (z - j * CELL) : x - i * CELL + (z - j * CELL) - CELL), out: number[][] = [[], []];
  for (let n = 0, l = p.length - 2; n < p.length; l = n, n += 2) {
    const a = seite(p[l], p[l + 1]), b = seite(p[n], p[n + 1]);
    if ((a > 1e-6 && b < -1e-6) || (a < -1e-6 && b > 1e-6)) { const t = a / (a - b), x = p[l] + (p[n] - p[l]) * t, z = p[l + 1] + (p[n + 1] - p[l + 1]) * t; out[0].push(x, z); out[1].push(x, z); }
    if (b > -1e-6) out[0].push(p[n], p[n + 1]); if (b < 1e-6) out[1].push(p[n], p[n + 1]);
  }
  return out.filter((q) => q.length >= 6 && Math.abs(area2(q)) >= 2e-5);
}
function inside(r: readonly number[], x: number, z: number) { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; }
const OBEN: [number, number, number] = [0, 1, 0];
export interface GroundOut { ground: Geo; marks: Geo; raise: Uint8Array }

export function buildGround(t: BonnTile, f: Field, drops: Drops, ox: number, oz: number): GroundOut {
  const g = new MeshOut({ aKind: ['u8', 4] }), m = new MeshOut({ aMark: ['f', 2] }), { h, nor } = f, raise = new Uint8Array(RN * RN).fill(Math.round(KERB * 100));
  const Y = (x: number, z: number) => meshHeight(h, x / CELL, z / CELL);
  const NOR = (x: number, z: number): [number, number, number] => { const i = Math.max(0, Math.min(N, Math.round(x / CELL))), j = Math.max(0, Math.min(N, Math.round(z / CELL))), k = (j * (N + 1) + i) * 2, l = Math.hypot(nor[k], 1, nor[k + 1]); return [nor[k] / l, 1 / l, nor[k + 1] / l]; };
  const vert = (x: number, z: number, y: number, kind: number, a = 0, b = 0, eben = false, tief = 0) => { const q = eben ? OBEN : NOR(x, z); if (kind === Ground.steinwurf) a = Math.min(255, Math.round((1 - q[1]) * 1700)); /* Steigung: steil = Steinschüttung, flach = Kiesstrand */ return g.vert(ox + x, y, oz + z, q[0], q[1], q[2], kind, a, b, tief); };
  // Teiche: Ihr Grund bleibt unter dem Spiegel, auch wo das 4-m-Raster des Geländes am Ufer schon ansteigt; eine senkrechte Kante schließt die Lücke
  const pools = t.water.filter((w) => w.y > 0 && !beckenZu(t.cuts, w)).map((w) => ({ y: w.y / 100, rings: w.rings.map((r) => r.map((v) => v / 100)) })), dry = (rings: readonly number[][], x: number, z: number) => !rings.reduce((o, r) => o !== inside(r, x, z), false);
  const bedOf = (rings: readonly number[][]) => { let best: (typeof pools)[number] | undefined, bd = 1; for (const w of pools) for (const r of w.rings) for (let i = 0; i < r.length; i += 2) { const d = Math.hypot(r[i] - rings[0][0], r[i + 1] - rings[0][1]); if (d < bd) { bd = d; best = w; } } return best ? best.y - 0.14 : Infinity; };
  const lay = layAngles(t), state = new Uint8Array(N * N); // 1 = Rand des Vielecks in diesem Feld, 2 = ganz innen
  const cuts = t.cuts.map((c) => ({ ring: c.ring.map((v) => v / 100), line: c.line.map((v) => v / 100), areas: c.areas, art: c.art, halb: c.halb / 100, lines: c.lines, tief: c.art === 2 ? tiefe(c.tore.map((q) => q.map((v) => v / 100))) : (_x: number, _z: number) => 0 }));
  // In den Treppenschächten bringt das Modell Stufen und Podeste mit: Der Belag der Karte läge auf den unteren Stufen, darunter bleibt nur Beton (nicht, wo der Schacht schon vor der Treppe beginnt)
  const schacht = (r: readonly number[]) => { let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += (r[i] * 2) / r.length; z += (r[i + 1] * 2) / r.length; } return imSchacht(ox + x, oz + z) >= 0; }, vorplatz = (r: readonly number[]) => r.some((_, i) => i % 2 === 0 && imSchacht(ox + r[i], oz + r[i + 1], 0.05) < 0), schaechte = new Set(cuts.filter((c) => !c.art && schacht(c.ring) && !vorplatz(c.ring)));
  for (const [karte, cut] of [...t.areas.map((q) => [q, null] as const), ...cuts.flatMap((c) => c.areas.map((q) => [q, c] as const))]) {
    const treppe = !!cut && schaechte.has(cut), a = treppe ? { ...karte, kind: Ground.beton } : karte, tiefer = (x: number, z: number) => (treppe ? Math.min(0.3, Math.max(0, imSchacht(ox + x, oz + z, 0.05))) : 0);
    const rings = a.rings.map((r) => r.map((v) => v / 100)), low = LOW.has(a.kind) || a.kind === Ground.steinwurf, pond = a.kind === Ground.teichgrund, bed = pond ? bedOf(rings) : Infinity, up = (x: number, z: number) => (low || pond ? 0 : drops.raise(x, z));
    const unter = cut?.art === 2, tf = (x: number, z: number) => (cut ? cut.tief(x, z) : 0), high = (x: number, z: number) => (cut ? profile(cut.line, x, z) - tiefer(x, z) + (!cut.art || low || (!unter && cut.halb > 90) ? 0 : unter ? (cut.halb < 90 ? KERB : 0) : up(x, z)) : Math.min(bed, Y(x, z) + up(x, z)));
    if (!unter && (low || pond || cut || GRASS.has(a.kind))) scan(rings, 0.5, RN, (i0, i1, j) => raise.fill(low || pond || (cut?.art && cut.halb > 90) ? 0 : (GRASS.has(a.kind) ? 128 : 0) + Math.round(KERB * 100) + (a.kind === Ground.wiese ? 1 : a.kind === Ground.garten || a.kind === Ground.spielfeld ? -1 : 0), j * RN + i0, j * RN + i1 + 1));
    let x0 = N, x1 = -1, z0 = N, z1 = -1; state.fill(0);
    for (const r of rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) {
      const ax = r[k] / CELL, az = r[k + 1] / CELL, bx = r[i] / CELL, bz = r[i + 1] / CELL, i0 = Math.max(0, Math.floor(Math.min(ax, bx) - 1e-4)), i1 = Math.min(N - 1, Math.floor(Math.max(ax, bx) + 1e-4)), j0 = Math.max(0, Math.floor(Math.min(az, bz) - 1e-4)), j1 = Math.min(N - 1, Math.floor(Math.max(az, bz) + 1e-4));
      x0 = Math.min(x0, i0); x1 = Math.max(x1, i1); z0 = Math.min(z0, j0); z1 = Math.max(z1, j1);
      const dx = bx - ax, dz = bz - az;
      for (let j = j0; j <= j1; j++) for (let c = i0; c <= i1; c++) { // Strecke gegen Feld: liegen alle Ecken auf einer Seite, berührt sie es nicht
        const s = (px: number, pz: number) => dx * (pz - az) - dz * (px - ax), e = 1e-6, q0 = s(c, j), q1 = s(c + 1, j), q2 = s(c, j + 1), q3 = s(c + 1, j + 1);
        if ((q0 > e && q1 > e && q2 > e && q3 > e) || (q0 < -e && q1 < -e && q2 < -e && q3 < -e)) continue; state[j * N + c] = 1;
      }
    }
    if (x1 < 0) continue;
    scan(rings, CELL, N, (i0, i1, j) => { for (let i = i0; i <= i1; i++) if (!state[j * N + i]) state[j * N + i] = 2; });
    const laid = LAID.has(a.kind), turn = (i: number, j: number) => (laid ? lay[j * N + i] : 0);
    const nodes = new Map<number, number>(), node = (i: number, j: number, w: number) => { const k = j * (N + 1) + i, key = k * 64 + w; let v = nodes.get(key); if (v === undefined) { const x = i * CELL, z = j * CELL; v = vert(x, z, cut ? high(x, z) : Math.min(bed, h[k] + up(x, z)), a.kind, w, 0, !!cut?.art, tf(x, z)); nodes.set(key, v); } return v; };
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) if (state[j * N + i] === 2) { const w = turn(i, j), p = node(i, j, w), q = node(i + 1, j, w), r = node(i, j + 1, w), s = node(i + 1, j + 1, w); if (diagonale(h, j * (N + 1) + i)) { g.tri(p, r, s); g.tri(p, s, q); } else { g.tri(p, r, q); g.tri(q, r, s); } }
    const { pts, tris } = triangulate(rings);
    for (let n = 0; n < tris.length; n += 3) {
      const A = tris[n] * 2, B = tris[n + 1] * 2, C = tris[n + 2] * 2, tri = [pts[A], pts[A + 1], pts[B], pts[B + 1], pts[C], pts[C + 1]];
      const s = area2(tri); if (Math.abs(s) < 1e-5) continue; const flip = s > 0;
      const i0 = Math.max(0, Math.floor(Math.min(tri[0], tri[2], tri[4]) / CELL)), i1 = Math.min(N - 1, Math.floor(Math.max(tri[0], tri[2], tri[4]) / CELL)), j0 = Math.max(0, Math.floor(Math.min(tri[1], tri[3], tri[5]) / CELL)), j1 = Math.min(N - 1, Math.floor(Math.max(tri[1], tri[3], tri[5]) / CELL));
      for (let j = j0; j <= j1; j++) {
        let any = false; for (let i = i0; i <= i1; i++) if (state[j * N + i] === 1) any = true; if (!any) continue;
        const row = clipHalf(clipHalf(tri, 1, j * CELL, 1), 1, (j + 1) * CELL, -1); if (row.length < 6) continue;
        for (let i = i0; i <= i1; i++) {
          if (state[j * N + i] !== 1) continue; const feld = clipHalf(clipHalf(row, 0, i * CELL, 1), 0, (i + 1) * CELL, -1); if (feld.length < 6 || Math.abs(area2(feld)) < 2e-5) continue;
          const w = turn(i, j), V = (x: number, z: number) => vert(x, z, high(x, z), a.kind, w, 0, !!cut?.art, tf(x, z));
          // Hat das Feld einen Knick, wird es an seiner Diagonale geteilt: So liegt das Netz genau auf `meshHeight`, und Nachbarbeläge stechen nicht durch
          for (const p of cut ? [feld] : geknickt(feld, h, i, j)) {
            const v0 = V(p[0], p[1]); let last = V(p[2], p[3]);
            for (let k = 4; k < p.length; k += 2) { const v = V(p[k], p[k + 1]); if (flip) g.tri(v0, v, last); else g.tri(v0, last, v); last = v; }
          }
        }
      }
    }
  }
  // Senkrechte Kanten: Ufer der Teiche und Seiten der Einschnitte (niedrige aus Erde, hohe aus Beton)
  const steps = [...pools.flatMap((w) => w.rings.map((r) => ({ r, rings: w.rings, floor: (_x: number, _z: number) => w.y - 0.4, beton: false, fliesen: false }))), ...cuts.filter((c) => !c.art).map((c) => ({ r: c.ring, rings: [c.ring], floor: (x: number, z: number) => profile(c.line, x, z) - (steig(c.areas) ? 0 : 0.05), beton: steig(c.areas), fliesen: c.areas.some((a) => a.kind === Ground.becken) }))];
  for (const { r, rings, floor, beton, fliesen } of steps) {
    const p = split([...r, r[0], r[1]], 2), e = CHUNK_SIZE - 0.02;
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.01 || (ax < 0.02 && bx < 0.02) || (az < 0.02 && bz < 0.02) || (ax > e && bx > e) || (az > e && bz > e) || muendung(ox + (ax + bx) / 2, oz + (az + bz) / 2)) continue;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, under = floor(mx, mz) > Y(mx, mz) + KERB, s = dry(rings, mx + (bz - az) / l * 0.05, mz - (bx - ax) / l * 0.05) !== under ? -1 : 1, nx = ((bz - az) / l) * s, nz = (-(bx - ax) / l) * s, kind = fliesen ? Ground.becken : beton || Y(mx, mz) - floor(mx, mz) > 0.7 ? Ground.beton : Ground.erde;
      const top = (x: number, z: number) => Math.max(floor(x, z), Y(x, z) + KERB + 0.01), low = (x: number, z: number) => Math.min(floor(x, z), Y(x, z) + KERB - 0.05);
      const v = (x: number, z: number, y: number) => g.vert(ox + x, y, oz + z, nx * 0.8, 0.6, nz * 0.8, kind, 0, 0, 0), q = [v(ax, az, top(ax, az)), v(bx, bz, top(bx, bz)), v(bx, bz, low(bx, bz)), v(ax, az, low(ax, az))]; if (s > 0) g.quad(q[0], q[1], q[2], q[3]); else g.quad(q[3], q[2], q[1], q[0]);
    }
  }
  // Untergrund: schließt haarfeine Lücken zwischen den Belägen; an Teichen bleibt sein grobes Raster unter dem Spiegel
  const shores = pools.map((w) => w.rings.flatMap((r) => split([...r, r[0], r[1]], 5))), near = (p: readonly number[], x: number, z: number) => { for (let i = 0; i < p.length; i += 2) if ((p[i] - x) ** 2 + (p[i + 1] - z) ** 2 < 170) return true; return false; };
  const deep = (x: number, z: number) => pools.reduce((y, w, i) => (near(shores[i], x, z) || !dry(w.rings, x, z) ? Math.min(y, w.y - 0.4) : y), Infinity);
  // An Einschnitten endet er genau am Rand und liegt darin unter ihrem Boden: Schräg hinuntergezogen stäche er durch die Gänge der U-Bahn und die Treppen der Schächte
  const gruben = cuts.map((c) => { const { pts, tris } = triangulate([c.ring]), box = [0, 1].flatMap((k) => { const l = c.ring.filter((_, i) => i % 2 === k); return [Math.min(...l), Math.max(...l)]; }), teile: { t: number[]; b: number[] }[] = []; for (let n = 0; n < tris.length; n += 3) { const q = [0, 1, 2].flatMap((k) => [pts[tris[n + k] * 2], pts[tris[n + k] * 2 + 1]]), a = area2(q); if (Math.abs(a) > 1e-4) teile.push({ t: a > 0 ? q : [q[0], q[1], q[4], q[5], q[2], q[3]], b: [Math.min(q[0], q[2], q[4]), Math.max(q[0], q[2], q[4]), Math.min(q[1], q[3], q[5]), Math.max(q[1], q[3], q[5])] }); } return { c, box, teile, unter: c.art || schacht(c.ring) ? 0.4 : 0.04 }; });
  { const S = 2, id: number[] = [], hoch: number[] = [], tief = (i: number, j: number) => { let y = Infinity; for (let b = Math.max(0, j - 1); b <= Math.min(N, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(N, i + 1); a++) y = Math.min(y, h[b * (N + 1) + a]); return y; }; /* tiefster Nachbar, sonst sticht das grobe Raster an Böschungen durch */
    for (let j = 0; j <= N; j += S) for (let i = 0; i <= N; i += S) { hoch.push(Math.min(tief(i, j) - 0.35, deep(i * CELL, j * CELL))); id.push(-1); } const W = N / S + 1, G = S * CELL, punkt = (k: number) => (id[k] < 0 ? (id[k] = vert((k % W) * G, Math.floor(k / W) * G, hoch[k], UNTEN)) : id[k]);
    for (let j = 0; j < N / S; j++) for (let i = 0; i < N / S; i++) {
      const k = j * W + i, x0 = i * G, z0 = j * G, um = (m: number) => gruben.filter(({ box: b, unter }) => (!m || unter > 0.1) && b[0] < x0 + G + m && b[1] > x0 - m && b[2] < z0 + G + m && b[3] > z0 - m), trifft = (b: number[], x: number, z: number, d: number) => b[0] < x + d && b[1] > x && b[2] < z + d && b[3] > z, nah = um(0).map((q) => ({ ...q, teile: q.teile.filter((t) => trifft(t.b, x0, z0, G)) })).filter((q) => q.teile.length); if (!nah.length && !um(20).length) { const p = punkt(k), q = punkt(k + 1), r = punkt(k + W), s = punkt(k + W + 1); g.tri(p, r, q); g.tri(q, r, s); continue; }
      // In der Nähe von Einschnitten folgt er dem Gelände genau (Raster wie der Boden), denn dicht darunter können Gänge liegen
      const FEIN = nah.length ? 4 : 2, eben = (x: number, z: number) => Math.min(Y(x, z) - 0.04, deep(x, z));
      const lege = (p: number[], y: (x: number, z: number) => number) => { if (p.length < 6 || Math.abs(area2(p)) < 1e-4) return; const v: number[] = []; for (let n = 0; n < p.length; n += 2) v.push(vert(p[n], p[n + 1], y(p[n], p[n + 1]), UNTEN)); for (let n = 2; n < v.length; n++) if (area2(p) > 0) g.tri(v[0], v[n], v[n - 1]); else g.tri(v[0], v[n - 1], v[n]); };
      const d = G / FEIN, ecke: number[] = [], eck = (a: number, b: number) => (ecke[b * 5 + a] ??= vert(x0 + a * d, z0 + b * d, eben(x0 + a * d, z0 + b * d), UNTEN));
      for (let b = 0; b < FEIN; b++) for (let a = 0; a < FEIN; a++) if (!nah.some((q) => q.teile.some((t) => trifft(t.b, x0 + a * d, z0 + b * d, d)))) { const p = eck(a, b), q = eck(a + 1, b), r = eck(a, b + 1); g.tri(p, r, q); g.tri(q, r, eck(a + 1, b + 1)); } else for (const oben of [true, false]) {
        const x = x0 + a * d, z = z0 + b * d; let reste = [oben ? [x, z, x + d, z, x, z + d] : [x + d, z, x + d, z + d, x, z + d]];
        for (const { c, teile, unter } of nah) for (const { t, b: tb } of teile) { if (!trifft(tb, x, z, d)) continue; const neu: number[][] = []; for (const r of reste) { let p = r; const aus: number[][] = []; for (let e = 0; e < 6 && p.length; e += 2) { const f = (e + 2) % 6; aus.push(halb(p, t[e], t[e + 1], t[f], t[f + 1], -1)); p = halb(p, t[e], t[e + 1], t[f], t[f + 1], 1); } if (p.length < 6 || Math.abs(area2(p)) < 1e-4) { neu.push(r); continue; } neu.push(...aus.filter((q) => q.length >= 6)); lege(p, (X, Z) => Math.min(eben(X, Z), profile(c.line, X, Z) - unter)); /* unter abgesenkten Plätzen können Gänge liegen */ } reste = neu; }
        for (const r of reste) lege(r, eben);
      }
    } }
  // Abgesenkte Stellen in der Höhenkarte
  for (const [key, l] of drops.cells) { const ci = Math.round(key / 1000), cj = key - ci * 1000; if (!l.length) continue; for (let j = Math.max(0, cj * 16); j < Math.min(RN, cj * 16 + 16); j++) for (let i = Math.max(0, ci * 16); i < Math.min(RN, ci * 16 + 16); i++) { const k = j * RN + i; if (raise[k]) raise[k] = (raise[k] & 128) + Math.round(drops.raise((i + 0.5) / 2, (j + 0.5) / 2) * 100); } }
  const Yc = cuts.length ? (x: number, z: number) => cutFloor(cuts, x, z) ?? Y(x, z) : Y;
  kerbs(t, g, Yc, drops, ox, oz);
  marks(t, m, Yc, ox, oz, drops);
  for (const c of cuts) if (c.art === 2) { const u = { ...t, lines: c.lines, decks: [], things: [] }, F = (x: number, z: number) => profile(c.line, x, z), leer = new Drops(u); kerbs(u, g, F, leer, ox, oz, c.tief); marks(u, m, F, ox, oz, leer); }
  return { ground: g.done(), marks: m.done(), raise };
}

/** Teil eines gewölbten Vielecks links (`seite` 1) oder rechts der Geraden von a nach b. */
function halb(p: readonly number[], ax: number, az: number, bx: number, bz: number, seite: 1 | -1): number[] {
  const o: number[] = [], d = (x: number, z: number) => ((bx - ax) * (z - az) - (bz - az) * (x - ax)) * seite;
  for (let i = 0, k = p.length - 2; i < p.length; k = i, i += 2) { const u = d(p[k], p[k + 1]), v = d(p[i], p[i + 1]); if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const t = u / (u - v); o.push(p[k] + (p[i] - p[k]) * t, p[k + 1] + (p[i + 1] - p[k + 1]) * t); } if (v >= 0) o.push(p[i], p[i + 1]); } return o;
}

/** Linienzug in Stücke von höchstens `max` m teilen. */
export function split(p: readonly number[], max: number): number[] {
  const o = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / max)); for (let k = 1; k <= n; k++) o.push(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n); }
  return o;
}

/** Bordsteine: senkrechte Kante, 14 cm breite Oberseite, davor die Rinne aus zwei Reihen Kleinpflaster. Die Fahrbahn liegt links der Laufrichtung. */
function kerbs(t: BonnTile, g: MeshOut, Y: (x: number, z: number) => number, drops: Drops, ox: number, oz: number, tief: (x: number, z: number) => number = () => 0) {
  const TOP = 0.14, RIN = 0.28;
  for (const l of t.lines) {
    if (l.kind !== LineKind.bord) continue; const p = split(l.pts.map((v) => v / 100), 3), n = p.length / 2; if (n < 2) continue;
    const closed = Math.hypot(p[0] - p[(n - 1) * 2], p[1] - p[(n - 1) * 2 + 1]) < 0.02; const at: number[][] = [];
    for (let i = 0; i < n; i++) {
      const x = p[i * 2], z = p[i * 2 + 1], a = i ? i - 1 : closed ? n - 2 : 0, b = i < n - 1 ? i + 1 : closed ? 1 : n - 1;
      let ax = x - p[a * 2], az = z - p[a * 2 + 1], bx = p[b * 2] - x, bz = p[b * 2 + 1] - z; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la > 0) { ax /= la; az /= la; } if (lb > 0) { bx /= lb; bz /= lb; } if (!la) { ax = bx; az = bz; } if (!lb) { bx = ax; bz = az; }
      let nx = az + bz, nz = -(ax + bx); const q = Math.hypot(nx, nz) || 1; nx /= q; nz /= q; const mit = Math.min(1.6, 1 / Math.max(0.3, nx * az - nz * ax)); // Gehrung, zeigt zum Gehweg
      const y = Y(x, z), up = drops.raise(x, z), X = ox + x, Z = oz + z, hx = X + nx * TOP * mit, hz = Z + nz * TOP * mit, rx = X - nx * RIN * mit, rz = Z - nz * RIN * mit;
      at.push([rx, y + 0.012, rz, X, y + 0.004, Z, y - 0.02, y + up + 0.008, hx, hz, -nx, -nz]);
    }
    for (let i = 1; i < n; i++) { // `u` = Lage im Stück (1/80 m, höchstens 3 m), daraus die Stoßfuge je Meter
      const a = at[i - 1], b = at[i], U = Math.min(255, Math.hypot(b[3] - a[3], b[5] - a[5]) * 80);
      const row = (q: number[], u: number) => { const v = (px: number, py: number, pz: number, nx: number, ny: number, nz: number, kind: number, w: number) => g.vert(px, py, pz, nx, ny, nz, kind, u, w, tief(px - ox, pz - oz)); return [v(q[0], q[1], q[2], 0, 1, 0, RINNE, 0), v(q[3], q[4], q[5], 0, 1, 0, RINNE, 255), v(q[3], q[6], q[5], q[10], 0, q[11], BORD, 0), v(q[3], q[7], q[5], q[10], 0.2, q[11], BORD, 128), v(q[3], q[7], q[5], 0, 1, 0, BORD, 140), v(q[8], q[7], q[9], 0, 1, 0, BORD, 255)]; };
      const p0 = row(a, 0), p1 = row(b, U); for (const k of [0, 2, 4]) g.quad(p0[k], p1[k], p1[k + 1], p0[k + 1]);
    }
  }
}

/** Höhe des Straßendecks unter einer Linie, die mit ihm in dieselbe Richtung (dx, dz) läuft; querende Straßen unter der Brücke bleiben unten. An der Kachelgrenze reicht ein Deck 7 m weiter. */
function deckUnter(decks: readonly Deck[], x: number, z: number, dx: number, dz: number, y: number): number {
  let best = y; const l0 = Math.hypot(dx, dz) || 1, rand = (px: number, pz: number) => Math.min(px, pz, CHUNK_SIZE - px, CHUNK_SIZE - pz) < 6.5;
  for (const d of decks) {
    if (d.kind & 15) continue; const q = d.pts;
    for (let i = 3; i < q.length; i += 3) {
      const ax = q[i - 3] / 100, az = q[i - 1] / 100, bx = q[i] / 100, bz = q[i + 2] / 100, ex = bx - ax, ez = bz - az, l = Math.hypot(ex, ez); if (l < 0.05 || Math.abs(ex * dx + ez * dz) < 0.9 * l * l0 || Math.abs((x - ax) * ez - (z - az) * ex) / l > d.w / 200) continue;
      const s = ((x - ax) * ex + (z - az) * ez) / l; if (s < (i === 3 && rand(ax, az) ? -7 : -0.1) || s > l + (i === q.length - 3 && rand(bx, bz) ? 7 : 0.1)) continue; best = Math.max(best, (q[i - 2] + ((q[i + 1] - q[i - 2]) * s) / l) / 100);
    }
  }
  return best;
}

/** Markierungen: Bänder knapp über der Fahrbahn; `aMark` = Lage quer (0…1) und Art (0 weiß, 1 gelb). */
function marks(t: BonnTile, m: MeshOut, Y: (x: number, z: number) => number, ox: number, oz: number, drops: Drops) {
  const band = (p: readonly number[], w: number, kind: number, H = Y) => {
    let L = -1, R = -1, vor = 0; const n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = p[b * 2] - p[a * 2], dz = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w * 0.5, nz = (dx / l) * w * 0.5, x = p[i * 2], z = p[i * 2 + 1];
      const g = (s: number) => { const y = H(x + nx * s, z + nz * s); return t.decks.length ? deckUnter(t.decks, x, z, dx, dz, y) : y; };
      const v = (s: number) => m.vert(ox + x + nx * s, g(s) + 0.015, oz + z + nz * s, 0, 1, 0, s * 0.5 + 0.5, kind), l1 = v(-1), r1 = v(1), h = g(0); if (i && Math.abs(h - vor) < 0.3 + 0.35 * Math.hypot(x - p[i * 2 - 2], z - p[i * 2 - 1])) m.quad(L, R, r1, l1); /* sonst hinge ein Strich vom Rand der Brücke bis auf den Boden darunter */ L = l1; R = r1; vor = h;
    }
  };
  const at = (p: readonly number[], s: number): [number, number] => { for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], l = Math.hypot(dx, dz); if (s <= l || i === p.length - 2) { const k = l ? Math.min(1, s / l) : 0; return [p[i - 2] + dx * k, p[i - 1] + dz * k]; } s -= l; } return [p[0], p[1]]; };
  const sub = (p: readonly number[], s0: number, s1: number) => { const o = [...at(p, s0)]; let s = 0; for (let i = 2; i < p.length; i += 2) { s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (s > s0 + 0.02 && s < s1 - 0.02) o.push(p[i], p[i + 1]); } o.push(...at(p, s1)); return o; };
  for (const o of t.things) { // Pfeile, Räder und Schrift: Bauraum x nach rechts, y in Fahrtrichtung
    if (o.kind !== ThingKind.bodenzeichen) continue; const f = BODEN[o.n]?.[1]; if (!f) continue; const a = (o.ry / 128) * Math.PI, s = Math.sin(a), c = Math.cos(a), x0 = o.x / 100, z0 = o.z / 100, leg = (p: readonly number[]) => p.map((_, i) => (i % 2 ? z0 + p[i] * c + p[i - 1] * s : x0 + p[i + 1] * s - p[i] * c));
    const H = /^(taktil|einstieg|richtung)/.test(BODEN[o.n][0]) ? (x: number, z: number) => { const k = drops.raise(x, z); return Y(x, z) + k + (k < KERB ? 0.04 : 0); } : Y; /* Leitfelder liegen auf dem Gehweg, alles andere auf der Fahrbahn; an der abgesenkten Kante weicht das grobe Netz um einige Zentimeter ab */ for (const q of f.striche) band(split(leg(q.p), 1.5), q.w, 0, H);
    for (const q of f.flaechen) { const p = leg(q), v: number[] = []; for (let i = 0; i < p.length; i += 2) v.push(m.vert(ox + p[i], H(p[i], p[i + 1]) + 0.015, oz + p[i + 1], 0, 1, 0, 0.5, 0)); const auf = (p[2] - p[0]) * (p[5] - p[1]) - (p[3] - p[1]) * (p[4] - p[0]) < 0; for (let i = 2; i < v.length; i++) if (auf) m.tri(v[0], v[i - 1], v[i]); else m.tri(v[0], v[i], v[i - 1]); }
  }
  for (const l of t.lines) {
    if (l.kind !== LineKind.weiss && l.kind !== LineKind.gelb && l.kind !== LineKind.zebra) continue;
    const p = l.pts.map((v) => v / 100); let len = 0; for (let i = 2; i < p.length; i += 2) len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (l.kind === LineKind.zebra) { // Balken längs zur Fahrbahn, 50 cm breit, dazwischen 50 cm
      const dx = (p[p.length - 2] - p[0]) / (len || 1), dz = (p[p.length - 1] - p[1]) / (len || 1), w = l.a / 200;
      for (let s = 0.25; s < len; s += 1) { const x = p[0] + dx * s, z = p[1] + dz * s; band(split([x - dz * w, z + dx * w, x + dz * w, z - dx * w], 2), 0.5, 0); }
      continue;
    }
    const w = l.a / 100, dash = l.b / 100, gap = dash >= 6 ? 12 : dash >= 3 ? 6 : dash === 1 ? 1 : dash * 0.5;
    if (!dash) band(split(p, 3), w, l.kind === LineKind.gelb ? 1 : 0); else for (let s = gap / 2; s + dash * 0.6 < len; s += dash + gap) band(split(sub(p, s, Math.min(len, s + dash)), 3), w, l.kind === LineKind.gelb ? 1 : 0);
  }
}
