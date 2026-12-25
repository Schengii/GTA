/**
 * Häuser einer Bonner Kachel als zwei Netze (reine Rechnung, läuft im Hintergrund): Fassaden mit ihren Maßen je Punkt, aus denen der Shader
 * (`materials.ts`) Fenster, Türen, Gesimse und Läden zeichnet, und Dächer mit Traufe, Schornsteinen und Attika.
 */
import { CHUNK_SIZE } from '../world/dims';
import { freeSights, landmarkOf } from './landmarks';
import { type BonnTile, type Facade, type House, Side, Style } from './format';
import { MeshOut, triangulate, type Geo } from './mesh';

/** Regelgeschoss und Achsmaß der Fenster je Bauweise (m); gleiche Zahlen im Shader (`materials.ts` baut sie ein). */
export const STOREY = [2.6, 3.75, 3.3, 2.8, 3, 3.5, 6, 9, 4.6, 3.6, 2.75, 3, 3] as const;
export const BAY = [2.6, 2.15, 2.3, 2.9, 3.3, 1.5, 5, 5.2, 3.1, 1.5, 3.1, 3, 1.5] as const;

/** Dacharten: Kies, Tonziegel, Schiefer, Blech, Glas. */
export const Roofing = { flach: 0, ziegel: 1, schiefer: 2, blech: 3, glas: 4 } as const;

const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const pick = <T>(l: readonly T[], seed: number, k = 1) => l[Math.floor(((seed * 0.6180339 * k + k * 0.37) % 1) * l.length) % l.length];
/** Putz- und Steinfarben: Bonner Gründerzeit pastell und kräftig, Nachkrieg hell, Büros hell bis grau. */
const WALLS: Record<number, readonly number[]> = {
  [Style.schuppen]: [0xcfcac0, 0xb9b2a4, 0xd8d3c6, 0xa9a59b], [Style.gruenderzeit]: [0xf0e6cf, 0xe9d3a6, 0xd9a98c, 0xc7d3c0, 0xb7c6d2, 0xf3efe6, 0xe3b9a2, 0xdcc9d0, 0xeadfb8, 0x9c5a47, 0xcfa06a, 0xa8bda9, 0xf5ead0, 0xc58f7f],
  [Style.altbau]: [0xeadfc6, 0xe2cfa4, 0xd6b295, 0xf1ece0, 0xcdd3c4, 0x96594a, 0xe8e3d6, 0xd9c6a0], [Style.nachkrieg]: [0xf0ece2, 0xe6e0d0, 0xeadfb9, 0xdcd6ca, 0xe9d9c4, 0xf4f2ec, 0xd8dcd8, 0xe3c9ad, 0xcfd6dc],
  [Style.modern]: [0xf3f2ee, 0xe4e3de, 0xc9c6be, 0xd9cbb4, 0x9b6a52, 0xf6f5f2, 0xb8b4ac], [Style.buero]: [0xd9d6cd, 0xc4c2bb, 0xe6e4de, 0xb1a998, 0xcfc8b6, 0x9d9a92, 0xb98d6b], [Style.halle]: [0xc8ccce, 0xb3b8ba, 0xd6d3ca, 0x9fa9b0],
  [Style.kirche]: [0xc9b48d, 0xb8a27c, 0xd4c5a4, 0x8c5645], [Style.prunk]: [0xf2dfa6, 0xf5efe0, 0xead9b4, 0xe9c9a4], [Style.glas]: [0xc6cdd0, 0xaab4ba, 0xd5d5cf], [Style.einfamilien]: [0xf3f0e8, 0xebe3d0, 0xe5d2ad, 0xf6f4ee, 0xdccbb8, 0x935d4c, 0xd3d9d6],
  [Style.dach]: [0xb9bdbf], [Style.treibhaus]: [0xd8e2e0],
};
const TILES = [0x6e4133, 0x7c4a3b, 0x5f3a31, 0x82523f, 0x4d4a49, 0x3f4145, 0x574039], SLATE = [0x3a3f46, 0x33383e, 0x454a52, 0x3d3b40];

/** Einfache Fassung eines Wahrzeichens (`landmarks.ts`): eigene Netze, weil in der Nähe das Modell an ihre Stelle tritt. */
export interface FarHouse { model: string; walls: Geo; roofs: Geo }
export interface HousesOut { walls: Geo; roofs: Geo; far: FarHouse[]; /** Pfosten offener Dächer: x, y0, z, Höhe */ posts: number[] }

export function buildHouses(t: BonnTile, ox: number, oz: number): HousesOut {
  // aWall: Lage entlang der Wand, Höhe über dem Boden, Breite und Traufhöhe der Fläche (m)
  const nets = () => ({ w: new MeshOut({ aWall: ['f', 4], aLook: ['u8', 4], aMore: ['u8', 4], color: ['u8n', 3] }), r: new MeshOut({ aRoof: ['f', 2], aSort: ['u8', 4], color: ['u8n', 3] }) }), all = nets(), far = new Map<string, ReturnType<typeof nets>>(), posts: number[] = [];
  for (const h of t.houses) {
    const sight = landmarkOf(h.solids, ox, oz); if (sight && !far.has(sight.model)) far.set(sight.model, nets()); const { w, r } = sight ? far.get(sight.model)! : all;
    if (h.style === Style.dach) { openRoof(h, r, sight ? [] : posts, ox, oz); continue; } // Pfosten ersetzter Dächer entfallen: Sie stünden auch neben dem Modell
    const wall = rgb(h.color || pick(WALLS[h.style], h.seed)), H = (h.eave - h.base) / 100, levels = h.levels || Math.max(1, Math.round((H - 0.4) / STOREY[h.style]));
    // Haustür an der längsten Wand zur Straße, sonst zum Hof
    let door: Facade | null = null, best = 0; for (const f of h.facades) if (f.side !== Side.blind) { const L = Math.max(...f.polys.map((p) => width(p))) * (f.side === Side.strasse ? 10 : 1); if (L > best) { best = L; door = f; } }
    for (const f of h.facades) for (const poly of f.polys) facade(w, r, h, f, poly, wall, levels, f === door && poly === f.polys.reduce((a, b) => (width(b) > width(a) ? b : a)), ox, oz);
    seams(w, h, wall, ox, oz); roofs(r, h, ox, oz);
  }
  for (const l of freeSights(ox, oz, CHUNK_SIZE)) far.set(l.model, nets());
  return { walls: all.w.done(), roofs: all.r.done(), far: [...far].map(([model, n]) => ({ model, walls: n.w.done(), roofs: n.r.done() })), posts };
}
const width = (p: readonly number[]) => { let a = Infinity, b = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return b - a; };

function facade(w: MeshOut, r: MeshOut, h: House, f: Facade, poly: number[], wall: [number, number, number], levels: number, door: boolean, ox: number, oz: number) {
  const dx = f.dx / 10000, dz = f.dz / 10000, nx = -dz, nz = dx, X = ox + f.x / 100, Z = oz + f.z / 100, n = poly.length / 2;
  let s0 = Infinity, s1 = -Infinity, yb = Infinity, peak = -Infinity; for (let i = 0; i < n; i++) { s0 = Math.min(s0, poly[i * 2]); s1 = Math.max(s1, poly[i * 2]); yb = Math.min(yb, poly[i * 2 + 1]); peak = Math.max(peak, poly[i * 2 + 1]); }
  let l = -Infinity, rr = -Infinity, bl = Infinity, br = Infinity; for (let i = 0; i < n; i++) { const s = poly[i * 2], y = poly[i * 2 + 1]; if (s < s0 + 8) { l = Math.max(l, y); bl = Math.min(bl, y); } if (s > s1 - 8) { rr = Math.max(rr, y); br = Math.min(br, y); } }
  const L = (s1 - s0) / 100, low = Math.max(0, Math.max(bl, br) > h.base + 60 ? (Math.max(bl, br) - h.base) / 100 : 0), H = Math.max(0.1, (Math.min(l, rr) - h.base) / 100), side = f.side;
  // Laden: die häufigste Art an dieser Wand (0 = keiner)
  const shop = f.shops.length ? f.shops[0][1] + 1 : 0, many = Math.min(15, f.shops.length), pk = Math.min(63, Math.max(0, (peak - h.base) / 100 - H));
  // Außennormale: links → rechts von außen gesehen ist (dx, dz), oben ist +y
  const { pts, tris } = triangulate([poly]), id: number[] = [];
  for (let i = 0; i < pts.length; i += 2) { const s = pts[i] / 100, y = pts[i + 1] / 100; id.push(w.vert(X + dx * s, y, Z + dz * s, nx, 0, nz, s - s0 / 100, y - h.base / 100, L, H, h.style, side, Math.min(255, levels), h.seed, Math.min(255, low * 4), shop + (door ? 128 : 0), many, pk * 4, ...wall)); }
  for (let i = 0; i < tris.length; i += 3) { const a = tris[i] * 2, b = tris[i + 1] * 2, c = tris[i + 2] * 2, cr = (pts[b] - pts[a]) * (pts[c + 1] - pts[a + 1]) - (pts[b + 1] - pts[a + 1]) * (pts[c] - pts[a]); if (cr > 0) w.tri(id[tris[i]], id[tris[i + 1]], id[tris[i + 2]]); else w.tri(id[tris[i]], id[tris[i + 2]], id[tris[i + 1]]); }
  if (side === Side.blind || h.style === Style.treibhaus) return;
  // Oberkanten: Gesims, Traufe mit Rinne, Ortgang oder Attika
  const area = (() => { let a = 0; for (let i = 0, j = n - 1; i < n; j = i++) a += poly[j * 2] * poly[i * 2 + 1] - poly[i * 2] * poly[j * 2 + 1]; return a; })();
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let a = i, b = j; if (area > 0) { a = j; b = i; } // so laufen Oberkanten von links nach rechts
    const as = poly[a * 2] / 100, ay = poly[a * 2 + 1] / 100, bs = poly[b * 2] / 100, by = poly[b * 2 + 1] / 100;
    if (bs - as < 0.35 || Math.min(ay, by) < h.base / 100 + 1.6) continue; const flat = Math.abs(by - ay) < 0.06, top = Math.min(ay, by) > h.base / 100 + H - 0.3; if (!top) continue;
    ledge(r, h, wall, X, Z, dx, dz, nx, nz, as, ay, bs, by, flat);
  }
}

/**
 * Ritzen schließen: Fast gerade Wandstücke fasst `scripts/bonn/haeuser.mjs` zu einer Ebene zusammen, dabei bleiben an runden Ecken Lücken von einigen
 * Zentimetern. Ein schmaler Streifen verbindet das rechte Ende einer Wand mit dem nächsten linken.
 */
function seams(w: MeshOut, h: House, wall: [number, number, number], ox: number, oz: number) {
  interface End { x: number; z: number; y0: number; y1: number; nx: number; nz: number } const lefts: End[] = [], rights: End[] = [];
  for (const f of h.facades) for (const p of f.polys) {
    const dx = f.dx / 10000, dz = f.dz / 10000; let a = Infinity, b = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); }
    for (const [s, list] of [[a, lefts], [b, rights]] as const) { let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < p.length; i += 2) if (Math.abs(p[i] - s) < 8) { y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } list.push({ x: ox + (f.x + dx * s) / 100, z: oz + (f.z + dz * s) / 100, y0: y0 / 100, y1: y1 / 100, nx: -dz, nz: dx }); }
  }
  for (const a of rights) {
    let b: End | null = null, gap = 0.3; for (const o of lefts) { const d = Math.hypot(o.x - a.x, o.z - a.z); if (d < gap && Math.min(o.y1, a.y1) > Math.max(o.y0, a.y0) + 0.5) { gap = d; b = o; } }
    if (!b || gap < 0.006) continue; const y0 = Math.min(a.y0, b.y0), y1 = Math.min(a.y1, b.y1), l = Math.hypot(a.nx + b.nx, a.nz + b.nz) || 1, nx = (a.nx + b.nx) / l, nz = (a.nz + b.nz) / l;
    const v = (e: End, y: number) => w.vert(e.x, y, e.z, nx, 0, nz, 0, y - h.base / 100, gap, (h.eave - h.base) / 100, h.style, Side.blind, 1, h.seed, 0, 0, 0, 0, ...wall), q = [v(a, y0), v(b, y0), v(b, y1), v(a, y1)];
    w.quad(q[0], q[1], q[2], q[3]); w.quad(q[3], q[2], q[1], q[0]);
  }
}

/** Leiste entlang einer Dachkante: vorn, unten und oben je ein Band. */
function ledge(r: MeshOut, h: House, wall: [number, number, number], X: number, Z: number, dx: number, dz: number, nx: number, nz: number, as: number, ay: number, bs: number, by: number, level: boolean) {
  const s = h.style, pitched = h.roofs.some((q) => { let a = Infinity, b = -Infinity; for (let i = 1; i < q.rings[0].length; i += 3) { a = Math.min(a, q.rings[0][i]); b = Math.max(b, q.rings[0][i]); } return b - a > 60; });
  const stucco = s === Style.gruenderzeit || s === Style.prunk || s === Style.altbau;
  const out = !pitched ? 0.07 : level ? (stucco ? 0.5 : s === Style.schuppen ? 0.18 : 0.42) : 0.2, hgt = !pitched ? 0.28 : level ? (stucco ? 0.42 : 0.2) : 0.2, lift = !pitched ? 0.12 : 0.03;
  const col: [number, number, number] = !pitched ? [118, 120, 121] : level && stucco ? wall.map((v) => Math.min(255, v * 0.6 + 100)) as [number, number, number] : level ? [92, 88, 84] : [104, 84, 70], kind = 5;
  const P = (q: number, o: number, y: number): [number, number, number] => [X + dx * q + nx * o, y, Z + dz * q + nz * o];
  const put = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], nX: number, nY: number, nZ: number, k = kind, cc = col) => { const v = (p: [number, number, number], u: number, q: number) => r.vert(...p, nX, nY, nZ, u, q, k, h.seed, 0, 0, ...cc); r.quad(v(a, 0, 0), v(b, bs - as, 0), v(c, bs - as, hgt), v(d, 0, hgt)); };
  const e = pitched ? 0.04 : 0, a = as - e, b = bs + e;
  put(P(a, out, ay + lift - hgt), P(b, out, by + lift - hgt), P(b, out, by + lift), P(a, out, ay + lift), nx, 0, nz);
  put(P(a, 0, ay + lift - hgt), P(b, 0, by + lift - hgt), P(b, out, by + lift - hgt), P(a, out, ay + lift - hgt), 0, -1, 0);
  put(P(a, out, ay + lift), P(b, out, by + lift), P(b, -0.05, by + lift), P(a, -0.05, ay + lift), 0, 1, 0);
  if (pitched && level && !stucco && s !== Style.schuppen) { // Regenrinne aus Zink
    const z: [number, number, number] = [150, 153, 155]; put(P(a, out + 0.11, ay - 0.05), P(b, out + 0.11, by - 0.05), P(b, out + 0.11, by + 0.05), P(a, out + 0.11, ay + 0.05), nx, 0, nz, kind, z); put(P(a, out + 0.11, ay + 0.05), P(b, out + 0.11, by + 0.05), P(b, out, by + 0.05), P(a, out, ay + 0.05), 0, 1, 0, kind, [70, 72, 74]);
  }
}

function roofs(r: MeshOut, h: House, ox: number, oz: number) {
  const dark = h.style === Style.gruenderzeit || h.style === Style.prunk || h.style === Style.kirche || h.style === Style.altbau;
  let top: { y: number; x: number; z: number } | null = null, steep = 0;
  for (const f of h.roofs) {
    const p = f.rings[0], n = p.length / 3; let nx = 0, ny = 0, nz = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) { const ax = p[j * 3], ay = p[j * 3 + 1], az = p[j * 3 + 2], bx = p[i * 3], by = p[i * 3 + 1], bz = p[i * 3 + 2]; nx += (ay - by) * (az + bz); ny += (az - bz) * (ax + bx); nz += (ax - bx) * (ay + by); }
    const l = Math.hypot(nx, ny, nz); if (l < 1) continue; nx /= l; ny /= l; nz /= l; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } if (ny < 0.02) continue;
    const slope = Math.hypot(nx, nz), flat = slope < 0.12, sort = h.style === Style.treibhaus ? Roofing.glas : flat ? Roofing.flach : h.style === Style.halle || (slope < 0.2 && !dark) ? Roofing.blech : dark && h.seed % 5 !== 0 ? Roofing.schiefer : Roofing.ziegel;
    if (!flat) steep += l;
    const col = rgb(h.roofColor && !flat ? h.roofColor : sort === Roofing.schiefer ? pick(SLATE, h.seed, 3) : sort === Roofing.ziegel ? pick(TILES, h.seed, 3) : sort === Roofing.blech ? pick([0x8d9296, 0x7a7f83, 0x9aa09f], h.seed, 3) : sort === Roofing.glas ? 0xbfd4d6 : pick([0x8a8781, 0x77746f, 0x9b978f, 0x66645f], h.seed, 3));
    const hx = flat ? 0 : nx / slope, hz = flat ? 1 : nz / slope; let v1 = -Infinity;
    for (let i = 0; i < n; i++) v1 = Math.max(v1, (p[i * 3] * hx + p[i * 3 + 2] * hz) / 100 / (flat ? 1 : ny));
    const { pts, tris } = triangulate(f.rings.map((q) => { const o: number[] = []; for (let i = 0; i < q.length; i += 3) o.push(q[i], q[i + 2], q[i + 1]); return o; }), 3), id: number[] = [];
    for (let i = 0; i < pts.length; i += 3) { const x = pts[i] / 100, z = pts[i + 1] / 100, y = pts[i + 2] / 100; id.push(r.vert(ox + x, y, oz + z, nx, ny, nz, flat ? x : -x * hz + z * hx, flat ? z : v1 - (x * hx + z * hz) / ny, sort, h.seed, h.style, flat ? 0 : Math.min(255, slope * 255), ...col)); if (!top || y > top.y) top = { y, x, z }; }
    for (let i = 0; i < tris.length; i += 3) { const a = tris[i] * 3, b = tris[i + 1] * 3, c = tris[i + 2] * 3, cr = (pts[b] - pts[a]) * (pts[c + 1] - pts[a + 1]) - (pts[b + 1] - pts[a + 1]) * (pts[c] - pts[a]); if (cr > 0) r.tri(id[tris[i]], id[tris[i + 2]], id[tris[i + 1]]); else r.tri(id[tris[i]], id[tris[i + 1]], id[tris[i + 2]]); }
  }
  // Schornstein am First von Wohnhäusern
  if (top && steep > 4e5 && h.style !== Style.kirche && h.style !== Style.halle && h.style !== Style.schuppen && h.style !== Style.treibhaus && h.seed % 4 !== 1) {
    const cx = ox + top.x, cz = oz + top.z; let mx = 0, mz = 0, k = 0; for (const s of h.solids) for (let i = 0; i < s.ring.length; i += 2) { mx += s.ring[i] / 100; mz += s.ring[i + 1] / 100; k++; } mx = ox + mx / k; mz = oz + mz / k;
    const d = Math.hypot(mx - cx, mz - cz) || 1, x = cx + ((mx - cx) / d) * Math.min(1.2, d * 0.5), z = cz + ((mz - cz) / d) * Math.min(1.2, d * 0.5); chimney(r, x, top.y - 1.2, z, 0.32 + (h.seed % 3) * 0.08, 2 + (h.seed % 5) * 0.12, h.seed % 2 ? [122, 72, 56] : [140, 134, 124]);
  }
}
function chimney(r: MeshOut, x: number, y: number, z: number, s: number, hgt: number, c: [number, number, number]) {
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const tx = -nz, tz = nx, v = (u: number, q: number) => r.vert(x + nx * s + tx * u * s, y + q * hgt, z + nz * s + tz * u * s, nx, 0, nz, u * s, q * hgt, 6, 0, 0, 0, ...c); r.quad(v(1, 0), v(-1, 0), v(-1, 1), v(1, 1)); }
  const t = (u: number, q: number) => r.vert(x + u * s, y + hgt, z + q * s, 0, 1, 0, u, q, 5, 0, 0, 0, 60, 58, 56); r.quad(t(-1, -1), t(-1, 1), t(1, 1), t(1, -1));
}
/** Offenes Dach (Vordach, Carport, Wartehalle): Platte mit Rand auf Pfosten. */
function openRoof(h: House, r: MeshOut, posts: number[], ox: number, oz: number) {
  const s = h.solids[0]; if (!s) return; const T = 0.22, c = rgb(h.roofColor || 0x9a9ea0);
  for (const f of h.roofs) for (const up of [1, -1]) { const { pts, tris } = triangulate(f.rings.map((q) => { const o: number[] = []; for (let i = 0; i < q.length; i += 3) o.push(q[i], q[i + 2], q[i + 1]); return o; }), 3), id: number[] = []; for (let i = 0; i < pts.length; i += 3) id.push(r.vert(ox + pts[i] / 100, pts[i + 2] / 100 - (up < 0 ? T : 0), oz + pts[i + 1] / 100, 0, up, 0, pts[i] / 100, pts[i + 1] / 100, Roofing.blech, h.seed, 0, 0, ...c)); for (let i = 0; i < tris.length; i += 3) { const a = tris[i] * 3, b = tris[i + 1] * 3, d = tris[i + 2] * 3, cr = (pts[b] - pts[a]) * (pts[d + 1] - pts[a + 1]) - (pts[b + 1] - pts[a + 1]) * (pts[d] - pts[a]); if (cr > 0 === up > 0) r.tri(id[tris[i]], id[tris[i + 2]], id[tris[i + 1]]); else r.tri(id[tris[i]], id[tris[i + 1]], id[tris[i + 2]]); } }
  for (const q of h.solids) { const n = q.ring.length / 2, y = q.top / 100; let a2 = 0; for (let i = 0, j = n - 1; i < n; j = i++) a2 += q.ring[j * 2] * q.ring[i * 2 + 1] - q.ring[i * 2] * q.ring[j * 2 + 1];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = q.ring[i * 2] / 100, az = q.ring[i * 2 + 1] / 100, bx = q.ring[j * 2] / 100, bz = q.ring[j * 2 + 1] / 100, l = Math.hypot(bx - ax, bz - az); if (l < 0.1) continue; const g = a2 > 0 ? 1 : -1, nx = ((bz - az) / l) * g, nz = (-(bx - ax) / l) * g, v = (x: number, yy: number, z: number) => r.vert(ox + x, yy, oz + z, nx, 0, nz, 0, 0, 5, h.seed, 0, 0, ...c); const p = [v(ax, y - T, az), v(bx, y - T, bz), v(bx, y, bz), v(ax, y, az)]; if (g > 0) r.quad(p[3], p[2], p[1], p[0]); else r.quad(p[0], p[1], p[2], p[3]);
      if (l > 1.2 || i % 2 === 0) posts.push(ox + ax - nx * 0.15, h.base / 100, oz + az - nz * 0.15, y - T - h.base / 100); } }
}
