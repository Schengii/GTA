/**
 * Tankstellen, Spielplätze, Sportplätze, Freibäder und Schulhöfe in Bonn. `scripts/bonn/orte.mjs` legt fest, was wo steht (`public/bonn/orte.bin`, eine Datei für die
 * ganze Stadt), `orteAnwenden` ergänzt damit beim Bau im Hintergrund die gelesene Kachel, `freizeitBauen` stellt die Modelle auf (`freizeit.bin` aus
 * `scripts/blender/bonn_freizeit.py`). So bleiben die Kacheldateien unverändert. Node liest diese Datei direkt, deshalb ohne Abhängigkeiten außer `format.ts`.
 */
import type { BonnTile, Line, Thing } from './format.ts';
import { Reader, Writer } from './format.ts';

/** Kasten im eigenen Maß des Modells: x0, x1, z0, z1, Höhe und Unterkante (m). */
export type Kasten = readonly [number, number, number, number, number, number?];
export interface Freizeitding {
  /** Name des Modells */ name: string; /** Halbmesser (m), den es zum Aufstellen braucht */ r: number; /** Sichtweite (Ring in `fassaden.ts`) */ ring: 'fine' | 'mid' | 'wide';
  /** Hindernisse */ hart?: readonly Kasten[]; /** Begehbare Flächen: Breite und Mittellinie [x, y, z, …] im eigenen Maß */ decks?: readonly { w: number; pts: readonly number[] }[];
  /** Länge und Breite (m), auf die das Modell gestreckt wird; 0 = feste Größe */ mass?: readonly [number, number]; /** Wirft Schatten */ wirft?: true;
}
/** Vier Pfosten eines Rechtecks. */
const pfosten = (a: number, b: number, h: number, d = 0.08): Kasten[] => [-1, 1].flatMap((s) => [-1, 1].map((t): Kasten => [s * a - d, s * a + d, t * b - d, t * b + d, h]));
/** Tor: zwei Pfosten und die Netzstangen dahinter; Mündung nach +z. */
const tor = (b: number, tief: number, h: number): Kasten[] => [-1, 1].map((s): Kasten => [s * b - 0.07, s * b + 0.07, -0.07, 0.07, h]).concat([[-b, b, -tief - 0.05, -tief + 0.05, 1]]);
/** Reihenfolge = Nummer in `orte.bin`; nach einer Änderung `orte.mjs` laufen lassen (`freizeit.test.ts` prüft die Fassung). Maße wie in `bonn_freizeit.py`: x quer, z nach vorn. */
export const FREIZEIT = [
  // Tankstelle
  { name: 'Zapfsaeule', r: 0.8, ring: 'mid', hart: [[-0.56, 0.56, -0.3, 0.3, 1.95]], wirft: true },
  { name: 'Zapfinsel', r: 2.4, ring: 'mid', mass: [5, 0] },
  { name: 'Preismast-Rheinol', r: 1, ring: 'wide', hart: [[-0.95, 0.95, -0.17, 0.17, 6]], wirft: true },
  { name: 'Preismast-Tankeck', r: 1, ring: 'wide', hart: [[-0.95, 0.95, -0.17, 0.17, 6]], wirft: true },
  { name: 'Preismast-Sprint', r: 1, ring: 'wide', hart: [[-0.95, 0.95, -0.17, 0.17, 6]], wirft: true },
  { name: 'Preismast-Bergoel', r: 1, ring: 'wide', hart: [[-0.95, 0.95, -0.17, 0.17, 6]], wirft: true },
  { name: 'Tankdach-Band', r: 0, ring: 'wide', mass: [1, 0] },
  { name: 'Tankleuchte', r: 0, ring: 'mid' },
  { name: 'Tankdach', r: 0, ring: 'wide', hart: [[-3.7, -3.4, -0.15, 0.15, 4.8], [3.4, 3.7, -0.15, 0.15, 4.8]], wirft: true },
  { name: 'Luftsaeule', r: 0.4, ring: 'mid', hart: [[-0.25, 0.25, -0.2, 0.2, 1.5]] },
  { name: 'Staubsauger', r: 0.6, ring: 'mid', hart: [[-0.4, 0.4, -0.35, 0.35, 1.9]] },
  { name: 'Gasflaschen', r: 0.8, ring: 'mid', hart: [[-0.75, 0.75, -0.35, 0.35, 1.7]] },
  { name: 'Ladesaeule', r: 0.4, ring: 'mid', hart: [[-0.22, 0.22, -0.15, 0.15, 1.6]] },
  // Spielplatz
  { name: 'Schaukel', r: 2.6, ring: 'mid', hart: [[-1.95, -1.75, -0.9, 0.9, 2.2], [1.75, 1.95, -0.9, 0.9, 2.2]], wirft: true },
  { name: 'Nestschaukel', r: 2.8, ring: 'mid', hart: [[-1.95, -1.75, -0.9, 0.9, 2.3], [1.75, 1.95, -0.9, 0.9, 2.3]], wirft: true },
  { name: 'Kletterturm', r: 4, ring: 'mid', hart: [...pfosten(0.8, 0.8, 3.4).map(([a, b, c, d, h]): Kasten => [a, b, c - 0.9, d - 0.9, h])], decks: [{ w: 1.5, pts: [0, 1.5, -1.65, 0, 1.5, -0.15] }, { w: 0.6, pts: [0, 1.5, -0.15, 0, 0.35, 2.4, 0, 0.3, 2.8] }, { w: 1, pts: [2.6, 0, -0.9, 0.75, 1.5, -0.9] }], wirft: true },
  { name: 'Spielburg', r: 5, ring: 'mid', hart: [...pfosten(0.85, 0.85, 4).flatMap(([a, b, c, d, h]): Kasten[] => [[a - 2.6, b - 2.6, c, d, h], [a + 2.6, b + 2.6, c, d, h - 0.6]])], decks: [{ w: 1.6, pts: [-3.4, 1.8, 0, -1.8, 1.8, 0] }, { w: 0.9, pts: [-1.8, 1.8, 0, 1.8, 1.4, 0] }, { w: 1.6, pts: [1.8, 1.4, 0, 3.4, 1.4, 0] }, { w: 0.6, pts: [-2.6, 1.8, 0.8, -2.6, 0.35, 3.8, -2.6, 0.3, 4.2] }, { w: 1, pts: [2.6, 0, 3, 2.6, 1.4, 0.8] }], wirft: true },
  { name: 'Rutsche', r: 2.8, ring: 'mid', hart: [[-0.35, 0.35, -2, -1.7, 1.2]], decks: [{ w: 0.6, pts: [0, 0, -2.6, 0, 1.8, -1.5, 0, 1.8, -1, 0, 0.35, 1.7, 0, 0.3, 2.1] }], wirft: true },
  { name: 'Seilpyramide', r: 3.6, ring: 'mid', hart: [[-0.1, 0.1, -0.1, 0.1, 4.6]], wirft: true },
  { name: 'Klettergeruest', r: 2.2, ring: 'mid', hart: pfosten(1.4, 0.6, 2.2), wirft: true },
  { name: 'Reckstangen', r: 1.8, ring: 'mid', hart: [[-1.5, -1.4, -0.05, 0.05, 1.8], [-0.05, 0.05, -0.05, 0.05, 1.8], [1.4, 1.5, -0.05, 0.05, 1.5]] },
  { name: 'Wippe', r: 1.8, ring: 'mid', hart: [[-0.2, 0.2, -0.2, 0.2, 0.6]] },
  { name: 'Federtier-Pferd', r: 0.7, ring: 'fine', hart: [[-0.2, 0.2, -0.35, 0.35, 0.9]] },
  { name: 'Federtier-Ente', r: 0.7, ring: 'fine', hart: [[-0.2, 0.2, -0.35, 0.35, 0.9]] },
  { name: 'Karussell', r: 1.4, ring: 'mid', hart: [[-0.75, 0.75, -0.75, 0.75, 0.9]] },
  { name: 'Sandbagger', r: 1, ring: 'fine', hart: [[-0.15, 0.15, -0.15, 0.15, 0.9]] },
  { name: 'Sandtisch', r: 0.9, ring: 'fine', hart: [[-0.6, 0.6, -0.35, 0.35, 0.6]] },
  { name: 'Spielhaus', r: 1.4, ring: 'mid', hart: [[-0.85, 0.85, -0.65, -0.55, 1.6], [-0.85, -0.75, -0.65, 0.6, 1.6], [0.75, 0.85, -0.65, 0.6, 1.6]], wirft: true },
  { name: 'Balancierbalken', r: 2, ring: 'fine', hart: [[-1.9, 1.9, -0.1, 0.1, 0.35]] },
  { name: 'Seilbahn', r: 0, ring: 'wide', hart: [[-0.7, 0.7, -0.15, 0.15, 3.4]], mass: [0, 26], wirft: true },
  { name: 'Spielplatzschild', r: 0.3, ring: 'fine', hart: [[-0.06, 0.06, -0.06, 0.06, 2]] },
  { name: 'Sandkasten', r: 2.1, ring: 'mid', mass: [3, 3] },
  // Sport
  { name: 'Fussballtor-Gross', r: 4, ring: 'wide', hart: tor(3.72, 2, 2.5), wirft: true },
  { name: 'Fussballtor-Jugend', r: 2.8, ring: 'mid', hart: tor(2.56, 1.4, 2.05), wirft: true },
  { name: 'Bolztor', r: 2, ring: 'mid', hart: [[-1.55, -1.45, -1, 0.05, 2.1], [1.45, 1.55, -1, 0.05, 2.1], [-1.5, 1.5, -1.05, -0.95, 2.1]], wirft: true },
  { name: 'Basketballkorb', r: 0.8, ring: 'mid', hart: [[-0.1, 0.1, -1.35, -1.15, 3]], wirft: true },
  { name: 'Tennisnetz', r: 0, ring: 'mid', hart: [[-6.4, 6.4, -0.05, 0.05, 1]] },
  { name: 'Volleyballnetz', r: 0, ring: 'mid', hart: [[-4.8, -4.65, -0.08, 0.08, 2.5], [4.65, 4.8, -0.08, 0.08, 2.5]] },
  { name: 'Tischtennisplatte', r: 1.7, ring: 'mid', hart: [[-1.37, 1.37, -0.76, 0.76, 0.78]], wirft: true },
  { name: 'Flutlichtmast', r: 0.5, ring: 'wide', hart: [[-0.18, 0.18, -0.18, 0.18, 16]], wirft: true },
  { name: 'Spielerbank', r: 2.6, ring: 'mid', hart: [[-2.5, 2.5, -0.75, -0.6, 2.1], [-2.5, -2.4, -0.75, 0.5, 2.1], [2.4, 2.5, -0.75, 0.5, 2.1], [-2.4, 2.4, -0.6, -0.1, 0.45]], wirft: true },
  { name: 'Eckfahne', r: 0.1, ring: 'fine' },
  { name: 'Ballfangnetz', r: 0, ring: 'wide', hart: [[-2, 2, -0.06, 0.06, 5]], mass: [4, 0] },
  { name: 'Bandenzaun', r: 0, ring: 'mid', hart: [[-1, 1, -0.05, 0.05, 1.1]], mass: [2, 0] },
  { name: 'Anzeigetafel', r: 1.6, ring: 'wide', hart: [[-1.3, -1.1, -0.1, 0.1, 3.4], [1.1, 1.3, -0.1, 0.1, 3.4]], wirft: true },
  { name: 'Quarterpipe', r: 2.4, ring: 'mid', hart: [[-1.8, 1.8, -1.9, -0.75, 1.1], [-1.8, 1.8, -0.75, -0.2, 0.5]], decks: [{ w: 3.6, pts: [0, 1.22, -1.9, 0, 1.22, -0.95, 0, 0.62, -0.35, 0, 0.22, 0.25, 0, 0, 1.2] }], wirft: true },
  { name: 'Skatebank', r: 2.4, ring: 'mid', decks: [{ w: 2.4, pts: [-2.3, 0, 0, -0.8, 0.62, 0, 0.8, 0.62, 0, 2.3, 0, 0] }], wirft: true },
  { name: 'Skatestange', r: 1.8, ring: 'fine', hart: [[-1.6, 1.6, -0.05, 0.05, 0.4]] },
  { name: 'Weitsprunggrube', r: 0, ring: 'mid', mass: [3, 8] },
  // Freibad
  { name: 'Sprungturm', r: 6, ring: 'wide', hart: [[-1.3, -1.1, -4.2, -0.6, 10.9], [1.1, 1.3, -4.2, -0.6, 10.9]], wirft: true,
    decks: [{ w: 2.2, pts: [0, 5, -4.2, 0, 5, 1.4] }, { w: 2.2, pts: [0, 10, -4.2, 0, 10, 1.6] }, { w: 0.9, pts: [2.9, 0, 0.4, 2.9, 2.5, -4.2] }, { w: 1, pts: [3.3, 2.5, -4.7, 1.6, 2.5, -4.7] }, { w: 0.9, pts: [2.1, 2.5, -4.9, 2.1, 5, -0.6] }, { w: 1, pts: [2.5, 5, -0.3, 0, 5, -0.3] }, { w: 0.9, pts: [2.9, 5, -0.4, 2.9, 7.5, -4.6] }, { w: 1, pts: [3.3, 7.5, -4.9, 1.6, 7.5, -4.9] }, { w: 0.9, pts: [2.1, 7.5, -4.9, 2.1, 10, -0.6] }, { w: 1, pts: [2.5, 10, -0.3, 0, 10, -0.3] }] },
  { name: 'Sprungbrett-3m', r: 2.6, ring: 'mid', hart: [[-0.35, 0.35, -2.4, -1.6, 2.9]], decks: [{ w: 0.6, pts: [0, 0, -4.4, 0, 3, -2.6, 0, 3, 1.7] }], wirft: true },
  { name: 'Sprungbrett-1m', r: 2.2, ring: 'mid', hart: [[-0.3, 0.3, -2, -1.2, 0.9]], decks: [{ w: 0.6, pts: [0, 0, -3, 0, 1, -2.3, 0, 1, 1.6] }], wirft: true },
  { name: 'Startblock', r: 0.4, ring: 'mid', hart: [[-0.25, 0.25, -0.3, 0.3, 0.7]] },
  { name: 'Schwimmleine', r: 0, ring: 'mid', mass: [5, 0] },
  { name: 'Beckenleiter', r: 0, ring: 'fine' },
  { name: 'Wasserrutsche', r: 7, ring: 'wide', hart: [[-0.75, 0.75, -6.2, -4.8, 3.4]], decks: [{ w: 0.9, pts: [0, 0, -10, 0, 3.5, -6.3, 0, 3.5, -4.9] }, { w: 0.9, pts: [0, 3.5, -4.9, 0.9, 2.6, -2.6, 1.2, 1.7, -0.4, 0.5, 0.9, 1.6, 0, 0.4, 3] }], wirft: true },
  { name: 'Breitrutsche', r: 5, ring: 'wide', hart: [[-1.5, 1.5, -4.2, -3.1, 1.9]], decks: [{ w: 2.6, pts: [0, 0, -6.4, 0, 2, -4.2, 0, 2, -3.1, 0, 0.3, 1.6] }], wirft: true },
  { name: 'Aufsichtsturm', r: 1.2, ring: 'mid', hart: pfosten(0.7, 0.7, 2.9), wirft: true },
  { name: 'Freibaddusche', r: 0.7, ring: 'mid', hart: [[-0.1, 0.1, -0.1, 0.1, 2.2]] },
  { name: 'Umkleide', r: 1.6, ring: 'mid', hart: [[-1.4, 1.4, -0.75, -0.65, 1.95], [-1.4, -1.3, -0.75, 0.75, 1.95], [1.3, 1.4, -0.75, 0.75, 1.95]], wirft: true },
  { name: 'Badeliege', r: 1, ring: 'fine', hart: [[-0.35, 0.35, -0.95, 0.95, 0.35]] },
  { name: 'Badeschirm', r: 1.4, ring: 'mid', hart: [[-0.05, 0.05, -0.05, 0.05, 2.2]], wirft: true },
  { name: 'Drehkreuz', r: 1.2, ring: 'mid', hart: [[-1.1, -0.9, -0.3, 0.3, 1.1], [0.9, 1.1, -0.3, 0.3, 1.1]] },
  // Schule
  { name: 'Schulschild-Grundschule', r: 1, ring: 'mid', hart: [[-0.95, 0.95, -0.06, 0.06, 1.8]] },
  { name: 'Schulschild-Gymnasium', r: 1, ring: 'mid', hart: [[-0.95, 0.95, -0.06, 0.06, 1.8]] },
  { name: 'Schulschild-Gesamtschule', r: 1, ring: 'mid', hart: [[-0.95, 0.95, -0.06, 0.06, 1.8]] },
  { name: 'Schulschild-Realschule', r: 1, ring: 'mid', hart: [[-0.95, 0.95, -0.06, 0.06, 1.8]] },
  { name: 'Schulschild-Berufskolleg', r: 1, ring: 'mid', hart: [[-0.95, 0.95, -0.06, 0.06, 1.8]] },
  { name: 'Schulschild-Schule', r: 1, ring: 'mid', hart: [[-0.95, 0.95, -0.06, 0.06, 1.8]] },
  { name: 'Schulschild-Kita', r: 1, ring: 'mid', hart: [[-0.95, 0.95, -0.06, 0.06, 1.8]] },
  { name: 'Rundbank', r: 1.4, ring: 'mid', hart: [[-0.95, 0.95, -0.95, 0.95, 0.45]] },
  { name: 'Sitzstufen', r: 3, ring: 'mid', hart: [[-2.5, 2.5, -0.9, 0, 0.8], [-2.5, 2.5, 0, 0.6, 0.4]], wirft: true },
  { name: 'Pausendach', r: 3.6, ring: 'wide', hart: pfosten(2.7, 1.2, 2.6), wirft: true },
  { name: 'Fahrraddach', r: 3.2, ring: 'mid', hart: [[-2.9, -2.8, -0.9, -0.8, 2.2], [2.8, 2.9, -0.9, -0.8, 2.2], [-0.05, 0.05, -0.9, -0.8, 2.2]], wirft: true },
] as const satisfies readonly Freizeitding[];
export type FreizeitTeil = (typeof FREIZEIT)[number]['name'];
const NR = new Map<string, number>(FREIZEIT.map((f, i) => [f.name, i]));
/** Kennzahl der Liste: Stimmt sie nicht mit der in `orte.bin` überein, wurde die Liste geändert und `orte.mjs` nicht neu gestartet. */
export const KENNUNG = FREIZEIT.reduce((h, f) => { for (let i = 0; i < f.name.length; i++) h = (h * 31 + f.name.charCodeAt(i)) % 999983; return h; }, 7);

/** Ein aufgestelltes Modell: Lage in cm ab der Kachelecke, Drehung 0–255, Länge und Breite in Zehntelmetern (0 = wie gebaut), Farbe 0xRRGGBB (0 = zufällig), `y` in cm (null = auf dem Boden). */
export interface Ort { n: number; x: number; z: number; ry: number; l: number; b: number; farbe: number; y: number | null }
/** Zusätze einer Kachel: Modelle, Markierungen auf Plätzen, gewöhnliche Möbel, Fassaden mit Schaufenstern [x, z, Art] und Kreise [x, z, r], in denen Bäume und Büsche entfallen (cm). */
export interface OrteKachel { orte: Ort[]; lines: Line[]; things: Thing[]; laeden: [number, number, number][]; frei: [number, number, number][] }
export const leer = (): OrteKachel => ({ orte: [], lines: [], things: [], laeden: [], frei: [] });
export function ort(name: FreizeitTeil, x: number, z: number, ry: number, mehr: { l?: number; b?: number; farbe?: number; y?: number } = {}): Ort {
  const n = NR.get(name); if (n === undefined) throw new Error(`Freizeitding ${name} fehlt`);
  return { n, x: Math.round(x * 100), z: Math.round(z * 100), ry: ((Math.round((ry / (Math.PI * 2)) * 256) % 256) + 256) % 256, l: Math.round((mehr.l ?? 0) * 10), b: Math.round((mehr.b ?? 0) * 10), farbe: mehr.farbe ?? 0, y: mehr.y === undefined ? null : Math.round(mehr.y * 100) };
}

export function writeOrte(m: ReadonlyMap<string, OrteKachel>): Uint8Array {
  const w = new Writer(), list = <T>(l: readonly T[], f: (v: T) => void) => { w.u(l.length); l.forEach(f); }, farben = [...new Set([...m.values()].flatMap((k) => k.orte.map((o) => o.farbe)))]; w.u(KENNUNG); list(farben, (f) => w.u(f));
  list([...m], ([key, k]) => {
    const [cx, cz] = key.split('_').map(Number); w.i(cx); w.i(cz);
    list(k.orte, (o) => { w.u8(o.n); w.i(o.x); w.i(o.z); w.u8(o.ry); w.u(o.l); w.u(o.b); w.u(farben.indexOf(o.farbe)); w.i(o.y ?? -1e6); });
    list(k.lines, (l) => { w.u8(l.kind); w.u(l.a); w.u(l.b); w.ring(l.pts); }); list(k.things, (t) => { w.u8(t.kind); w.i(t.x); w.i(t.z); w.u8(t.ry & 255); w.u(t.n); });
    list(k.laeden, (q) => q.forEach((v) => w.i(v))); list(k.frei, (q) => q.forEach((v) => w.i(v)));
  });
  return w.done();
}
export function readOrte(b: Uint8Array): Map<string, OrteKachel> {
  const r = new Reader(b), k = r.u(); if (k !== KENNUNG) throw new Error(`orte.bin: Kennung ${k}, erwartet ${KENNUNG} (scripts/bonn/orte.mjs laufen lassen)`); const farben = r.list(() => r.u()), drei = (): [number, number, number] => [r.i(), r.i(), r.i()];
  return new Map(r.list((): [string, OrteKachel] => [`${r.i()}_${r.i()}`, {
    orte: r.list(() => { const o = { n: r.u8(), x: r.i(), z: r.i(), ry: r.u8(), l: r.u(), b: r.u(), farbe: farben[r.u()], y: r.i() as number | null }; if (o.y === -1e6) o.y = null; return o; }),
    lines: r.list(() => ({ kind: r.u8(), a: r.u(), b: r.u(), pts: r.ring(), name: '' })), things: r.list(() => ({ kind: r.u8(), x: r.i(), z: r.i(), ry: r.u8(), n: r.u() })), laeden: r.list(drei), frei: r.list(drei),
  }]));
}
