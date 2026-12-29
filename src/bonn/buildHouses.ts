/**
 * Häuser einer Bonner Kachel als zwei Netze (reine Rechnung, läuft im Hintergrund): Fassaden mit ihren Maßen je Punkt, aus denen der Shader
 * (`materials.ts`) Fenster, Türen, Gesimse und Läden zeichnet, und Dächer mit Traufe, Schornsteinen und Attika.
 */
import { CHUNK_SIZE } from '../world/dims';
import { freeSights, landmarkOf } from './landmarks';
import { type BonnTile, type Facade, Ground, type House, Side, STOREY, Style } from './format';
import { Roofing, dachart, dachfarbe, wandfarbe } from './hausfarben';
import { MeshOut, triangulate, type Geo } from './mesh';
import { wohnhaus } from './wohnhaus';
import { type Laden, laeden } from './laden';
import { ladenfront, zonenLaeden } from './ladenfront';
import { gartenBauen } from './gartenbau';
import { type FassadenDaten, Sammler, type Tuer, Umgebung, type Vorgaerten, type Wand, gaubenBauen, istKlinker, schmuecken, vorgarten } from './fassaden';

export { Roofing };

const rgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** Einfache Fassung eines Wahrzeichens (`landmarks.ts`): eigene Netze, weil in der Nähe das Modell an ihre Stelle tritt. */
export interface FarHouse { model: string; walls: Geo; roofs: Geo }
export interface HousesOut { walls: Geo; roofs: Geo; far: FarHouse[]; /** Pfosten offener Dächer: x, y0, z, Höhe */ posts: number[]; /** Bauteile an den Fassaden (`fassaden.ts`) */ fassaden: FassadenDaten; /** Türen der Läden */ tueren: Tuer[]; garten: Vorgaerten }

/** `boden(x, z)`: Geländehöhe (m) in Kachelmetern; `mehr` stellt weitere Modelle auf. */
export function buildHouses(t: BonnTile, ox: number, oz: number, boden: (x: number, z: number) => number, mehr?: (teile: Sammler) => void): HousesOut {
  // aWall: Lage entlang der Wand, Höhe über dem Boden, Breite und Traufhöhe der Fläche (m)
  const nets = () => ({ w: new MeshOut({ aWall: ['f', 4], aLook: ['u8', 4], aMore: ['u8', 4], color: ['u8n', 3] }), r: new MeshOut({ aRoof: ['f', 2], aSort: ['u8', 4], color: ['u8n', 3] }) }), all = nets(), far = new Map<string, ReturnType<typeof nets>>(), posts: number[] = [], teile = new Sammler(), um = new Umgebung(t), neueLaeden = zonenLaeden(t, um), garten: Vorgaerten = { lines: [], things: [], luecken: [] };
  for (const amt of t.houses) {
    const h = erdgeschoss(amt, um, boden), sight = landmarkOf(h.solids, ox, oz); if (sight && !far.has(sight.model)) far.set(sight.model, nets()); const { w, r } = sight ? far.get(sight.model)! : all;
    if (h.style === Style.dach) { openRoof(h, r, sight ? [] : posts, ox, oz); continue; } // Pfosten ersetzter Dächer entfallen: Sie stünden auch neben dem Modell
    const wall = rgb(wandfarbe(h)), H = (h.eave - h.base) / 100, levels = h.levels || Math.max(1, Math.round((H - 0.4) / STOREY[h.style]));
    const door = tuerwand(h, um);
    for (const f of h.facades) for (const poly of f.polys) facade(w, r, h, neueLaeden.has(f) ? { ...f, shops: neueLaeden.get(f)! } : f, poly, wall, levels, f === door && poly === f.polys.reduce((a, b) => (width(b) > width(a) ? b : a)), ox, oz, sight ? null : { teile, um, boden, garten });
    seams(w, h, wall, ox, oz); roofs(r, h, ox, oz); for (const q of h.tore) ceiling(w, amt, q, wall, ox, oz); if (!sight) gaubenBauen(teile, h, wall, ox, oz);
  }
  gartenBauen(t, teile, boden, ox, oz); mehr?.(teile);
  for (const l of freeSights(ox, oz, CHUNK_SIZE)) far.set(l.model, nets());
  return { walls: all.w.done(), roofs: all.r.done(), far: [...far].map(([model, n]) => ({ model, walls: n.w.done(), roofs: n.r.done() })), posts, fassaden: teile.done(), tueren: teile.tueren, garten };
}
const ZUFAHRT: ReadonlySet<number> = new Set([Ground.hofgrau, Ground.hofrot, Ground.terrasse, Ground.kleinpflaster, Ground.klinker, Ground.asphalt, Ground.gehasphalt, Ground.platten, Ground.pflaster, Ground.kopfstein, Ground.fahrpflaster, Ground.parkplatz, Ground.beton, Ground.schotter, Ground.kies]);
/** Haustür an der längsten Wand zur Straße, sonst zum Hof. Garagentore nur, wo eine Zufahrt davorliegt: an der schmalen Seite, bei Garagenreihen an der langen. */
function tuerwand(h: House, um: Umgebung): Facade | null {
  if (h.style === Style.schuppen) {
    let tor: Facade | null = null, best = 0; for (const f of h.facades) { if (!(f.side & 3) || f.side & Side.innen) continue; const L = Math.max(...f.polys.map((p) => width(p))); if (L < 230) continue; const vor = (o: number) => ZUFAHRT.has(um.boden(f.x + (f.dx * L) / 20000 - (f.dz / 10000) * o, f.z + (f.dz * L) / 20000 + (f.dx / 10000) * o)); if (!vor(140) || !vor(300)) continue; const p = ((f.side & 3) === Side.strasse ? 200 : 100) + (L < 650 ? 50 - L / 20 : Math.min(45, L / 100)); if (p > best) { best = p; tor = f; } }
    return tor;
  }
  let door: Facade | null = null, best = 0; for (const f of h.facades) if (f.side & 3) { const L = Math.max(...f.polys.map((p) => width(p))) * ((f.side & 3) === Side.strasse ? 10 : 1); if (L > best) { best = L; door = f; } }
  return door;
}
/** Am Hang beginnt das Erdgeschoss auf Höhe der Haustür: Der amtliche Fußpunkt liegt an der tiefsten Ecke, die Tür steckte sonst im Boden. */
function erdgeschoss(h: House, um: Umgebung, boden: (x: number, z: number) => number): House {
  const f = tuerwand(h, um); if (!f || h.style === Style.dach) return h; const L = width(f.polys.reduce((a, b) => (width(b) > width(a) ? b : a))), dx = f.dx / 10000, dz = f.dz / 10000; let y = Infinity;
  for (const u of [0.2, 0.5, 0.8]) { const s = L * u; y = Math.min(y, boden((f.x + dx * s - dz * 60) / 100, (f.z + dz * s + dx * 60) / 100)); }
  const auf = Math.min(y * 100 - h.base - 4, h.eave - h.base - 260); return auf > 20 ? { ...h, base: Math.round(h.base + auf) } : h;
}
const width = (p: readonly number[]) => { let a = Infinity, b = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return b - a; };

function facade(w: MeshOut, r: MeshOut, h: House, f: Facade, poly: number[], wall: [number, number, number], levels: number, door: boolean, ox: number, oz: number, bau: { teile: Sammler; um: Umgebung; boden: (x: number, z: number) => number; garten: Vorgaerten } | null) {
  const dx = f.dx / 10000, dz = f.dz / 10000, nx = -dz, nz = dx, X = ox + f.x / 100, Z = oz + f.z / 100, n = poly.length / 2;
  let s0 = Infinity, s1 = -Infinity, yb = Infinity, peak = -Infinity; for (let i = 0; i < n; i++) { s0 = Math.min(s0, poly[i * 2]); s1 = Math.max(s1, poly[i * 2]); yb = Math.min(yb, poly[i * 2 + 1]); peak = Math.max(peak, poly[i * 2 + 1]); }
  let l = -Infinity, rr = -Infinity, bl = Infinity, br = Infinity; for (let i = 0; i < n; i++) { const s = poly[i * 2], y = poly[i * 2 + 1]; if (s < s0 + 8) { l = Math.max(l, y); bl = Math.min(bl, y); } if (s > s1 - 8) { rr = Math.max(rr, y); br = Math.min(br, y); } }
  const L = (s1 - s0) / 100, low = Math.max(0, Math.max(bl, br) > h.base + 60 ? (Math.max(bl, br) - h.base) / 100 : 0), H = Math.max(0.1, (Math.min(l, rr) - h.base) / 100), side = f.side & 3;
  // Läden an der untersten Wandfläche; Wände mit verschiedenen Läden zerfallen in senkrechte Streifen, damit der Shader je Laden Art und Spielart kennt
  const zeile = laeden(L, side === Side.strasse && H > 3.2 && low < 1.5 ? f.shops : [], h.seed, door), pk = Math.min(63, Math.max(0, (peak - h.base) / 100 - H));
  // Außennormale: links → rechts von außen gesehen ist (dx, dz), oben ist +y
  for (const { ring, q } of streifen(poly, s0, zeile.list)) {
  const { pts, tris } = triangulate([ring]), id: number[] = [];
  for (let i = 0; i < pts.length; i += 2) { const s = pts[i] / 100, y = pts[i + 1] / 100; id.push(w.vert(X + dx * s, y, Z + dz * s, nx, 0, nz, s - s0 / 100, y - h.base / 100, L, H, h.style, side, Math.min(255, levels), h.seed, Math.min(255, low * 4), (q?.art ?? 0) + (door ? 128 : 0), q ? zeile.un + q.va * 16 : 0, pk * 4, ...wall)); }
  for (let i = 0; i < tris.length; i += 3) { const a = tris[i] * 2, b = tris[i + 1] * 2, c = tris[i + 2] * 2, cr = (pts[b] - pts[a]) * (pts[c + 1] - pts[a + 1]) - (pts[b + 1] - pts[a + 1]) * (pts[c] - pts[a]); if (cr > 0) w.tri(id[tris[i]], id[tris[i + 1]], id[tris[i + 2]]); else w.tri(id[tris[i]], id[tris[i + 2]], id[tris[i + 1]]); }
  }
  if (side === Side.blind || h.style === Style.treibhaus || (f.side & Side.innen && !zeile.un)) return;
  if (bau) { const innen = (f.side & Side.innen) > 0, stelle = { X, Z, dx, dz, nx, nz, s0: s0 / 100, poly, ox, oz, level: Math.abs(l - rr) < 25 && peak - Math.min(l, rr) < 25 }, v: Wand = { st: h.style, side, L, H, levels: Math.min(255, levels), seed: h.seed, low: Math.floor(Math.min(255, low * 4)) / 4, shop: zeile.un > 0, door }; if (!innen) { schmuecken(bau.teile, bau.um, h, stelle, v, wall); wohnhaus(bau.teile, bau.um, h, stelle, v, bau.boden); } ladenfront(bau.teile, bau.um, h, stelle, v, zeile.list, wall, bau.boden); if (!innen) vorgarten(bau.teile, bau.um, h, stelle, v, bau.boden, bau.garten); }
  if (f.side & Side.innen) return;
  // Oberkanten: Gesims, Traufe mit Rinne, Ortgang oder Attika
  const area = (() => { let a = 0; for (let i = 0, j = n - 1; i < n; j = i++) a += poly[j * 2] * poly[i * 2 + 1] - poly[i * 2] * poly[j * 2 + 1]; return a; })();
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let a = i, b = j; if (area > 0) { a = j; b = i; } // so laufen Oberkanten von links nach rechts
    const as = poly[a * 2] / 100, ay = poly[a * 2 + 1] / 100, bs = poly[b * 2] / 100, by = poly[b * 2 + 1] / 100;
    if (bs - as < 0.35 || Math.min(ay, by) < h.base / 100 + 1.6) continue; const flat = Math.abs(by - ay) < 0.06, top = Math.min(ay, by) > h.base / 100 + H - 0.3; if (!top) continue;
    ledge(r, h, wall, X, Z, dx, dz, nx, nz, as, ay, bs, by, flat);
  }
}

/** Wandfläche an den Grenzen verschiedener Läden senkrecht teilen; ohne Läden bleibt sie ganz. */
export function streifen(poly: number[], s0: number, list: readonly Laden[]): { ring: number[]; q: Laden | null }[] {
  const gruppen: { q: Laden; bis: number }[] = []; for (const q of list) { const l = gruppen[gruppen.length - 1]; if (l && l.q.art === q.art && l.q.va === q.va) l.bis = q.b; else gruppen.push({ q, bis: q.b }); }
  if (gruppen.length < 2) return [{ ring: poly, q: list[0] ?? null }];
  const halb = (p: number[], s: number, k: 1 | -1) => { const o: number[] = []; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, a = (p[i] - s) * k, b = (p[j] - s) * k; if (a >= 0) o.push(p[i], p[i + 1]); if (a > 0 !== b > 0 && a !== 0 && b !== 0) { const t = a / (a - b); o.push(s, p[i + 1] + (p[j + 1] - p[i + 1]) * t); } } return o; };
  return gruppen.map(({ q, bis }, i) => { let ring = poly; if (i) ring = halb(ring, s0 + gruppen[i - 1].bis * 100, 1); if (i < gruppen.length - 1) ring = halb(ring, s0 + bis * 100, -1); return { ring, q }; }).filter(({ ring }) => ring.length >= 6);
}

/** Umrisse einer offenen Stelle nach Teilflächen ordnen: je äußerer Ring (positiver Umlauf) mit seinen Löchern. Splitter ohne Fläche fallen weg. */
export function teilflaechen(rings: readonly number[][]): number[][][] {
  const flaeche = (r: readonly number[]) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; }, drin = (r: readonly number[], x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };
  const aussen = rings.filter((r) => flaeche(r) > 500), loch = rings.filter((r) => flaeche(r) < -500);
  return aussen.map((r) => [r, ...loch.filter((l) => drin(r, (l[0] + l[2] + l[4]) / 3, (l[1] + l[3] + l[5]) / 3))]);
}

/** Decke einer Durchfahrt oder Arkade (von unten zu sehen) und die Stützen darunter. */
function ceiling(w: MeshOut, h: House, q: House['tore'][number], wall: [number, number, number], ox: number, oz: number) {
  const H = (h.eave - h.base) / 100, top = q.y / 100, low = h.base / 100 - 0.4, grey = wall.map((v) => v * 0.55 + 90) as [number, number, number], put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, s: number, c: [number, number, number]) => w.vert(x, y, z, nx, ny, nz, s, y - h.base / 100, 40, H, h.style, Side.blind, 1, h.seed, 0, 0, 0, 0, ...c);
  for (const rings of teilflaechen(q.rings)) {
  const { pts, tris } = triangulate(rings), id: number[] = []; for (let i = 0; i < pts.length; i += 2) id.push(put(ox + pts[i] / 100, top, oz + pts[i + 1] / 100, 0, -1, 0, pts[i] / 100, grey));
  for (let i = 0; i < tris.length; i += 3) { const a = tris[i] * 2, b = tris[i + 1] * 2, c = tris[i + 2] * 2, cr = (pts[b] - pts[a]) * (pts[c + 1] - pts[a + 1]) - (pts[b + 1] - pts[a + 1]) * (pts[c] - pts[a]); if (cr > 0) w.tri(id[tris[i]], id[tris[i + 1]], id[tris[i + 2]]); else w.tri(id[tris[i]], id[tris[i + 2]], id[tris[i + 1]]); }
  }
  for (let i = 0; i < q.stuetzen.length; i += 2) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = ox + q.stuetzen[i] / 100, z = oz + q.stuetzen[i + 1] / 100, R = 0.22, v = (u: number, y: number) => put(x + nx * R - nz * u * R, y, z + nz * R + nx * u * R, nx, 0, nz, u * R, wall); w.quad(v(1, low), v(-1, low), v(-1, top), v(1, top)); }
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
  const s = h.style, klinker = istKlinker(s, wall.map((v) => (v / 255) ** 2.2)), pitched = h.roofs.some((q) => { let a = Infinity, b = -Infinity; for (let i = 1; i < q.rings[0].length; i += 3) { a = Math.min(a, q.rings[0][i]); b = Math.max(b, q.rings[0][i]); } return b - a > 60; });
  const stucco = s === Style.gruenderzeit || s === Style.prunk || s === Style.altbau;
  const out = !pitched ? 0.07 : level ? (stucco ? 0.5 : s === Style.schuppen ? 0.18 : 0.42) : 0.2, hgt = !pitched ? 0.28 : level ? (stucco ? 0.42 : 0.2) : 0.2, lift = !pitched ? 0.12 : 0.03;
  const col: [number, number, number] = !pitched ? [118, 120, 121] : level && stucco && klinker ? [222, 217, 205] : level && stucco ? wall.map((v) => Math.min(255, v * 0.6 + 100)) as [number, number, number] : level ? [92, 88, 84] : [104, 84, 70], kind = 5;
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
  let top: { y: number; x: number; z: number } | null = null, steep = 0;
  for (const f of h.roofs) {
    const p = f.rings[0], n = p.length / 3; let nx = 0, ny = 0, nz = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) { const ax = p[j * 3], ay = p[j * 3 + 1], az = p[j * 3 + 2], bx = p[i * 3], by = p[i * 3 + 1], bz = p[i * 3 + 2]; nx += (ay - by) * (az + bz); ny += (az - bz) * (ax + bx); nz += (ax - bx) * (ay + by); }
    const l = Math.hypot(nx, ny, nz); if (l < 1) continue; nx /= l; ny /= l; nz /= l; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } if (ny < 0.02) continue;
    const slope = Math.hypot(nx, nz), flat = slope < 0.12, sort = dachart(h, slope);
    if (!flat) steep += l;
    const col = rgb(dachfarbe(h, slope));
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
