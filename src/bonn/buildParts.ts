/**
 * Bauteile einer Bonner Kachel als ein Netz: Mauern, Zäune, Hecken, Treppen, Gleise, Brücken, Teiche und Pfosten offener Dächer. Reine
 * Rechnung, läuft im Hintergrund. `aPart` = Art, Zahl, 0, 0; `aUv` = Lage entlang und quer oder hoch (m), daraus zeichnet der Shader Muster.
 */
import { type BonnTile, type Deck, FLAECHE, Ground, type Line, LineKind, PFEILER_NULL, beckenZu } from './format';
import { scan, split } from './buildGround';
import { MeshOut, triangulate, type Geo } from './mesh';
import { profile } from './region';
import { buildTunnel } from './tunnel';

/** Wasserspiegel des Rheins in den Kacheln (cm), gleich `SEA_LEVEL`. */
const RHEIN_CM = -150;

export const Part = { glatt: 0, putz: 1, klinker: 2, bruchstein: 3, hecke: 4, stabzaun: 5, lattenzaun: 6, beton: 7, schiene: 8, schwellen: 9, rille: 10, wasser: 11, asphalt: 12, weg: 13, schotter: 14, bohlen: 15, /** Unterführungen: Betonwand mit Fugen (Zahl = Höhe · 20), Wand und Decke unter der Decke, Leuchte */ trogwand: 16, tunnel: 17, leuchte: 18, /** Zäune nach `LineKind.zaun` und Lärmschutzwand (Zahl = Höhe · 40) */ maschen: 19, matte: 20, sichtschutz: 21, jaeger: 22, streifen: 23, laerm: 24, /** Wasser eines Freibeckens (Zahl = Tiefe · 20, + 128: Bahnen auf dem Boden; Farbe = Längsrichtung) */ freibad: 25 } as const;
type C3 = [number, number, number];
type V3 = [number, number, number];

const OHNE = [0, 0, 0, 0];
/** Laub der Hecken (Liguster, Hainbuche, Thuja, Kirschlorbeer, Eibe, Feldahorn) und Holz der Zäune (braun lasiert, verwittert, grau, hell). */
const HECKE: readonly C3[] = [[74, 98, 48], [84, 106, 50], [58, 84, 40], [54, 88, 44], [46, 70, 38], [70, 94, 44], [88, 110, 56], [50, 80, 40], [64, 90, 50]], HOLZ: readonly C3[] = [[122, 92, 62], [104, 78, 56], [132, 122, 108], [148, 116, 78], [92, 70, 54]];
/** Sammler mit den üblichen Formen. */
export class Kit {
  readonly m = new MeshOut({ color: ['u8n', 3], aPart: ['u8', 4], aUv: ['f', 2] });
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, col: C3, kind: number, uv: [number, number, number, number], k = 0, tief = OHNE) {
    const v = (p: V3, u: number, w: number, i: number) => this.m.vert(...p, ...n, ...col, kind, k, 0, tief[i], u, w);
    this.m.quad(v(a, uv[0], uv[1], 0), v(b, uv[2], uv[1], 1), v(c, uv[2], uv[3], 2), v(d, uv[0], uv[3], 3));
  }
  box(x: number, y: number, z: number, hx: number, h: number, hz: number, ax: number, az: number, col: C3, kind: number) { // (ax, az) = Richtung der x-Achse
    const P = (u: number, v: number, w: number): V3 => [x + ax * u * hx - az * w * hz, y + v * h, z + az * u * hx + ax * w * hz];
    for (const s of [1, -1]) { this.quad(P(-s, 0, s), P(s, 0, s), P(s, 1, s), P(-s, 1, s), [-az * s, 0, ax * s], col, kind, [0, 0, 2 * hx, h]); this.quad(P(s, 0, s), P(s, 0, -s), P(s, 1, -s), P(s, 1, s), [ax * s, 0, az * s], col, kind, [0, 0, 2 * hz, h]); }
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), [0, 1, 0], col, kind, [0, 0, 2 * hx, 2 * hz]);
  }
  /** Runde Stütze. */
  rund(x: number, y: number, z: number, r: number, h: number, col: C3) {
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28319, b = ((i + 1) / 14) * 6.28319, m = (a + b) / 2, P = (w: number, q: number): V3 => [x + Math.cos(w) * r, q, z + Math.sin(w) * r]; this.quad(P(b, y), P(a, y), P(a, y + h), P(b, y + h), [Math.cos(m), 0, Math.sin(m)], col, Part.beton, [0, 0, 0.2, h]); }
  }
  /** Schüttstein: fünfeckig, nach oben schmaler, jede Fläche mit eigener Neigung. */
  stein(x: number, y: number, z: number, r: number, h: number, zufall: (i: number) => number, col: C3) {
    const P = (i: number, k: number, up: number): V3 => { const a = ((i % 5) / 5) * 6.2832 + zufall(1) * 6.28, q = r * k * (0.72 + 0.5 * zufall(i % 5 + 2)); return [x + Math.cos(a) * q, y + up * (0.8 + 0.4 * zufall(i % 5 + 8)), z + Math.sin(a) * q * 0.8]; };
    const top: V3 = [x + (zufall(14) - 0.5) * r * 0.5, y + h, z + (zufall(15) - 0.5) * r * 0.5], face = (a: V3, b: V3, c: V3, d: V3) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; this.quad(a, b, c, d, [n[0] / l, n[1] / l, n[2] / l], col, 0, [0, 0, 1, 1]); };
    for (let i = 0; i < 5; i++) { const a = P(i, 1.1, -0.3), b = P(i + 1, 1.1, -0.3), c = P(i + 1, 0.8, h * 0.62), d = P(i, 0.8, h * 0.62); face(b, a, d, c); face(c, d, top, top); }
  }
  /** Band entlang einer Linie: Querschnitt als Folge von (quer, Höhe) mit Normale je Stück. */
  sweep(p: readonly number[], y: readonly number[], prof: readonly { o: [number, number]; q: [number, number]; n: [number, number]; col: C3; kind: number; k?: number; v?: [number, number] }[]) {
    const n = p.length / 2; let s = 0; const side = (i: number): [number, number, number] => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = p[b * 2] - p[a * 2], dz = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(dx, dz) || 1; let mit = 1; if (i > 0 && i < n - 1) { const ex = p[i * 2] - p[a * 2], ez = p[i * 2 + 1] - p[a * 2 + 1], el = Math.hypot(ex, ez) || 1; mit = 1 / Math.max(0.5, (ex * dx + ez * dz) / (el * l)); } return [-dz / l, dx / l, mit]; };
    for (let i = 1; i < n; i++) {
      const [ax, az, am] = side(i - 1), [bx, bz, bm] = side(i), l = Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]), tx = -(az + bz) / 2, tz = (ax + bx) / 2; void tx; void tz;
      const A = (o: number, h: number): V3 => [p[i * 2 - 2] + ax * o * am, y[i - 1] + h, p[i * 2 - 1] + az * o * am], B = (o: number, h: number): V3 => [p[i * 2] + bx * o * bm, y[i] + h, p[i * 2 + 1] + bz * o * bm];
      for (const f of prof) { const nx = ((ax + bx) / 2) * f.n[0], nz = ((az + bz) / 2) * f.n[0], v = f.v ?? [f.o[1], f.q[1]]; this.quad(A(...f.o), B(...f.o), B(...f.q), A(...f.q), [nx, f.n[1], nz], f.col, f.kind, [s, v[0], s + l, v[1]], f.k); }
      s += l;
    }
  }
}

const hash = (x: number, z: number) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };

export function buildParts(t: BonnTile, Y: (x: number, z: number) => number, posts: readonly number[], ox: number, oz: number): Geo {
  const k = new Kit(), world = (p: readonly number[]) => p.map((v, i) => v + (i % 2 ? oz : ox)), H = (p: readonly number[]) => { const o: number[] = []; for (let i = 0; i < p.length; i += 2) o.push(Y(p[i], p[i + 1])); return o; };
  buildTunnel(k, t, Y, ox, oz);
  for (const c of t.cuts) { if (!c.lines.length) continue; const line = c.line.map((v) => v / 100), F = (x: number, z: number) => profile(line, x, z); for (const l of c.lines) if (l.kind === LineKind.gleis) tracks(k, l.pts.map((v) => v / 100), l.b === 1, F, ox, oz); else if (l.kind === LineKind.draht) draht(k, l.pts.map((v) => v / 100), 0, F, ox, oz, c.art === 2 ? c.dach / 100 - 0.12 : DRAHT); }
  for (const l of t.lines) {
    const raw = l.pts.map((v) => v / 100); if (raw.length < 4) continue; const seed = hash(raw[0], raw[1]);
    switch (l.kind) {
      case LineKind.mauer: {
        const p = split(raw, 3), roh = H(p), y = krone(p, roh), t = 0.3 + Math.max(...y.map((v, i) => v - roh[i])), h = l.a / 100, laut = l.b === 4, w = laut ? 0.09 : l.b === 2 ? 0.22 : 0.13, kind: number = laut ? Part.laerm : l.b === 3 ? Part.beton : l.b === 2 ? Part.bruchstein : l.b === 1 ? Part.klinker : seed < 0.3 ? Part.bruchstein : Part.putz;
        const c: C3 = laut ? (seed < 0.55 ? [92, 112, 88] : seed < 0.8 ? [150, 152, 148] : [128, 104, 78]) : kind === Part.beton ? (seed < 0.5 ? [168, 158, 138] : [150, 148, 142]) : kind === Part.klinker ? [128, 72, 56] : kind === Part.bruchstein ? [150, 140, 122] : seed < 0.6 ? [205, 198, 182] : [186, 182, 172], cap: C3 = [138, 134, 126], q = w + 0.05;
        k.sweep(world(p), y, [
          { o: [w, -t], q: [w, h], n: [1, 0], col: c, kind, k: Math.min(255, Math.round(h * 40)) }, { o: [-w, h], q: [-w, -t], n: [-1, 0], col: c, kind, k: Math.min(255, Math.round(h * 40)) },
          { o: [q, h], q: [q, h + 0.07], n: [1, 0], col: cap, kind: Part.beton }, { o: [-q, h + 0.07], q: [-q, h], n: [-1, 0], col: cap, kind: Part.beton }, { o: [q, h + 0.07], q: [-q, h + 0.07], n: [0, 1], col: cap, kind: Part.beton, v: [0, 2 * q] },
        ]); ends(k, world(p), y, w, h, c, kind); break;
      }
      case LineKind.hecke: {
        const p = split(raw, 2), y = H(p), h = l.a / 100, w = Math.max(0.3, l.b / 200), c: C3 = HECKE[Math.floor(seed * 97) % HECKE.length];
        const o = w * 0.93, f = Math.min(0.11, h * 0.2), e = h - f, u = o - f; // geschnittene Hecke: unten breiter, Kanten gebrochen
        k.sweep(world(p), y, [{ o: [w, -0.1], q: [o, e], n: [1, 0.1], col: c, kind: Part.hecke }, { o: [-o, e], q: [-w, -0.1], n: [-1, 0.1], col: c, kind: Part.hecke }, { o: [o, e], q: [u, h], n: [0.7, 0.7], col: c, kind: Part.hecke }, { o: [-u, h], q: [-o, e], n: [-0.7, 0.7], col: c, kind: Part.hecke }, { o: [u, h], q: [-u, h], n: [0, 1], col: c, kind: Part.hecke, v: [h, h + 2 * u] }]);
        ends(k, world(p), y, o, h, c, Part.hecke, f); break;
      }
      case LineKind.zaun: case LineKind.gelaender: {
        const p = split(raw, 3), y = H(p), h = l.a / 100, art = l.kind === LineKind.gelaender || l.b === 1 || (!l.b && seed < 0.82) ? Part.stabzaun : [Part.lattenzaun, 0, Part.maschen, Part.matte, Part.sichtschutz, Part.jaeger, Part.streifen, Part.lattenzaun][l.b] ?? Part.stabzaun;
        const c: C3 = art === Part.stabzaun ? (seed < 0.25 ? [52, 74, 58] : [58, 62, 66]) : art === Part.maschen ? (seed < 0.7 ? [62, 88, 66] : [150, 154, 154]) : art === Part.matte || art === Part.streifen ? (seed < 0.45 ? [48, 70, 54] : [54, 58, 62]) : HOLZ[Math.floor(seed * 89) % HOLZ.length];
        k.sweep(world(p), y, [{ o: [0, 0], q: [0, h], n: [1, 0], col: c, kind: art, k: Math.min(255, Math.round(h * 40)) }]); break;
      }
      case LineKind.schutzplanke: schutzplanke(k, raw, l.a / 100, l.b, Y, ox, oz); break;
      case LineKind.treppe: stairs(k, raw, l.a / 200, Y, ox, oz); break;
      case LineKind.gleis: tracks(k, raw, l.b === 1, Y, ox, oz, undefined, l.a === 2); break;
      case LineKind.draht: draht(k, raw, l.a, Y, ox, oz); break;
      case LineKind.fahrmast: fahrmast(k, raw, l.a, Y, ox, oz); break;
      case LineKind.pfeiler: pfeiler(k, l, Y, ox, oz); break;
    }
  }
  for (const d of t.decks) if ((d.kind & 15) === 3) woodDeck(k, d, Y, waterAt(t), ox, oz); else { deck(k, d, Y, ox, oz); if ((d.kind & 15) === 2 || (d.kind & 15) === 5 || (d.kind & 15) === 7) { const q = deckLine(d.pts); tracks(k, q.p, (d.kind & 15) === 5, Y, ox, oz, q.y, (d.kind & 15) === 7); draht(k, q.p, 0, Y, ox, oz, DRAHT, q.y); } }
  // Rheinufer: einzelne große Steine auf der Schüttung, am flachen Kiesstrand nur wenige
  for (const a of t.areas) if (a.kind === Ground.steinwurf) scan(a.rings.map((r) => r.map((v) => v / 100)), 1.9, 131, (i0, i1, j) => {
    for (let i = i0; i <= i1; i++) {
      const X = ox + i * 1.9, Z = oz + j * 1.9, w = (n: number) => hash(X + n * 3.7, Z - n * 1.3), x = (i + 0.1 + 0.8 * w(20)) * 1.9, z = (j + 0.1 + 0.8 * w(21)) * 1.9; if (x < 0.6 || z < 0.6 || x > 247.4 || z > 247.4) continue;
      const y = Y(x, z), f = Math.hypot(Y(x + 1, z) - y, Y(x, z + 1) - y); if (y < -2.2 || w(22) > (f > 0.22 ? 0.92 : 0.12)) continue; const g = 0.3 + 0.5 * w(23) * w(24) + (f > 0.22 ? 0.12 : 0), s = 0.72 + 0.42 * w(25), nass = y < -0.9 ? 0.62 : 1;
      k.stein(ox + x, y - 0.06, oz + z, g, g * (0.55 + 0.4 * w(26)), w, [178 * s * nass, 170 * s * nass, 154 * s * nass]);
    }
  });
  for (const w of t.water) {
    if (w.y === RHEIN_CM) continue; // den Rhein zeichnet die große Wasserfläche: zwei Flächen auf gleicher Höhe flimmern aus der Ferne grün
    const bad = beckenZu(t.cuts, w), l = bad?.line ?? [], e = l.length - 3, len = bad ? Math.hypot(l[e] - l[0], l[e + 2] - l[2]) : 1, ax = bad ? (l[e] - l[0]) / len : 1, az = bad ? (l[e + 2] - l[2]) / len : 0, tief = bad ? (w.y - l[1]) / 100 : 0, zahl = Math.round(tief * 20) + (e > 3 ? 128 : 0), uv = (x: number, z: number): [number, number] => (bad ? [(x - l[0] / 100) * ax + (z - l[2] / 100) * az, (z - l[2] / 100) * ax - (x - l[0] / 100) * az] : [x, z]);
    const { pts, tris } = triangulate(w.rings.map((r) => r.map((v) => v / 100))), id: number[] = []; for (let i = 0; i < pts.length; i += 2) id.push(k.m.vert(ox + pts[i], w.y / 100, oz + pts[i + 1], 0, 1, 0, ...(bad ? [Math.round(ax * 127) + 128, Math.round(az * 127) + 128, 128, Part.freibad, zahl] : [60, 84, 78, Part.wasser, 0]) as [number, number, number, number, number], 0, 0, ...uv(pts[i], pts[i + 1]))); for (let i = 0; i < tris.length; i += 3) { const a = tris[i] * 2, b = tris[i + 1] * 2, c = tris[i + 2] * 2, s = (pts[b] - pts[a]) * (pts[c + 1] - pts[a + 1]) - (pts[b + 1] - pts[a + 1]) * (pts[c] - pts[a]); if (s > 0) k.m.tri(id[tris[i]], id[tris[i + 2]], id[tris[i + 1]]); else k.m.tri(id[tris[i]], id[tris[i + 1]], id[tris[i + 2]]); } }
  for (let i = 0; i < posts.length; i += 4) { const y = Math.min(posts[i + 1], Y(posts[i] - ox, posts[i + 2] - oz)) - 0.1; k.box(posts[i], y, posts[i + 2], 0.07, posts[i + 1] + posts[i + 3] - y, 0.07, 1, 0, [120, 124, 127], Part.glatt); }
  return k.m.done();
}

/** Schutzplanke: gewellter Holm (Bit 1 rechts, Bit 2 links der Linie) an Pfosten alle 4 m, verzinkt. */
function schutzplanke(k: Kit, raw: number[], h: number, seiten: number, Y: (x: number, z: number) => number, ox: number, oz: number) {
  const p = split(raw, 4), w = p.map((v, i) => v + (i % 2 ? oz : ox)), y: number[] = []; for (let i = 0; i < p.length; i += 2) y.push(Y(p[i], p[i + 1])); const zink: C3 = [168, 174, 178], schatten: C3 = [132, 138, 143];
  const H = [0, 0.045, 0.115, 0.155, 0.195, 0.265, 0.31].map((v) => h - 0.31 + v), T = [0.09, 0.155, 0.155, 0.095, 0.155, 0.155, 0.09]; // Profil mit zwei Wellen
  for (const s of [seiten & 1 ? 1 : 0, seiten & 2 ? -1 : 0]) if (s) k.sweep(w, y, H.slice(1).flatMap((b, i) => { const a = H[i], m = T[i + 1] - T[i], l = Math.hypot(b - a, m) || 1, n: [number, number] = [(s * (b - a)) / l, -m / l], vor = { o: [s * T[i], a] as [number, number], q: [s * T[i + 1], b] as [number, number] }, hin = { o: [s * T[i + 1], b] as [number, number], q: [s * T[i], a] as [number, number] }; return [{ ...(s > 0 ? vor : hin), n, col: zink, kind: Part.glatt }, { ...(s > 0 ? hin : vor), n: [-n[0], -n[1]] as [number, number], col: schatten, kind: Part.glatt }]; }));
  for (let i = 0; i < y.length; i++) { const a = Math.max(0, i - 1) * 2, b = Math.min(y.length - 1, i + 1) * 2, dx = w[b] - w[a], dz = w[b + 1] - w[a + 1], l = Math.hypot(dx, dz) || 1; k.box(w[i * 2], y[i] - 0.2, w[i * 2 + 1], 0.03, h + 0.17, 0.05, dx / l, dz / l, schatten, Part.glatt); for (const s of [seiten & 1 ? 1 : 0, seiten & 2 ? -1 : 0]) if (s) k.box(w[i * 2] - (dz / l) * s * 0.07, y[i] + h - 0.24, w[i * 2 + 1] + (dx / l) * s * 0.07, 0.04, 0.16, 0.03, dx / l, dz / l, schatten, Part.glatt); }
}

/** Stirnseiten eines Linienzugs, `fase` = gebrochene Kante oben. */
function ends(k: Kit, p: number[], y: number[], w: number, h: number, c: C3, kind: number, fase = 0) {
  const n = p.length / 2; for (const [i, j] of [[0, 1], [n - 1, n - 2]]) { const dx = p[i * 2] - p[j * 2], dz = p[i * 2 + 1] - p[j * 2 + 1], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, x = p[i * 2], z = p[i * 2 + 1]; const e = h - fase, u = w - fase; k.quad([x + uz * w, y[i] - 0.3, z - ux * w], [x - uz * w, y[i] - 0.3, z + ux * w], [x - uz * w, y[i] + e, z + ux * w], [x + uz * w, y[i] + e, z - ux * w], [ux, 0, uz], c, kind, [0, -0.3, 2 * w, e]);
    if (fase) k.quad([x + uz * w, y[i] + e, z - ux * w], [x - uz * w, y[i] + e, z + ux * w], [x - uz * u, y[i] + h, z + ux * u], [x + uz * u, y[i] + h, z - ux * u], [ux, 0, uz], c, kind, [0, e, 2 * w, h]); }
}

/** Fußhöhe einer Mauer, deren Krone ruhig durchläuft: An einer Stützmauer springt das Gelände zwischen oben und unten. */
function krone(p: number[], y: number[]): number[] {
  const s = [0]; for (let i = 1; i < y.length; i++) s.push(s[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]));
  const um = (q: number[], i: number) => q.filter((_, j) => Math.abs(s[j] - s[i]) < 7), hoch = y.map((v, i) => Math.min(v + 2.6, Math.max(...um(y, i)))); return hoch.map((_, i) => { const u = um(hoch, i); return Math.max(y[i], u.reduce((a, b) => a + b, 0) / u.length); });
}

/** Treppe entlang einer Linie: Stufen folgen dem Hang, 16 cm hoch; flache Stücke bleiben Podest. */
/** Treppe. Quer zum Hang richtet sich jede Stufe nach der Bergseite (höchstens 45 cm über der Wegmitte), sonst sticht dort das Gelände durch. */
function stairs(k: Kit, raw: number[], w: number, H: (x: number, z: number) => number, ox: number, oz: number) {
  const p = split(raw, 0.32), n = p.length / 2, Y = (x: number, z: number, i = 0) => { const a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2, dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], l = Math.hypot(dx, dz) || 1, m = H(x, z); return Math.min(m + 0.45, Math.max(m, H(x + (dz / l) * w, z - (dx / l) * w), H(x - (dz / l) * w, z + (dx / l) * w))); }; if (Math.abs(Y(p[0], p[1]) - Y(p[(n - 1) * 2], p[(n - 1) * 2 + 1], n - 1)) < 0.25) return; const c: C3 = [158, 152, 142];
  let level = Y(p[0], p[1]) + 0.03; const up = Y(p[(n - 1) * 2], p[(n - 1) * 2 + 1], n - 1) > level;
  for (let i = 1; i < n; i++) {
    const ax = p[i * 2 - 2], az = p[i * 2 - 1], bx = p[i * 2], bz = p[i * 2 + 1], g = up ? Y(bx, bz, i) + 0.03 : Y(ax, az, i - 1) + 0.03; if (Math.abs(g - level) > 0.12) level = up ? Math.max(level, g) : Math.min(level, g);
    const l = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l, top = Math.max(level, Y((ax + bx) / 2, (az + bz) / 2, i) + 0.02); k.box(ox + (ax + bx) / 2, top - 0.5, oz + (az + bz) / 2, l / 2 + 0.005, 0.5, w, ux, uz, c, Part.beton);
  }
}

/** Gleis: im Pflaster nur zwei Rillenschienen, sonst Schwellen und aufrechte Schienen. */
function tracks(k: Kit, raw: number[], flush: boolean, Y: (x: number, z: number) => number, ox: number, oz: number, hoehe?: number[], /** Meterspur mit Zahnstange */ zahn = false) {
  const p = hoehe ? raw : split(raw, 4), w = p.map((v, i) => v + (i % 2 ? oz : ox)), steel: C3 = [150, 152, 154], rust: C3 = [104, 78, 60], G = zahn ? 0.5 : 0.7175, B = zahn ? 0.95 : 1.3, y: number[] = hoehe ?? [];
  if (!hoehe) for (let i = 0; i < p.length; i += 2) { const a = Math.max(0, i - 2), b = Math.min(p.length - 2, i + 2), dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], l = Math.hypot(dx, dz) || 1, q = flush ? 0.8 : 1.3, m = Y(p[i], p[i + 1]); y.push([-q, q].reduce((h, s) => { const v = Y(p[i] + (dz / l) * s, p[i + 1] - (dx / l) * s); return v > h && v < m + 0.3 ? v : h; }, m)); } // höher liegt nur die Kante eines Bahnsteigs
  if (flush) { for (const s of [-1, 1]) k.sweep(w, y, [{ o: [s * G + 0.075, 0.014], q: [s * G - 0.075, 0.014], n: [0, 1], col: steel, kind: Part.rille, v: [0, 1] }]); return; }
  k.sweep(w, y, [{ o: [B, 0.05], q: [-B, 0.05], n: [0, 1], col: [122, 112, 100], kind: Part.schwellen, v: [0, 2 * B] }]);
  if (zahn) for (const s of [-1, 1]) k.sweep(w, y, [{ o: [s * 0.07 + 0.02, 0.05], q: [s * 0.07 + 0.02, 0.24], n: [1, 0], col: rust, kind: Part.glatt }, { o: [s * 0.07 - 0.02, 0.24], q: [s * 0.07 - 0.02, 0.05], n: [-1, 0], col: rust, kind: Part.glatt }, { o: [s * 0.07 + 0.02, 0.24], q: [s * 0.07 - 0.02, 0.24], n: [0, 1], col: steel, kind: Part.schiene, v: [0, 1] }]); // Riggenbach-Leiterstange
  for (const s of [-1, 1]) k.sweep(w, y, [{ o: [s * G + 0.036, 0.2], q: [s * G - 0.036, 0.2], n: [0, 1], col: steel, kind: Part.schiene, v: [0, 1] }, { o: [s * G + 0.05, 0.05], q: [s * G + 0.036, 0.2], n: [1, 0.2], col: rust, kind: Part.glatt }, { o: [s * G - 0.036, 0.2], q: [s * G - 0.05, 0.05], n: [-1, 0.2], col: rust, kind: Part.glatt }]);
}

/** Höhe des Fahrdrahts über dem Gleis (Straßen- und Stadtbahn, Eisenbahn) und der Masten. */
const DRAHT = 5.5, OBEN = [6.9, 8];
/** Fahrdraht über einem Gleis, bei der Eisenbahn darüber das Tragseil. */
function draht(k: Kit, raw: number[], bahn: number, Y: (x: number, z: number) => number, ox: number, oz: number, hoch = DRAHT, hoehe?: number[]) {
  const p = hoehe ? raw : split(raw, 8), w = p.map((v, i) => v + (i % 2 ? oz : ox)), c: C3 = [30, 32, 34], y = hoehe ?? Array.from({ length: p.length / 2 }, (_, i) => Y(p[i * 2], p[i * 2 + 1]));
  if (!hoehe) { // An Brückenköpfen fällt das Gelände unter dem Gleis steil ab; der Draht folgt höchstens 7 % Gefälle
    const n = y.length, d = (i: number) => 0.07 * Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - d(i)); for (let i = n - 1; i > 0; i--) y[i - 1] = Math.max(y[i - 1], y[i] - d(i));
  }
  for (const h of bahn ? [hoch, hoch + 1.25] : [hoch]) k.sweep(w, y, [{ o: [0, h - 0.014], q: [0, h + 0.014], n: [1, 0], col: c, kind: Part.glatt }, { o: [0.014, h], q: [-0.014, h], n: [0, -1], col: c, kind: Part.glatt }]);
}
/** Mast neben dem Gleis mit Ausleger, Seitenhalter und Isolatoren. */
function fahrmast(k: Kit, [mx, mz, gx, gz]: number[], bahn: number, Y: (x: number, z: number) => number, ox: number, oz: number) {
  const y = Y(mx, mz), g = Math.max(Y(gx, gz), y - 1), l = Math.hypot(gx - mx, gz - mz) || 1, ax = (gx - mx) / l, az = (gz - mz) / l, X = ox + mx, Z = oz + mz, grau: C3 = bahn ? [118, 124, 122] : [92, 100, 104], iso: C3 = [120, 70, 48], arm = g + DRAHT + (bahn ? 1.25 : 0.85), top = Math.max(y + OBEN[bahn], arm + 0.5);
  k.box(X, y - 0.3, Z, 0.24, 0.42, 0.24, ax, az, [150, 147, 140], Part.beton); k.box(X, y, Z, bahn ? 0.13 : 0.1, top - y, bahn ? 0.16 : 0.1, ax, az, grau, Part.glatt);
  const quer = (a: number, b: number, h: number, r: number, c: C3) => k.box(X + ax * (a + b) / 2, h - r, Z + az * (a + b) / 2, (b - a) / 2, 2 * r, r, ax, az, c, Part.glatt); // Stück des Auslegers von a bis b Meter vor dem Mast
  quer(0.1, 0.42, arm, 0.055, iso); quer(0.42, l + 0.25, arm, 0.032, grau); quer(0.1, 0.42, g + DRAHT + 0.14, 0.05, iso); quer(0.42, l, g + DRAHT + 0.14, 0.022, grau);
  k.box(ox + gx, g + DRAHT, oz + gz, 0.02, arm - g - DRAHT, 0.02, ax, az, grau, Part.glatt);
}

/** Achse eines Decks in Schritten von höchstens 4 m: Lage [x, z, …] und Höhe. */
function deckLine(q: readonly number[]) {
  const p: number[] = [], y: number[] = [];
  for (let i = 3; i < q.length; i += 3) { const ax = q[i - 3] / 100, ay = q[i - 2] / 100, az = q[i - 1] / 100, bx = q[i] / 100, by = q[i + 1] / 100, bz = q[i + 2] / 100, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4)); for (let j = i === 3 ? 0 : 1; j <= n; j++) { p.push(ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n); y.push(ay + ((by - ay) * j) / n); } }
  return { p, y };
}
/** Wasserspiegel (m) an einer Stelle der Kachel, null an Land. */
const waterAt = (t: BonnTile) => (x: number, z: number): number | null => {
  for (const w of t.water) { let on = false; for (const r of w.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const az = r[i + 1] / 100, bz = r[j + 1] / 100; if (az > z !== bz > z && x < ((r[j] / 100 - r[i] / 100) * (z - az)) / (bz - az) + r[i] / 100) on = !on; } if (on) return w.y / 100; }
  return null;
};
/** Holzbrücke: Bohlen quer auf zwei Trägern, dunkles Stabgeländer mit Handlauf, Joche mit Betonköpfen im Wasser. */
function woodDeck(k: Kit, d: Deck, Y: (x: number, z: number) => number, W: (x: number, z: number) => number | null, ox: number, oz: number) {
  if (d.pts.length < 6) return; const { p, y } = deckLine(d.pts), world = p.map((v, i) => v + (i % 2 ? oz : ox)), w = d.w / 200, wood: C3 = [134, 112, 90], beam: C3 = [74, 60, 48], dark: C3 = [38, 34, 33], n = [1, -1];
  k.sweep(world, y, [{ o: [w, 0.02], q: [-w, 0.02], n: [0, 1], col: wood, kind: Part.bohlen, v: [0, 2 * w] }, { o: [-w, -0.06], q: [w, -0.06], n: [0, -1], col: beam, kind: Part.bohlen, v: [0, 2 * w] },
    ...n.flatMap((s) => [{ o: [s * w, s > 0 ? -0.06 : 0.02] as [number, number], q: [s * w, s > 0 ? 0.02 : -0.06] as [number, number], n: [s, 0] as [number, number], col: wood, kind: Part.glatt }, ...n.map((f) => ({ o: [s * (w - 0.22) + f * 0.08, f > 0 ? -0.42 : -0.06] as [number, number], q: [s * (w - 0.22) + f * 0.08, f > 0 ? -0.06 : -0.42] as [number, number], n: [f, 0] as [number, number], col: beam, kind: Part.glatt }))])]);
  for (const s of n) if (!(d.kind & (s > 0 ? 16 : 32))) k.sweep(world, y, [{ o: [s * (w - 0.05), 0.02], q: [s * (w - 0.05), 1.12], n: [1, 0], col: dark, kind: Part.stabzaun, k: 44, v: [0, 1.1] }, { o: [s * (w - 0.05) + 0.045, 1.13], q: [s * (w - 0.05) - 0.045, 1.13], n: [0, 1], col: dark, kind: Part.glatt }]);
  let run = 6; for (let i = 1; i < y.length - 1; i++) {
    const dx = p[i * 2] - p[i * 2 - 2], dz = p[i * 2 + 1] - p[i * 2 - 1], l = Math.hypot(dx, dz) || 1, x = p[i * 2], z = p[i * 2 + 1], g = Y(x, z), h = y[i] - 0.42 - g; run += l; if (run < 11 || h < 0.5) continue; run = 0;
    const ax = dx / l, az = dz / l, wet = W(x, z); k.box(ox + x, y[i] - 0.62, oz + z, 0.12, 0.2, w + 0.1, ax, az, beam, Part.glatt);
    for (const s of n) { k.box(ox + x - az * s * (w - 0.35), g - 0.4, oz + z + ax * s * (w - 0.35), 0.14, h + 0.3, 0.14, ax, az, beam, Part.glatt); if (wet !== null) k.box(ox + x - az * s * (w + 1.5), wet - 0.25, oz + z + ax * s * (w + 1.5), 0.42, 0.42, 1.5, ax, az, [152, 148, 138], Part.beton); }
  }
}

/** Brücke: Platte mit Kappen, Geländer und Pfeilern; Rampen und Widerlager sind bis zum Boden geschlossen. Bit 64: Das Tragwerk steht als Modell darunter (`bruecken.ts`), hier nur Belag und blaues Geländer. */
function deck(k: Kit, d: Deck, Y: (x: number, z: number) => number, ox: number, oz: number) {
  if (d.pts.length < 6) return; const { p, y } = deckLine(d.pts), art = d.kind & 15, foot = art === 1 || art === 4, red = art === 4, street = art === 0 || art === 5, zu = (s: number) => art === 6 || !!(d.kind & (s > 0 ? 16 : 32)); // zu = Nachbardeck schließt an
  const world = p.map((v, i) => v + (i % 2 ? oz : ox)), w = d.w / 200, trag = !!(d.kind & 64), T = trag ? 0.3 : foot ? 0.45 : 1.1, con: C3 = art === 7 ? [150, 140, 122] : [168, 164, 156], top = street ? Part.asphalt : red || art === 6 ? Part.beton : trag && foot ? Part.beton : foot ? Part.weg : Part.schotter, cap = foot ? 0.12 : 0.3, R = zu(1) ? w : w - cap, L = zu(-1) ? -w : cap - w;
  k.sweep(world, y, [
    { o: [R, 0], q: [L, 0], n: [0, 1], col: street ? [92, 95, 99] : red ? [176, 165, 145] : art === 6 ? con : trag && foot ? [150, 150, 146] : foot ? [148, 142, 132] : [128, 120, 110], kind: top, v: [0, R - L] },
    ...[1, -1].flatMap((s) => zu(s) ? [{ o: [s * w, s > 0 ? -T : 0] as [number, number], q: [s * w, s > 0 ? 0 : -T] as [number, number], n: [s, 0] as [number, number], col: con, kind: Part.beton }] : [{ o: [s > 0 ? w : -w + cap, 0.18] as [number, number], q: [s > 0 ? w - cap : -w, 0.18] as [number, number], n: [0, 1] as [number, number], col: con, kind: Part.beton, v: [0, cap] as [number, number] },
      { o: [s * w, s > 0 ? -T : 0.18] as [number, number], q: [s * w, s > 0 ? 0.18 : -T] as [number, number], n: [s, 0] as [number, number], col: con, kind: Part.beton }, { o: [s * (w - cap), s > 0 ? 0.18 : 0] as [number, number], q: [s * (w - cap), s > 0 ? 0 : 0.18] as [number, number], n: [-s, 0] as [number, number], col: con, kind: Part.beton }]),
    { o: [-w, -T], q: [w, -T], n: [0, -1], col: [140, 136, 130], kind: Part.beton, v: [0, 2 * w] },
  ]);
  if (trag && art === 7) return; // auch das Geländer gehört zum Modell
  for (const s of [1, -1]) if (!zu(s)) k.sweep(world, y, [{ o: [s * (w - 0.12), 0.18], q: [s * (w - 0.12), 1.23], n: [1, 0], col: red ? [172, 62, 58] : trag ? [86, 126, 156] : [70, 82, 92], kind: Part.stabzaun, k: 42, v: [0, 1.05] }, ...(red || trag ? [{ o: [s * (w - 0.12) + 0.05, 1.25] as [number, number], q: [s * (w - 0.12) - 0.05, 1.25] as [number, number], n: [0, 1] as [number, number], col: (red ? [178, 70, 64] : [96, 138, 168]) as C3, kind: Part.glatt }] : [])]);
  if (trag) return;
  if (!foot) for (let i = 1; i < y.length; i++) { // Hohlraum unter 2,2 m: Stützwand bis zum Boden
    const ax = p[i * 2 - 2], az = p[i * 2 - 1], bx = p[i * 2], bz = p[i * 2 + 1], g = Math.min(Y(ax, az), Y(bx, bz)), u = Math.min(y[i], y[i - 1]) - T + 0.05, l = Math.hypot(bx - ax, bz - az); if (l < 0.05 || u - g < 0.02 || u - g > 2.2) continue;
    k.box(ox + (ax + bx) / 2, g - 1, oz + (az + bz) / 2, l / 2 + 0.02, u - g + 1, w - 0.06, (bx - ax) / l, (bz - az) / l, con, Part.beton);
  }
}
/** Halbe Dicke eines Brückenpfeilers (m). */
const PFEILER = 0.45;
/** Platz unter der A 562 an der Haltestelle Rheinaue: Dort stehen runde weiße Stützen. */
const amRheinauenplatz = (x: number, z: number) => { const a = x + 7362.3, b = z - 2252.7, s = b * 0.87679 - a * 0.48088; return s > -160 && s < -66 && Math.abs(a * 0.87679 + b * 0.48088) < 40; };
/** Pfeiler einer Brücke (`LineKind.pfeiler`): Stützen bis zur Unterkante `a`, zwei davon verbindet ein Querbalken. */
function pfeiler(k: Kit, l: Line, Y: (x: number, z: number) => number, ox: number, oz: number) {
  const p = l.pts.map((v) => v / 100), oben = l.a / 100 - PFEILER_NULL, con: C3 = [168, 164, 156], q = p.slice(2), dx = q.length ? q[0] - p[0] : 1, dz = q.length ? q[1] - p[1] : 0, n = Math.hypot(dx, dz) || 1, ax = dx / n, az = dz / n, balken = q.length ? 0.7 : 0;
  for (let i = 0; i < p.length; i += 2) { const g = Y(p[i], p[i + 1]) - 0.5; if (amRheinauenplatz(ox + p[i], oz + p[i + 1])) { k.rund(ox + p[i], g, oz + p[i + 1], PFEILER, oben - balken - g, [214, 211, 203]); continue; } k.box(ox + p[i], g, oz + p[i + 1], PFEILER, oben - balken - g, PFEILER, ax, az, con, Part.beton); }
  if (balken) k.box(ox + p[0] + dx / 2, oben - balken, oz + p[1] + dz / 2, n / 2 + 0.75, balken, 0.55, ax, az, con, Part.beton);
}
/** Hindernisse der Brücken (cm): Geländer, damit niemand seitlich hinunterfällt, und Pfeiler. Das Geländer ist nach außen dicker als gezeichnet, sonst schlüpft ein schneller Wagen hindurch. */
export function brueckenkoerper(t: Pick<BonnTile, 'decks' | 'lines'>, Y: (x: number, z: number) => number): { base: number; top: number; ring: number[]; unten?: number }[] {
  const out: { base: number; top: number; ring: number[]; unten?: number }[] = [];
  for (const d of t.decks) {
    const art = d.kind & 15; if (art === 6 || d.pts.length < 6) continue; const { p, y } = deckLine(d.pts), w = d.w / 200;
    for (const s of [1, -1]) if (!(d.kind & (s > 0 ? 16 : 32))) for (let i = 1, v = 0; i < y.length; v = i++) {
      // gerade Stücke zu einem langen zusammenfassen, sonst schieben die Stirnseiten kurzer Stücke längs statt quer
      const von = (n: number) => Math.atan2(p[n * 2 + 1] - p[v * 2 + 1], p[n * 2] - p[v * 2]); while (i + 1 < y.length && Math.abs(Math.sin(von(i + 1) - von(i))) < 0.004 && Math.abs(y[i + 1] - y[v]) < 0.4) i++;
      const ax = p[v * 2], az = p[v * 2 + 1], bx = p[i * 2], bz = p[i * 2 + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue; const nx = -(bz - az) / l, nz = (bx - ax) / l, m = (y[i] + y[v]) / 2, mx = (ax + bx) / 2, mz = (az + bz) / 2, a = s * (w - 0.08), neben = [0.4, 1.4].some((o) => { const h = deckAt(t.decks, mx + nx * s * (w + o), mz + nz * s * (w + o), m); return h !== null && Math.abs(h - m) < 1.6; }), b = s * (w + (neben || m - Y(mx + nx * s * w, mz + nz * s * w) < 1.5 ? 0.1 : 0.7)), u = Math.round(Math.min(y[i], y[v]) * 100);
      if (m - Y(mx + nx * s * (w + 0.6), mz + nz * s * (w + 0.6)) < 0.3) continue; // draußen liegt der Boden gleich hoch
      out.push({ base: u - 20, unten: u + 90, /* wer unter der Brücke steht oder fährt, stößt nicht an */ top: Math.round(Math.max(y[i], y[v]) * 100) + 120, ring: [ax + nx * a, az + nz * a, bx + nx * a, bz + nz * a, bx + nx * b, bz + nz * b, ax + nx * b, az + nz * b].map((v) => v * 100) });
    }
  }
  for (const l of t.lines) if (l.kind === LineKind.pfeiler) for (let i = 0; i < l.pts.length; i += 2) { const x = l.pts[i], z = l.pts[i + 1], r = PFEILER * 100; out.push({ base: Math.round(Y(x / 100, z / 100) * 100), top: l.a - PFEILER_NULL * 100, ring: [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r] }); }
  return out;
}

/** So weit (m) trägt ein Brückendeck über seinen Rand hinaus: Zwischen Fahrbahn, Gleisen und Gehweg derselben Brücke bleiben sonst schmale Fugen, durch die Räder und ganze Autos fallen. */
const FUGE = 0.3;
/** Höhe des Brückendecks an einer Stelle (m, Kachelmaß), null daneben. Genommen wird das höchste, das `y` erreicht. */
export function deckAt(decks: readonly Deck[], x: number, z: number, y: number): number | null {
  let best: number | null = null, saum: number | null = null; const nimm = (h: number) => { if (h <= y + 1.5 && (best === null || h > best)) best = h; };
  for (const d of decks) {
    const w = d.w / 200, q = d.pts, eng = (d.kind & FLAECHE) !== 0, weiter = Math.min(0.6, w * 0.3); let drauf = false, keil: number | null = null, vor = 0;
    for (let i = 3; i < q.length; i += 3) {
      const ax = q[i - 3] / 100, az = q[i - 1] / 100, dx = q[i] / 100 - ax, dz = q[i + 2] / 100 - az, l2 = dx * dx + dz * dz; if (l2 < 1e-4) continue; const k = ((x - ax) * dx + (z - az) * dz) / l2, l = Math.sqrt(l2), aussen = Math.max(-k, k - 1), v = k < 0 ? i - 3 : i, hinter = vor > 1; vor = k;
      const quer = Math.abs((x - ax) * dz - (z - az) * dx) / l, seit = quer <= w, h = (q[i - 2] + (q[i + 1] - q[i - 2]) * Math.max(0, Math.min(1, k))) / 100;
      if (seit && aussen <= 0.02) { drauf = true; nimm(h); continue; } if (eng) continue; if (!seit && quer <= w + FUGE && aussen <= 0.02 && h <= y + 1.5 && (saum === null || h > saum)) saum = h;
      // Brücken: am Ende etwas länger, sonst klafft zwischen zwei Stücken ein Spalt; im Knick liegt außen ein Keil neben beiden Abschnitten, dort zählt der Kreis um den gemeinsamen Punkt (nur dort: vor dem Anfang der Brücke höbe er die Straße an)
      if (v === 0 || v === q.length - 3 ? seit && aussen * l <= weiter : k < 0 && hinter && Math.hypot(x - q[v] / 100, z - q[v + 2] / 100) <= w) keil = q[v + 1] / 100;
    }
    if (!drauf && keil !== null) nimm(keil);
  }
  return best ?? saum;
}
