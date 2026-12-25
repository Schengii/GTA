/**
 * Ausstattung des Freizeitparks Rheinaue (`scripts/blender/bonn_rheinaue.py` → `park.bin`): Pontonbrücken, Spielplätze und Skatepark stehen als
 * Wahrzeichen in `PARK`; Tische, Schilder, Uferbewuchs und Wasservögel (`parkTeile`) entstehen beim Bau der Kachel, ohne die Kacheldateien zu ändern.
 */
import type { BeachPerson } from '../world/city';
import type { Landmark } from './landmarks.ts';
import { at, box, rund, type Solid, zug } from './aue.ts';
import { hochgras, inAue } from './auwiese.ts';
import { type BonnTile, Ground, ThingKind } from './format.ts';

/** Wasserspiegel des Auensees (m), y = 0 der Brücken. */
const SEE = 4.54;
/** Breite, Standort (`mitte` in `bonn_ufer.py`) und Mittellinie des Belags [x, y, z, …], dieselben Zahlen wie `BRUECKEN` dort. */
const BRUECKEN: readonly (readonly [number, number, number, readonly number[]])[] = [
  [2.55, -7698.3, 1930.7, [-7706.1, 5.4, 1935.2, -7694.9, 5.3, 1928.8, -7692, 5, 1927, -7690.5, 5, 1926.2]],
  [3.1, -7656.9, 1838.1, [-7675.3, 6.4, 1835.6, -7672.7, 6.4, 1836.2, -7670.5, 6.5, 1836.2, -7657.5, 6.6, 1838, -7645.9, 6.4, 1839.6, -7642.2, 6.2, 1840.1, -7638.5, 5.9, 1840.6]],
  [3, -7597.6, 1827.5, [-7609.3, 6.4, 1838.9, -7603.4, 6.6, 1833.2, -7591.5, 6.6, 1821.7, -7589.6, 6.5, 1819.8, -7585.9, 6.2, 1816]],
  [3.1, -7364.5, 1930.8, [-7356.9, 6.3, 1906.9, -7360.1, 6.4, 1918.4, -7365.9, 6.3, 1938.5, -7369.2, 6.2, 1950, -7372.2, 5.9, 1954.8]],
  [3.1, -7074.6, 2026.3, [-7091, 6.4, 2044.9, -7076, 6.5, 2027.8, -7060.9, 6.5, 2010.6, -7058.3, 6.3, 2007.7]],
  [3.1, -6791.2, 2209.7, [-6813.3, 6.3, 2229.2, -6808.8, 6.5, 2225.3, -6791.1, 6.5, 2209.5, -6773.3, 6.6, 2193.7, -6769.2, 6.3, 2190.2]],
];
/** Pontonbrücke: Belag, beidseitig Geländer; das einfache Holzdeck der Karte entfällt. */
function bruecke(nr: number): Landmark {
  const [w, x0, z0, p] = BRUECKEN[nr], pts = p.map((v, i) => (i % 3 === 0 ? v - x0 : i % 3 === 1 ? v - SEE : v - z0)), solids: Solid[] = []; let r = 0;
  for (let i = 0; i < pts.length; i += 3) r = Math.max(r, Math.hypot(pts[i], pts[i + 2]));
  for (const s of [-1, 1]) for (let i = 3; i < pts.length; i += 3) { const dx = pts[i] - pts[i - 3], dz = pts[i + 2] - pts[i - 1], l = Math.hypot(dx, dz), q = (s * (w / 2 + 0.08)) / l; solids.push(...zug(Math.max(pts[i + 1], pts[i - 2]) + 1.12, 0.05, [pts[i - 3] - dz * q, pts[i - 1] + dx * q], [pts[i] - dz * q, pts[i + 2] + dx * q]).map((o) => ({ ...o, base: Math.min(pts[i + 1], pts[i - 2]) - 0.3 }))); }
  return at(x0, z0, SEE, `Pontonbruecke-${nr + 1}`, 250, { file: 'park', decks: [{ w, pts }], solids, clear: [[0, 0, r + 1.5, 2]] });
}

/** Teil im eigenen Maß, um `w` gedreht an (x, z) gestellt (`an` in `bonn_ufer.py`). */
const dreh = (x: number, z: number, w: number) => (a: number, d: number): [number, number] => [x + a * Math.cos(w) + d * Math.sin(w), z - a * Math.sin(w) + d * Math.cos(w)];
/** Halfpipe wie `rampe` im Skript: fahrbare Fläche, darunter massiv, Geländer an den Enden. */
function rampe(x: number, y: number, z: number, w: number, breit: number, R: number, vert: number, flach: number, tief: number, rand: number): Required<Pick<Landmark, 'decks' | 'solids'>> {
  const P = dreh(x, z, w), decks: { w: number; pts: number[] }[] = [], solids: Solid[] = [], h = R + vert, x1 = flach / 2 + R + tief, n = 6, b = breit / 2;
  const block = (a: number, c: number, top: number, e = b, f = -b, base = -1): Solid => ({ top, base, ring: [...P(a, f), ...P(c, f), ...P(c, e), ...P(a, e)] });
  for (const s of [-1, 1]) {
    const bogen = Array.from({ length: n }, (_, k) => { const g = (k / n) * (Math.PI / 2) * 0.95; return [flach / 2 + R * Math.sin(g), R * (1 - Math.cos(g))] as const; }), pts: number[] = [];
    for (const [a, v] of [[0, 0] as const, ...bogen]) { const [px, pz] = P(s * a, 0); pts.push(px, y + v + 0.14, pz); } decks.push({ w: breit, pts });
    const [ax, az] = P(s * (flach / 2 + R - 0.1), 0), [bx, bz] = P(s * x1, 0); decks.push({ w: breit, pts: [ax, y + h + 0.14, az, bx, y + h + 0.14, bz] });
    for (let k = 1; k < n; k++) if (bogen[k][1] > 0.5) solids.push(block(s * bogen[k][0], s * (bogen[k + 1]?.[0] ?? flach / 2 + R), y + bogen[k][1] - 0.35));
    solids.push(block(s * (flach / 2 + R), s * x1, y + h - 0.1), block(s * (x1 - 0.06), s * x1, y + h + rand, b, -b, y + h - 0.2));
    if (rand > 1.05) for (const q of [-1, 1]) solids.push(block(s * (flach / 2 + R + 0.05), s * x1, y + h + rand, q * b, q * (b - 0.06), y + h - 0.2));
  }
  return { decks, solids };
}
const skatepark = (): Partial<Landmark> => {
  const a = rampe(7, 0.35, 12, Math.atan2(0.485, 0.875), 9.6, 3.1, 0.35, 4.4, 1.7, 1.24), b = rampe(-10.5, 0.456, -7.5, 0.35, 6, 1.75, 0, 3, 1.3, 1), C = dreh(2, -12.5, 0.62);
  return { decks: [...a.decks, ...b.decks], solids: [...a.solids, ...b.solids, { top: 2.7, ring: [...C(-3.03, -1.22), ...C(3.03, -1.22), ...C(3.03, 1.22), ...C(-3.03, 1.22)] }], clear: [[7, 12, 9], [-10.5, -7.5, 7], [2, -12.5, 4.5]] };
};
/** Schaukelgestell: Füße im Abstand `u` entlang der Achse. */
const schaukel = (x: number, z: number, w: number, ...u: readonly number[]) => { const P = dreh(x, z, w); return u.flatMap((a) => [-1, 1].flatMap((s) => rund(0.12, [...P(a, s * 0.9), 1.6] as [number, number, number]))); };
const spielGross = (): Partial<Landmark> => ({
  decks: [{ w: 1.2, pts: [-9, 0.1, -1.2, -9, 2.5, -6.8] }, { w: 2.4, pts: [-9, 2.52, -9.2, -9, 2.52, -6.8] }, { w: 1, pts: [-7.8, 2.52, -8, -0.3, 3.52, -6] }, { w: 2.6, pts: [1, 3.52, -7.3, 1, 3.52, -4.7] }, { w: 0.9, pts: [2.3, 3.5, -5.95, 8.6, 1.93, 0.8] }, { w: 2.4, pts: [9, 1.92, 0.8, 9, 1.92, 3.2] }],
  solids: [...rund(0.13, ...([[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]] as const).flatMap(([u, v]) => [[-9 + u, -8 + v, 4.8], [1 + u * 1.08, -6 + v * 1.08, 5.3], [9 + u, 2 + v, 4.2]] as [number, number, number][])), ...rund(0.13, ...Array.from({ length: 5 }, (_, k): [number, number, number] => [1 + 1.4 * Math.cos(k * 1.2566), -6 + 1.4 * Math.sin(k * 1.2566), 2])),
    box(-10.2, -7.8, -9.28, -9.18, 3.6, 2.3), box(-0.3, 2.3, -7.4, -7.28, 5.2, 3.3), box(7.74, 7.84, 0.8, 3.2, 3, 1.7), ...rund(0.12, [8.45, 3.4, 2.9], [9.55, 3.4, 2.9], [8.45, 8.7, 2.9], [9.55, 8.7, 2.9]), ...rund(0.22, [6.4, 7.2, 0.8], [4.9, 7.6, 0.6], [3.5, 6.9, 0.75], [2, 6.5, 0.5], [0.4, 6.8, 0.65], [-1.1, 6, 0.45], [-2.5, 4.9, 0.6]),
    box(0.72, 1.28, -1.6, 2.4, 0.6), box(12.4, 14.3, 1.7, 2.3, 0.6), box(-14, -12.2, -8.3, -7.7, 0.6), ...schaukel(5.2, 12.2, 0, -2.8, 0.2, 2.8), box(-5.5, -3.5, -12.8, -11.6, 0.75), ...rund(0.45, [-13.5, -11.6, 0.6], [13.6, 11.8, 0.6], [2.6, 14.6, 0.5]), ...rund(0.6, [-3.9, 2.2, 0.5], [12.6, -1.4, 0.7], [12.4, 14, 0.5])],
  clear: [[-9, -5.5, 5.5], [1, -5, 6], [9, 3, 6.5], [5.2, 12.2, 4.5], [-4.5, -12.2, 2.5], [2, 6, 5], [-13.8, -8, 3]],
});
const spielKlein = (): Partial<Landmark> => ({
  decks: [{ w: 0.95, pts: [0.6, 0.08, -14, -1.05, 1.5, -14] }, { w: 1.9, pts: [-2, 1.52, -14.95, -2, 1.52, -13.05] }],
  solids: [...rund(0.12, [-2.95, -14.95, 3.6], [-1.05, -14.95, 3.6], [-1.05, -13.05, 3.6], [-2.95, -13.05, 3.6]), box(-2.95, -1.05, -15.08, -14.98, 2.4, 1.3), box(-3.08, -2.98, -14.95, -13.05, 2.4, 1.3), box(-2.28, -1.72, -11.6, -9.9, 0.6), ...rund(0.35, [-1, 0.5, 4.5]), ...rund(0.35, [1.5, 9, 0.9], [-5.2, -6.5, 0.9], [-3.2, -6, 0.9]), ...schaukel(-1.5, 16.5, 0.15, -3, 0, 3), ...rund(0.6, [6.6, -8, 0.5], [6.4, 5.4, 0.5])],
  clear: [[-1.5, -13, 4], [-1, 0.5, 5], [1.5, 9, 3], [-1.5, 16.5, 5], [-4.2, -6.2, 2.5]],
});
/** Balancierpfad: Enden der Stämme [x, z, Bodenhöhe], wie im Skript. */
const BALKEN = [[1, 0.5, -0.03], [-1.8, 4.2, 0.07], [0.8, 8, 0.09], [-2.6, 11, 0.17], [-1.2, 15.2, 0.27], [-5.4, 17.6, 0.33], [-4.6, 22, 0.44], [-9, 25.2, 0.53]] as const;
const balance = (): Partial<Landmark> => ({
  decks: BALKEN.slice(1).map(([x, z, h], i) => ({ w: 0.42, pts: [BALKEN[i][0], BALKEN[i][2] + 0.61, BALKEN[i][1], x, h + (i % 2 ? 0.61 : 0.8), z] })),
  solids: [...rund(0.08, ...([[0, 0, 2.7], [1.6, 0, 2.7], [3.2, 0, 2.3], [4.8, 0, 2.3], [0, 2.6, 2.7], [1.6, 2.6, 2.7], [3.2, 2.6, 2.3], [-1.8, 0, 1.5], [-1.8, 2.6, 1.5]] as const).map(([u, v, h]) => [2.1 + u, -13.1 + v, h - 0.12] as const)), box(7.2, 7.8, -12.2, -10.7, 0.4), box(5.26, 5.34, -13.1, -10.5, 1.9)],
  clear: [[4, -12, 5], [0, 4, 3], [-1, 9, 3], [-2, 14, 3], [-5, 20, 3], [-8, 24, 2.5]], paved: [[4, -12, 4.6]],
});
/** Bodenhöhe am Lehrbienenstand neben dem Blindengarten. */
const HAUS_Y = 11.95;
export const PARK: readonly Landmark[] = [
  ...BRUECKEN.map((_, i) => bruecke(i)),
  at(-7204, 2566, 17.85, 'Spielplatz-Rheinaue', 200, { file: 'park', ...spielGross() }), at(-7094, 2374, 8.3, 'Spielplatz-Seilpyramide', 180, { file: 'park', ...spielKlein() }),
  at(-7293, 2250, 13.1, 'Balancierpfad', 140, { file: 'park', ...balance() }), at(-6616, 2572, 9, 'Skatepark-Rheinaue', 260, { file: 'park', ...skatepark() }),
  { ...at(-7713, 2029, HAUS_Y, 'Bienenhaus', 220, { file: 'park', solids: [box(-4.15, 4.15, -2.15, 2.1, 3.7), ...rund(0.1, [-4, 3.15, 2.6], [-1.33, 3.15, 2.6], [1.33, 3.15, 2.6], [4, 3.15, 2.6]), box(4.9, 6.5, 3.35, 3.45, 1.7), ...rund(0.35, [6.4, 0.6, 1.1], [7.6, -0.2, 1.4], [6.5, -1.5, 1.1], [7.8, -2.1, 1.4])], clear: [[1.5, 0.5, 8.5]] }), a: [-7713 - Math.cos(0.6), 2029 - Math.sin(0.6)], b: [-7713 + Math.cos(0.6), 2029 + Math.sin(0.6)] }, // Schauseite nach Südwesten
];

/** Kleinteile: Modell, Reichweite (m), Halbmesser und Höhe des Hindernisses (0 = keins), Abstand, ab dem es erst erscheint. */
export const FORMEN = {
  schach: ['Schachtisch', 110, 0.7, 0.8, 0], muehle: ['Muehletisch', 110, 0.7, 0.8, 0], picknick: ['Picknicktisch-Aue', 110, 0.85, 0.8, 0], grill: ['Grillstelle-Aue', 110, 0.8, 0.6, 0], weiser: ['Wegweiser-Aue', 120, 0.1, 2.8, 0], plan: ['Parkplan-Aue', 130, 0.7, 2.4, 0],
  weide: ['Trauerweide', 65, 0.6, 6, 0], schlank: ['Trauerweide-schlank', 65, 0.6, 6, 0], weideFern: ['Trauerweide-fern', 330, 0, 0, 65], schilf: ['Schilf-hoch', 65, 0, 0, 0], schilfBreit: ['Schilf-breit', 65, 0, 0, 0], rosen: ['Seerosen', 60, 0, 0, 0], steine: ['Ufersteine', 45, 0, 0, 0],
  gans: ['Graugans', 70, 0, 0, 0], steht: ['Graugans-steht', 60, 0, 0, 0], grast: ['Graugans-grast', 60, 0, 0, 0], erpel: ['Stockerpel', 55, 0, 0, 0], ente: ['Stockente', 55, 0, 0, 0], schwan: ['Hoeckerschwan', 130, 0, 0, 0],
  deckeRot: ['Picknickdecke-rot', 90, 0, 0, 0], deckeBlau: ['Picknickdecke-blau', 90, 0, 0, 0], deckeGelb: ['Picknickdecke-gelb', 90, 0, 0, 0], tret: ['Tretboot-faehrt', 170, 0, 0, 0], tretHell: ['Tretboot-faehrt-hell', 170, 0, 0, 0], ruder: ['Ruderboot-faehrt', 170, 0, 0, 0],
  salbei: ['Staude-Salbei', 50, 0, 0, 0], phlox: ['Staude-Phlox', 50, 0, 0, 0], hut: ['Staude-Sonnenhut', 50, 0, 0, 0],
} as const;
export type ParkForm = keyof typeof FORMEN;
/** Nachts nicht da. */
export const TAGS: ReadonlySet<ParkForm> = new Set<ParkForm>(['deckeRot', 'deckeBlau', 'deckeGelb', 'tret', 'tretHell', 'ruder']);
export interface ParkTeil { form: ParkForm; x: number; y: number; z: number; ry: number; s: number; drift?: { r: number; v: number; a: number } }

/** Feste Plätze nach OpenStreetMap: [x, z, Drehung]. Um jede Mitte der Steintische stehen fünf Gruppen, wie auf den Fotos der Plätze. */
const RUNDE = [[0, 0], [3.4, 1.2], [-3.1, 1.9], [1.3, -3.5], [-2.2, -3]] as const;
const FEST: readonly (readonly [ParkForm, number, number, number])[] = [
  ...([[-7736.6, 1767], [-7471.6, 1693.4], [-7334.1, 1758.4]] as const).flatMap(([x, z], k) => RUNDE.map(([a, b], i) => [(i + k) % 3 ? 'schach' : 'muehle', x + a, z + b, i * 0.7] as const)),
  ...([[-7883.6, 1847.4], [-7892.8, 1844.6], [-7901.7, 1841.8], [-7911.5, 1838.7], [-7920.7, 1835.9], [-7930.4, 1832.9]] as const).map(([x, z]) => ['picknick', x, z, 0.3] as const),
  ...([[-7105.7, 1937.9], [-7581.1, 1882.6], [-7338.4, 1902], [-7333.2, 1890.9], [-7274.5, 1879.1], [-7059.4, 1961.9], [-7053.1, 1959.4], [-6932.2, 2021.8], [-6846.2, 2061], [-6726.5, 2193.1], [-6861.9, 2223.1], [-6728.1, 2253.1]] as const).map(([x, z], i) => ['grill', x, z, i * 1.3] as const),
  ...([[-7376.3, 2147.8], [-7369.8, 1715.6], [-7370.6, 1957.2], [-7219.6, 2189.1], [-7252.6, 2199.2], [-7387, 2105.3], [-7419, 2099.2], [-7342.5, 1766.1], [-6851.1, 2284.9], [-6867.1, 2308.1], [-7083.5, 2235.3], [-7319.7, 2297.3], [-6656, 2060.7], [-6954.7, 2735.9], [-6901.5, 2748.1]] as const).map(([x, z]) => ['weiser', x, z, 0] as const),
  ...([[-7673.7, 2024.9, 0.6], [-7413.3, 2109.3, 0.4], [-7224.5, 2405.2, 2.4], [-7752.4, 1808.5, 1.2]] as const).map(([x, z, w]) => ['plan', x, z, w] as const),
  ['steine', -7498.4, 2001.6, 0.4], ['steine', -7500.3, 2001.2, 2.1], ['steine', -7499.3, 2000.6, 4], // Böschung neben der Kaskade
];

const hash = (x: number, z: number, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
/** Langsamer Wechsel entlang des Ufers (0–1). */
const wechsel = (x: number, z: number, k: number) => 0.5 + 0.25 * (Math.sin(x * 0.071 + k * 2.1 + 1.7 * Math.sin(z * 0.043 + k)) + Math.sin(z * 0.083 - k * 1.3 + 1.3 * Math.sin(x * 0.037)));
const drin = (rings: readonly (readonly number[])[], x: number, z: number) => { let on = false; for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[j + 1] > z !== r[i + 1] > z && x < ((r[i] - r[j]) * (z - r[j + 1])) / (r[i + 1] - r[j + 1]) + r[j]) on = !on; return on; };
/** Beläge, auf denen nichts wächst. */
const WEG: ReadonlySet<number> = new Set([Ground.kies, Ground.sand, Ground.asphalt, Ground.gehasphalt, Ground.platten, Ground.pflaster, Ground.kopfstein, Ground.naturstein, Ground.schotter, Ground.spielfeld, Ground.tartan, Ground.asche, Ground.beton, Ground.fahrpflaster, Ground.parkplatz, Ground.granit]);
/** Hier bleibt das Ufer frei: Bootsverleih, Kaskade, Japanischer Garten [x, z, Halbmesser]. */
const FREI = [[-7668, 1893, 16], [-7667, 1913, 14], [-7645, 1930, 16], [-7495, 2010, 24], [-7568, 2140, 48]] as const;
const HAUT = [0xe0b48c, 0xd2a078, 0xc08a62, 0x8a5a3c, 0xf0c8a4], STOFF = [0x2f80c8, 0xd0443a, 0xf0ede2, 0x3f8a52, 0xe2a93a, 0x6b4a8c, 0x26303c, 0xd98aa8];
/** Plätze der Bauten aus `PARK` (Spielplätze, Bienenhaus): [x, z, Halbmesser]. */
const amBau = (x: number, z: number) => ([[-7204, 2566, 22], [-7094, 2374, 22], [-7293, 2250, 30], [-7713, 2029, 11]] as const).some(([a, b, r]) => Math.hypot(a - x, b - z) < r);
/** Abstand (m) zur nächsten Pontonbrücke. */
const zurBruecke = (x: number, z: number) => { let d = 1e9; for (const [, , , p] of BRUECKEN) for (let i = 3; i < p.length; i += 3) { const ax = p[i - 3], az = p[i - 1], dx = p[i] - ax, dz = p[i + 2] - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - ax - dx * k, z - az - dz * k)); } return d; };

/**
 * Kleinteile einer Kachel (Ecke `ox`, `oz`; `size` m groß; `Y` = Bodenhöhe ab der Ecke). Nimmt Bäume und Büsche, die einer Weide oder einem Tisch
 * im Weg stehen, aus der Kachel und gibt die Hindernisse in cm zurück. Eigene Zufallszahlen aus dem Ort, deshalb bleibt der Rest der Kachel gleich.
 */
export function parkTeile(t: Pick<BonnTile, 'water' | 'areas' | 'things'>, ox: number, oz: number, size: number, Y: (x: number, z: number) => number): { teile: ParkTeil[]; solids: { base: number; top: number; ring: number[] }[]; leute: BeachPerson[] } {
  const teile: ParkTeil[] = [], solids: { base: number; top: number; ring: number[] }[] = [], weg: [number, number, number][] = [], leute: BeachPerson[] = [];
  if (ox + size < -8000 || ox > -6350 || oz + size < 1600 || oz > 2850) return { teile, solids, leute };
  const stelle = (form: ParkForm, x: number, y: number, z: number, ry: number, s = 1) => {
    teile.push({ form, x, y, z, ry, s }); const [, , r, h] = FORMEN[form];
    if (r) solids.push({ base: Math.round((y - 0.5) * 100), top: Math.round((y + h * s) * 100), ring: Array.from({ length: 8 }, (_, i) => [Math.round((x - ox + r * s * Math.cos(i * 0.7854)) * 100), Math.round((z - oz + r * s * Math.sin(i * 0.7854)) * 100)]).flat() });
  };
  for (const [form, x, z, w] of FEST) if (x >= ox && x < ox + size && z >= oz && z < oz + size) { stelle(form, x, Y(x - ox, z - oz), z, w); weg.push([x, z, form === 'grill' ? 2.6 : 1.8]); }
  const wege = t.areas.filter((a) => WEG.has(a.kind)), belag = (x: number, z: number) => wege.some((a) => drin(a.rings, (x - ox) * 100, (z - oz) * 100)), gruen = (x: number, z: number, r: number) => ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => belag(x + a, z + b));
  const innen = (x: number, z: number, m = 0) => x >= ox + m && x < ox + size - m && z >= oz + m && z < oz + size - m, frei = (x: number, z: number, r: number) => zurBruecke(x, z) > r && !FREI.some(([a, b, q]) => Math.hypot(x - a, z - b) < q);
  const stamm = (x: number, z: number) => t.things.some((o) => (o.kind === ThingKind.laubbaum || o.kind === ThingKind.nadelbaum || o.kind === ThingKind.busch) && Math.hypot(o.x / 100 + ox - x, o.z / 100 + oz - z) < 1.1);
  const weiden: [number, number][] = [], herden: [number, number][] = [], boote: [number, number, number][] = [];
  for (const { y: cm, rings } of t.water) {
    if (cm < 400 || cm > 640) continue; const y = cm / 100, nass = (x: number, z: number) => drin(rings, (x - ox) * 100, (z - oz) * 100);
    for (const r of rings) for (let i = 0, j = r.length - 2, rest = 0; i < r.length; j = i, i += 2) {
      const ax = r[j] / 100, az = r[j + 1] / 100, dx = r[i] / 100 - ax, dz = r[i + 1] / 100 - az, l = Math.hypot(dx, dz);
      if (l < 0.01 || (Math.abs(dx) < 0.02 && (ax < 0.05 || ax > size - 0.05)) || (Math.abs(dz) < 0.02 && (az < 0.05 || az > size - 0.05))) continue; // Schnittkante der Kachel, kein Ufer
      let nx = -dz / l, nz = dx / l; const mx = ox + ax + dx / 2, mz = oz + az + dz / 2; if (nass(mx + nx * 0.3, mz + nz * 0.3)) { nx = -nx; nz = -nz; } // n zeigt zum Land
      for (; rest < l; rest += 2.4) {
        const x = ox + ax + (dx * rest) / l, z = oz + az + (dz * rest) / l, h = hash(x, z), a = wechsel(x, z, 1), ry = Math.atan2(nx, nz) + (h - 0.5) * 0.5;
        if (!innen(x, z)) continue;
        if (frei(x, z, 3.6)) {
          const sx = x - nx * (0.45 + h * 0.5), sz = z - nz * (0.45 + h * 0.5);
          if (a > 0.66 && h < 0.8 && nass(sx, sz)) stelle(h < 0.4 ? 'schilf' : 'schilfBreit', sx, y, sz, ry, 0.8 + 0.45 * hash(x, z, 2));
          else if (a < 0.4 && h < 0.24) stelle('steine', x - nx * 0.15, y, z - nz * 0.15, ry, 0.8 + 0.5 * hash(x, z, 3));
          const b = wechsel(x, z, 5), o = 3.2 + 3 * hash(x, z, 4), rx = x - nx * o, rz = z - nz * o;
          if (b > 0.7 && hash(x, z, 6) < 0.24 && innen(rx, rz) && [0, 1, 2, 3].every((k) => nass(rx + 2.6 * Math.cos(k * 1.571), rz + 2.6 * Math.sin(k * 1.571)))) stelle('rosen', rx, y, rz, h * 6.28, 0.75 + 0.4 * h);
        }
        const wx = x + nx * 3.4, wz = z + nz * 3.4;
        if (hash(x, z, 7) < 0.07 && innen(wx, wz, 1) && frei(wx, wz, 9) && !weiden.some(([p, q]) => Math.hypot(p - wx, q - wz) < 30) && gruen(wx, wz, 2.2) && !nass(wx + nx * 2, wz + nz * 2)) { // die Fernfassung steht am selben Ort
          weiden.push([wx, wz]); weg.push([wx, wz, 5.2]); const s = 0.85 + 0.35 * hash(x, z, 8), g = Y(wx - ox, wz - oz) - 0.05, dreht = h * 6.28; stelle(h < 0.6 ? 'weide' : 'schlank', wx, g, wz, dreht, s); stelle('weideFern', wx, g, wz, dreht, s);
        }
        const gx = x + nx * 7, gz = z + nz * 7;
        if (hash(x, z, 9) < 0.03 && innen(gx, gz, 6) && frei(gx, gz, 10) && gruen(gx, gz, 4) && !weiden.some(([p, q]) => Math.hypot(p - gx, q - gz) < 7) && !herden.some(([p, q]) => Math.hypot(p - gx, q - gz) < 60)) {
          herden.push([gx, gz]); const n = 5 + Math.floor(hash(gx, gz) * 5);
          for (let k = 0; k < n; k++) { const w = k * 2.4 + h, q = 0.9 + 1.15 * Math.sqrt(k), px = gx + q * Math.cos(w), pz = gz + q * Math.sin(w); if (!nass(px, pz) && !stamm(px, pz)) stelle(hash(px, pz) < 0.62 ? 'grast' : 'steht', px, Y(px - ox, pz - oz), pz, hash(px, pz, 1) * 6.28, 0.92 + 0.16 * hash(px, pz, 2)); }
        }
      }
      rest -= l;
    }
    // Boote: Kreise auf dem offenen See, der größte, der passt
    for (let gx = Math.ceil(ox / 62) * 62; gx < ox + size; gx += 62) for (let gz = Math.ceil(oz / 62) * 62; gz < oz + size; gz += 62) {
      const h = hash(gx, gz, 21), x = gx + 14 * hash(gx, gz, 22), z = gz + 14 * hash(gx, gz, 23); if (h > 0.75) continue;
      const r = [22, 16, 11].find((q) => frei(x, z, q + 6) && Array.from({ length: 16 }, (_, k) => k * 0.3927).every((w) => [q + 3, q - 3].every((g) => innen(x + g * Math.cos(w), z + g * Math.sin(w)) && nass(x + g * Math.cos(w), z + g * Math.sin(w))))); if (!r) continue;
      const v = (h < 0.37 ? 1 : -1) * (0.7 + 0.5 * hash(gx, gz, 24)), art: ParkForm = h < 0.3 ? 'tret' : h < 0.55 ? 'tretHell' : 'ruder'; boote.push([x, z, r]); teile.push({ form: art, x, y, z, ry: 0, s: 1, drift: { r, v, a: h * 50 } });
    }
    // Schwimmende Vögel: Raster über die offene Wasserfläche, jeder Trupp zieht gemeinsam einen Kreis
    for (let gx = Math.ceil(ox / 34) * 34; gx < ox + size; gx += 34) for (let gz = Math.ceil(oz / 34) * 34; gz < oz + size; gz += 34) {
      const h = hash(gx, gz, 11), x = gx + 8 * hash(gx, gz, 12), z = gz + 8 * hash(gx, gz, 13); if (h > 0.62 || !innen(x, z) || !frei(x, z, 11) || boote.some(([a, b, r]) => Math.abs(Math.hypot(a - x, b - z) - r) < 9) || ![0, 1, 2, 3, 4, 5, 6, 7].every((k) => innen(x + 7.5 * Math.cos(k * 0.785), z + 7.5 * Math.sin(k * 0.785)) && nass(x + 7.5 * Math.cos(k * 0.785), z + 7.5 * Math.sin(k * 0.785)))) continue;
      const v = (h < 0.3 ? 1 : -1) * (0.22 + 0.2 * hash(gx, gz, 14)), trupp: readonly ParkForm[] = h < 0.1 ? ['schwan', 'schwan'] : h < 0.34 ? ['gans', 'gans', 'gans', 'gans', 'gans', 'gans', 'gans'] : ['erpel', 'ente', 'ente', 'erpel', 'ente'];
      trupp.forEach((form, k) => { const r = 4 + 1.5 * hash(gx + k, gz, 15), jung = form === 'gans' && k > 0 && k < trupp.length - 1; teile.push({ form, x, y, z, ry: 0, s: jung ? 0.66 + 0.08 * hash(k, gz) : 1, drift: { r, v, a: h * 40 - Math.sign(v) * k * (form === 'schwan' ? 0.5 : 0.2) } }); });
    }
  }
  // Blumenbeete: Stauden in Tuffs, je Farbe ein paar nebeneinander (das Beet des Bodens bleibt darunter für die Ferne)
  for (const a of t.areas) if (a.kind === Ground.beet) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < a.rings[0].length; i += 2) { x0 = Math.min(x0, a.rings[0][i]); x1 = Math.max(x1, a.rings[0][i]); z0 = Math.min(z0, a.rings[0][i + 1]); z1 = Math.max(z1, a.rings[0][i + 1]); }
    const x = ox + (x0 + x1) / 200, z = oz + (z0 + z1) / 200; if (!inAue(x, z)) continue; const im = (p: number, q: number) => drin(a.rings, (p - ox) * 100, (q - oz) * 100);
    for (let gx = Math.ceil((ox + x0 / 100) / 1.35) * 1.35; gx < ox + x1 / 100; gx += 1.35) for (let gz = Math.ceil((oz + z0 / 100) / 1.35) * 1.35; gz < oz + z1 / 100; gz += 1.35) {
      const p = gx + 0.7 * (hash(gx, gz, 31) - 0.5), q = gz + 0.7 * (hash(gx, gz, 32) - 0.5); if (!innen(p, q) || ![[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].every(([u, v]) => im(p + u, q + v)) || amBau(p, q)) continue;
      const w = hash(Math.floor(gx / 3.1), Math.floor(gz / 3.1), 33); stelle(w < 0.36 ? 'salbei' : w < 0.68 ? 'phlox' : 'hut', p, Y(p - ox, q - oz) - 0.03, q, hash(gx, gz, 34) * 6.28, 0.75 + 0.3 * hash(gx, gz, 35));
    }
  }
  // Picknick und Ballspiel auf dem Rasen, abseits von Wegen, Bäumen und hohem Gras
  const andere = t.areas.filter((a) => a.kind !== Ground.rasen && a.kind !== Ground.wiese), rasen = t.areas.filter((a) => a.kind === Ground.rasen || a.kind === Ground.wiese), platz = (x: number, z: number, r: number) => innen(x, z, r + 0.5) && inAue(x, z) && hochgras(x, z, false) < 0.1 && Math.abs(Y(x - ox + r, z - oz) - Y(x - ox - r, z - oz)) < 0.05 * r && Math.abs(Y(x - ox, z - oz + r) - Y(x - ox, z - oz - r)) < 0.05 * r
    && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => { const p = (x + a - ox) * 100, q = (z + b - oz) * 100; return rasen.some((o) => drin(o.rings, p, q)) && !andere.some((o) => drin(o.rings, p, q)) && !t.water.some((o) => drin(o.rings, p, q)); })
    && !weg.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + r) && !t.things.some((o) => Math.hypot(o.x / 100 + ox - x, o.z / 100 + oz - z) < r + 0.8) && !herden.some(([a, b]) => Math.hypot(a - x, b - z) < r + 5) && !amBau(x, z);
  const person = (pose: BeachPerson['pose'], x: number, z: number, ry: number, team?: string) => { const h = hash(x, z, 41), g = hash(x, z, 42); leute.push({ tags: true, pose, x, y: Y(x - ox, z - oz) + (team ? 0 : 0.03), z, ry, skin: HAUT[Math.floor(h * HAUT.length)], cloth: STOFF[Math.floor(g * STOFF.length)], br: [0, 0], ...(team && { team }) }); };
  for (let gx = Math.ceil(ox / 27) * 27; gx < ox + size; gx += 27) for (let gz = Math.ceil(oz / 27) * 27; gz < oz + size; gz += 27) {
    const h = hash(gx, gz, 51), x = gx + 12 * hash(gx, gz, 52), z = gz + 12 * hash(gx, gz, 53); if (h > 0.42) continue;
    if (h < 0.05) { if (platz(x, z, 4)) { const n = 3 + Math.floor(hash(gx, gz, 54) * 2); for (let k = 0; k < n; k++) { const w = (k / n) * 6.283 + h * 90; person('play', x + 3.4 * Math.cos(w), z + 3.4 * Math.sin(w), Math.atan2(-Math.cos(w), -Math.sin(w)), `aue:${gx}:${gz}`); } } continue; }
    if (!platz(x, z, 1.6)) continue; const ry = hash(gx, gz, 55) * 6.28, P = dreh(x, z, ry), n = Math.floor(hash(gx, gz, 56) * 3.4);
    stelle(h < 0.18 ? 'deckeRot' : h < 0.31 ? 'deckeBlau' : 'deckeGelb', x, Y(x - ox, z - oz) + 0.01, z, ry);
    for (let k = 0; k < n; k++) { const [a, b, w] = [[-0.35, -0.45, 0.3], [0.62, -0.3, -0.9], [-0.75, 0.1, 1.5]][k], [p, q] = P(a, b); person(k === 1 && hash(gx, gz, 57) < 0.35 ? 'lie' : 'sit', p, q, ry + w); }
  }
  if (weg.length) t.things = t.things.filter((o) => (o.kind !== ThingKind.laubbaum && o.kind !== ThingKind.nadelbaum && o.kind !== ThingKind.busch) || !weg.some(([x, z, r]) => Math.hypot(o.x / 100 + ox - x, o.z / 100 + oz - z) < r));
  return { teile, solids, leute };
}
