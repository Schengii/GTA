/**
 * Lage der Hauptstadt Bonn in der Spielwelt und ihr Gelände: 1:1-Nachbau, die Mitte liegt 10 km westlich der bisherigen Innenstadt. Dieses
 * Modul steckt im Startcode (das Gelände fragt es bei jeder Höhe), deshalb klein und ohne Abhängigkeiten. Alles Übrige lädt nach.
 * Umrechnung der Karten: x = Ostwert − 376000, z = 5621700 − Nordwert (UTM 32N), y = Höhe über dem Meer − 47 m.
 */
import { CHUNK_SIZE } from '../world/dims';
import { GEBIET as BONN, KAHL, ZEILEN, istKachel } from './gebiet';

export { BONN };
const X0 = BONN.cx0 * CHUNK_SIZE, X1 = (BONN.cx1 + 1) * CHUNK_SIZE, Z0 = BONN.cz0 * CHUNK_SIZE, Z1 = (BONN.cz1 + 1) * CHUNK_SIZE;
/** Grenzen in Metern. */
export const BONN_BOX = { x0: X0, x1: X1, z0: Z0, z1: Z1 };
/** Östlich davon (x) ist alles alte Spielwelt; so weit reicht der Übergang vom Bonner Gelände höchstens. */
export const BONN_EAST = -1650;
/** Um das Stadtgebiet liegt bis `NAH` m das echte Gelände (Siebengebirge, Rheintal, Ville), bis `FERN` geht es in die Hügel der Spielwelt über, im Osten auf kürzerer Strecke. */
const NAH = 1300, FERN = 2400, OST = -2200;
/** Bordsteinhöhe (m). */
export const KERB = 0.1;

const MW = BONN.cx1 - BONN.cx0 + 1, MASK = new Uint8Array(MW * (BONN.cz1 - BONN.cz0 + 1)); for (let i = 0; i < MASK.length; i++) MASK[i] = +istKachel(BONN.cx0 + (i % MW), BONN.cz0 + Math.floor(i / MW));
export const isBonnChunk = (cx: number, cz: number) => cx >= BONN.cx0 && cx <= BONN.cx1 && cz >= BONN.cz0 && cz <= BONN.cz1 && MASK[(cz - BONN.cz0) * MW + cx - BONN.cx0] === 1;
export const inBonn = (x: number, z: number) => x < X1 && x >= X0 && z >= Z0 && z < Z1 && isBonnChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));
/** Abstand zum Bonner Gebiet (0 darin). */
export function bonnDist(x: number, z: number): number {
  if (inBonn(x, z)) return 0; let best = Infinity;
  for (let j = 0; j < ZEILEN.length; j++) { const z0 = Z0 + j * CHUNK_SIZE, dz = Math.max(z0 - z, 0, z - z0 - CHUNK_SIZE), d2 = dz * dz; if (d2 >= best) continue; const r = ZEILEN[j]; for (let i = 0; i < r.length; i += 2) { const dx = Math.max(r[i] * CHUNK_SIZE - x, 0, x - (r[i + 1] + 1) * CHUNK_SIZE); if (d2 + dx * dx < best) best = d2 + dx * dx; } }
  return Math.sqrt(best);
}
const weich = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Anteil der Hügel der Spielwelt an einer Stelle: 0 = echtes Gelände, 1 = unverändert. */
export function bonnFade(x: number, z: number): number { if (x > BONN_EAST || x < X0 - FERN || z < Z0 - FERN || z > Z1 + FERN) return 1; const o = weich(OST, BONN_EAST, x); return o >= 1 ? 1 : Math.max(o, weich(NAH, FERN, bonnDist(x, z))); }

/** Echtes Umland der Hauptstadt: Dort gibt es keine Landstraßen, Äcker und Höfe der Spielwelt. Gilt auch im Stadtgebiet selbst. */
export const bonnNah = (x: number, z: number) => x < BONN_EAST && bonnFade(x, z) < 0.5;
/** Bodenbedeckung des Umlands (`scripts/bonn/umland.mjs`). */
export const Land = { wiese: 0, ort: 1, feld: 2, wein: 3, wald: 4, wasser: 5 } as const;

/** Räume unter der Erde und Parkdecks: U-Bahn-Stationen (`station.ts`) und davor Garagen (`garage.ts`). */
export interface Unten { boden(x: number, z: number, y: number): number | null; innen(x: number, y: number, z: number): boolean; stoss(x: number, z: number, r: number, y: number): { x: number; z: number } | null | undefined; strahl(r: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }, maxT: number): number | null }
/** Karte und Straßennetz (`town.ts`), sobald nachgeladen; Minikarte, Navi und Ortsanzeige fragen hier. */
export const bonnTown: { map: import('./town').BonnTown | null; /** Fahrwege und Startplätze für Einsatzwagen */ drive: typeof import('./town').bonnDrive | null; spawn: typeof import('./town').bonnSpawn | null; /** Fährt einen Einsatzwagen auf der Fahrspur (`einsatzfahrt.ts`); null = kein Weg */ einsatz: import('./einsatzfahrt').Einsatzfahrt | null; /** Rundkurse und Gegner der Straßenrennen (`rennen.ts`) */ rennen: import('./rennen').BonnRennen | null; /** Höhe von Wrack, Verletzten oder Spieler an einem Einsatzort (`einsatzfahrt.ts`) */ ziel?: (x: number, z: number) => number | undefined; /** Höchstens so hoch liegt der Boden an einem Einsatzort unter einer Brücke, sonst Infinity */ ebene?: (x: number, z: number) => number; /** Ziele für Aufträge, Fahrgäste und Lieferungen */ spot: typeof import('./town').bonnSpot | null; /** Gehwege für die Passanten */ walk: import('./walkers').BonnWalk | null; /** Bahnübergänge: Fußgänger warten vor geschlossenen Schranken */ bahn: Pick<import('./uebergang').Uebergaenge, 'wartet'> | null; /** Begehbare U-Bahn-Stationen (`station.ts`) */ unten: Unten | null } = { map: null, drive: null, spawn: null, einsatz: null, rennen: null, spot: null, walk: null, bahn: null, unten: null };

/** Grobes Höhenraster (31 m) der Stadt und `UMLAND` Kacheln ringsum; null, bis `basis.bin` da ist (dann gilt eine Ebene). */
export const UMLAND = 10;
const STEP = CHUNK_SIZE / 8, NX = (BONN.cx1 - BONN.cx0 + 1 + 2 * UMLAND) * 8 + 1, NZ = (BONN.cz1 - BONN.cz0 + 1 + 2 * UMLAND) * 8 + 1, GX = X0 - UMLAND * CHUNK_SIZE, GZ = Z0 - UMLAND * CHUNK_SIZE;
let coarse: Float32Array | null = null, land: Uint8Array | null = null, raw: Uint8Array | null = null;
/** Die eingelesene Datei, zum Weiterreichen an das Hintergrundprogramm der Wildnis. */
export const bonnBase = () => raw;
export const bonnReady = () => coarse !== null;
const PLAIN = 12;

/** `basis.bin` einlesen (Zahlen mit variabler Länge wie in `format.ts`). */
export function setBonnBase(b: Uint8Array) {
  let p = 1; const int = () => { let v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v % 2 ? -(v + 1) / 2 : v / 2; };
  const box = [int(), int(), int(), int()];
  if (box[0] !== BONN.cx0 || box[1] !== BONN.cz0 || box[2] !== BONN.cx1 || box[3] !== BONN.cz1) throw new Error('Bonn: basis.bin passt nicht zum Gebiet');
  const h = new Float32Array(NX * NZ); let last = 0;
  for (let i = 0; i < h.length; i++) { last += int(); h[i] = last / 100; }
  const l = new Uint8Array(h.length); for (let i = 0; p < b.length && i < l.length;) { const v = int(), n = Math.floor(v / 8); l.fill(v % 8, i, i + n); i += n; }
  coarse = h; land = l; raw = b;
}
/** Grobe Höhe, auch außerhalb (dann die am nächsten Rand). */
export function bonnCoarse(x: number, z: number): number {
  if (!coarse) return PLAIN;
  const fx = Math.max(0, Math.min(NX - 1.001, (x - GX) / STEP)), fz = Math.max(0, Math.min(NZ - 1.001, (z - GZ) / STEP)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * NX + i;
  return (coarse[k] * (1 - u) + coarse[k + 1] * u) * (1 - v) + (coarse[k + NX] * (1 - u) + coarse[k + NX + 1] * u) * v;
}

/** Bodenbedeckung am nächsten Rasterpunkt. */
export function bonnLand(x: number, z: number): number { return land ? land[Math.max(0, Math.min(NZ - 1, Math.round((z - GZ) / STEP))) * NX + Math.max(0, Math.min(NX - 1, Math.round((x - GX) / STEP)))] : 0; }
/** Anteil einer Bodenbedeckung 0..1, zwischen den Rasterpunkten gemittelt. */
export function bonnLandTeil(x: number, z: number, art: number): number {
  if (!land) return 0; const fx = Math.max(0, Math.min(NX - 1.001, (x - GX) / STEP)), fz = Math.max(0, Math.min(NZ - 1.001, (z - GZ) / STEP)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * NX + i, l = land, a = (q: number) => +(l[q] === art);
  return (a(k) * (1 - u) + a(k + 1) * u) * (1 - v) + (a(k + NX) * (1 - u) + a(k + NX + 1) * u) * v;
}

/** Fläche, auf der man stehen kann, über dem Boden einer Kachel (Brücken, Treppen, Bahnsteige). */
export type BonnDeckAt = (x: number, z: number, y: number) => number | null;
/** Einschnitt oder Aufschüttung im Gelände mit senkrechten Seiten: Umriss [x, z, …] und Bodenprofil entlang einer Linie [x, y, z, …], in Metern ab der Kachelecke. Mehrere Linien trennt ein Punkt mit y unter −900. */
export interface BonnCut { ring: readonly number[]; line: readonly number[]; /** Unterführung: 1 offener Trog, 2 überdeckt (siehe `Cut` in format.ts), Maße in Metern */ art?: number; dach?: number; halb?: number }
/** Höhe des Profils am nächstgelegenen Punkt seiner Linie; zwischen mehreren Linien gemittelt, je näher desto stärker. */
export function profile(l: readonly number[], x: number, z: number): number {
  let best = Infinity, y = l[1], sum = 0, all = 0;
  for (let i = 3; i <= l.length; i += 3) {
    if (i === l.length || l[i + 1] < -900) { const k = 1 / (best * best + 0.01); sum += y * k; all += k; best = Infinity; i += 3; y = l[i + 1]; continue; }
    const ax = l[i - 3], az = l[i - 1], dx = l[i] - ax, dz = l[i + 2] - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(ax + dx * u - x, az + dz * u - z); if (d < best) { best = d; y = l[i - 2] + (l[i + 1] - l[i - 2]) * u; } }
  return sum / all;
}
/** Offener Einschnitt an dieser Stelle (oder mit `unter` der überdeckte), sonst null. */
export function cutAt(cuts: readonly BonnCut[], x: number, z: number, unter = false): BonnCut | null {
  x = Math.max(0.02, Math.min(CHUNK_SIZE - 0.02, x)); z = Math.max(0.02, Math.min(CHUNK_SIZE - 0.02, z)); // Umrisse enden an der Kachelgrenze
  for (const c of cuts) if ((c.art === 2) === unter && imRing(c.ring, x, z)) return c;
  return null;
}
function imRing(r: readonly number[], x: number, z: number): boolean { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; }
/** Boden eines offenen Einschnitts an dieser Stelle, sonst null. */
export function cutFloor(cuts: readonly BonnCut[], x: number, z: number): number | null { const c = cutAt(cuts, x, z); return c && profile(c.line, x, z); }
/** Boden unter der Decke einer Unterführung, neben der Fahrbahn um den Bordstein höher (nicht, wo dort die Fahrbahn einer Abzweigung liegt). */
function tunnelFloor(c: BonnCut, x: number, z: number, cuts: readonly BonnCut[]): number {
  const y = profile(c.line, x, z); return y + (neben(c, x, z) && cuts.every((q) => q === c || q.art !== 2 || neben(q, x, z) || Math.abs(profile(q.line, x, z) - y) > 1) ? KERB : 0);
}
/** Liegt die Stelle neben der Fahrbahn des Tunnels? */
function neben(c: BonnCut, x: number, z: number): boolean {
  const l = c.line; let d = Infinity; for (let i = 3; i < l.length; i += 3) { const ax = l[i - 3], az = l[i - 1], dx = l[i] - ax, dz = l[i + 2] - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(ax + dx * u - x, az + dz * u - z)); }
  return d > (c.halb ?? 99);
}
/** Unterirdischer Boden für etwas in Höhe `y`; liegen zwei Röhren übereinander, der höchste, den es noch erreicht. Null, wenn es über den Decken ist. */
function unterBoden(cuts: readonly BonnCut[], x: number, z: number, y: number): number | null {
  let best: number | null = null; x = Math.max(0.02, Math.min(CHUNK_SIZE - 0.02, x)); z = Math.max(0.02, Math.min(CHUNK_SIZE - 0.02, z));
  for (const c of cuts) { if (c.art !== 2 || !imRing(c.ring, x, z)) continue; const f = tunnelFloor(c, x, z, cuts); if (y < f + (c.dach ?? 0) && (best === null || (f <= y + 1.5 ? f > best || best > y + 1.5 : f < best))) best = f; }
  return best;
}
/** Stehendes Gewässer: Höhe des Spiegels und Ringe [x, z, …] in Metern ab der Kachelecke. */
export interface BonnWasser { y: number; rings: readonly (readonly number[])[] }
export interface BonnGround { wasser?: readonly BonnWasser[]; cuts?: readonly BonnCut[]; /** 65 × 65 Höhen (m) */ h: Float32Array; /** Aufhöhung der Gehwege in cm, 0,5 m je Feld (496 × 496); Bit 7: Gras */ raise: Uint8Array; deck?: BonnDeckAt }
const N = 64, CELL = CHUNK_SIZE / N, RN = 496;
const fine = new Map<number, BonnGround>(), keyOf = (cx: number, cz: number) => (cx - BONN.cx0) * 64 + (cz - BONN.cz0);
export const setBonnGround = (cx: number, cz: number, g: BonnGround | null) => { if (g) fine.set(keyOf(cx, cz), g); else fine.delete(keyOf(cx, cz)); };
export const bonnGround = (cx: number, cz: number) => fine.get(keyOf(cx, cz));

/**
 * Teilt die Diagonale von links oben nach rechts unten das Feld mit der Ecke `k`? Sonst läuft sie von rechts oben nach links unten. An Böschungen und Stützmauern
 * liegt sie längs zum Hang: Quer dazu ergäbe jedes Feld eine spitze Zacke. Auf flachem Boden (Fahrbahnen) bleibt es bei der zweiten.
 */
export const diagonale = (h: Float32Array, k: number): boolean => Math.abs(h[k + 1] - h[k + N + 1]) > Math.abs(h[k] - h[k + N + 2]) + 0.6;
/** Höhe im feinen Netz einer Kachel (`fx`, `fz` in Feldern): Dreiecke wie im gezeichneten Boden (`diagonale`). */
export function meshHeight(h: Float32Array, fx: number, fz: number): number {
  const i = Math.max(0, Math.min(N - 1, Math.floor(fx))), j = Math.max(0, Math.min(N - 1, Math.floor(fz))), u = fx - i, v = fz - j, k = j * (N + 1) + i;
  if (diagonale(h, k)) return v > u ? h[k] + v * (h[k + N + 1] - h[k]) + u * (h[k + N + 2] - h[k + N + 1]) : h[k] + u * (h[k + 1] - h[k]) + v * (h[k + N + 2] - h[k + 1]);
  if (u + v <= 1) return h[k] + u * (h[k + 1] - h[k]) + v * (h[k + N + 1] - h[k]);
  const d = h[k + N + 2]; return d + (1 - u) * (h[k + N + 1] - d) + (1 - v) * (h[k + 1] - d);
}
/** Bodenhöhe in Bonn: fein samt Gehweg, wo die Kachel geladen ist, sonst grob. */
export function bonnHeight(x: number, z: number): number {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), g = fine.get(keyOf(cx, cz));
  if (!g) return bonnCoarse(x, z);
  const lx = x - cx * CHUNK_SIZE, lz = z - cz * CHUNK_SIZE, cut = g.cuts ? cutAt(g.cuts, lx, lz) : null; if (cut && !cut.art) return profile(cut.line, lx, lz);
  return (cut ? profile(cut.line, lx, lz) : meshHeight(g.h, lx / CELL, lz / CELL)) + g.raise[Math.min(RN - 1, Math.floor(lz * 2)) * RN + Math.min(RN - 1, Math.floor(lx * 2))] % 128 / 100;
}
/** Hochwasser (`hochwasser.ts`, nachgeladen): Spiegel an einer Stelle, null = nicht im überfluteten Gebiet. */
export const bonnFlut: { hoehe: ((x: number, z: number) => number | null) | null } = { hoehe: null };
/** Spiegel des Hochwassers, wenn der Boden hier darunter liegt. */
export const bonnFlutAt = (x: number, z: number): number | null => { if (!bonnFlut.hoehe || x > BONN_EAST) return null; const y = bonnFlut.hoehe(x, z); return y !== null && bonnHeight(x, z) < y ? y : null; };
/** Wasserspiegel eines Teichs oder Freibeckens an dieser Stelle, bei Hochwasser auch des Rheins, sonst null (der Rhein liegt auf Meereshöhe). */
export const bonnWasser = (x: number, z: number): number | null => teich(x, z) ?? bonnFlutAt(x, z);
function teich(x: number, z: number): number | null {
  if (x > BONN_EAST) return null; const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), w = fine.get(keyOf(cx, cz))?.wasser; if (!w) return null; const lx = x - cx * CHUNK_SIZE, lz = z - cz * CHUNK_SIZE;
  for (const q of w) if (q.rings.reduce((on, r) => on !== imRing(r, lx, lz), false)) return q.y; return null;
}
/** Wächst hier Gras (Rasen, Wiese, Garten)? */
export function bonnGrass(x: number, z: number): boolean {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), g = fine.get(keyOf(cx, cz));
  return !!g && g.raise[Math.floor((z - cz * CHUNK_SIZE) * 2) * RN + Math.floor((x - cx * CHUNK_SIZE) * 2)] > 127;
}
/** Belag unter den Füßen: 0 = Fahrbahnhöhe (Straße, Radspur, Parkplatz), 1 = Gehweg oder Platz, 2 = Gras, -1 = Kachel nicht geladen. */
export function bonnBelag(x: number, z: number): -1 | 0 | 1 | 2 {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), g = fine.get(keyOf(cx, cz)); if (!g) return -1;
  const r = g.raise[Math.floor((z - cz * CHUNK_SIZE) * 2) * RN + Math.floor((x - cx * CHUNK_SIZE) * 2)]; return r > 127 ? 2 : r > 0 ? 1 : 0;
}
/** Bewuchs: 0 = kein Gras, 1 = Garten oder Sportplatz (immer kurz), 2 = Rasen, 3 = Wiese; `buildGround.ts` legt die Art im letzten Zentimeter der Höhe ab. */
export function bonnGras(x: number, z: number): number {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), r = fine.get(keyOf(cx, cz))?.raise[Math.floor((z - cz * CHUNK_SIZE) * 2) * RN + Math.floor((x - cx * CHUNK_SIZE) * 2)] ?? 0; return r < 128 || r === KAHL || bonnTown.unten?.innen(x, bonnHeight(x, z) + 0.5, z) ? 0 : Math.max(1, Math.min(3, r - 136));
}
/** Höchste Fläche, die ein Objekt in Höhe `y` erreicht (Boden oder Brücke). */
export function bonnSurface(x: number, z: number, y = Infinity): number {
  if (y === Infinity && bonnTown.ebene) y = bonnTown.ebene(x, z);
  if (y < 1e4 && bonnTown.unten) { const b = bonnTown.unten.boden(x, z, y); if (b !== null) return b; } // in einer U-Bahn-Station
  const t = bonnHeight(x, z), cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), lx = x - cx * CHUNK_SIZE, lz = z - cz * CHUNK_SIZE, g = fine.get(keyOf(cx, cz)); let best = t;
  if (g?.cuts && y < t) best = unterBoden(g.cuts, lx, lz, y) ?? t; // unter der Decke einer Unterführung
  // Decks gehören zu der Kachel, in der ihre Mitte liegt, und ragen über deren Rand hinaus: am Rand auch die Nachbarn fragen, sonst klafft dort ein Loch in der Brücke.
  const i0 = lx < SAUM ? -1 : 0, i1 = lx > CHUNK_SIZE - SAUM ? 1 : 0, j0 = lz < SAUM ? -1 : 0, j1 = lz > CHUNK_SIZE - SAUM ? 1 : 0;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = fine.get(keyOf(cx + i, cz + j))?.deck?.(x, z, y); if (d !== undefined && d !== null && d > best && d <= y + 1.5) best = d; }
  return best;
}
/** Dach über einer Stelle in Höhe `y`: 2 = Unterführung, 1 = Brücke, 0 = freier Himmel. */
export function bonnCover(x: number, y: number, z: number): 0 | 1 | 2 {
  if (bonnTown.unten?.innen(x, y, z)) return 2;
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), g = fine.get(keyOf(cx, cz)); if (!g || !inBonn(x, z)) return 0;
  if (g.cuts && unterBoden(g.cuts, x - cx * CHUNK_SIZE, z - cz * CHUNK_SIZE, y) !== null) return 2;
  const d = g.deck?.(x, z, Infinity); return d !== undefined && d !== null && y < d - 0.5 ? 1 : 0;
}
/** So weit (m) ragt ein Deck höchstens über den Rand seiner Kachel. */
const SAUM = 14;
