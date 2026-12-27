import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fetchBin, looked, scaled } from '../binFile';
import url from './cars.bin?url';
import serviceUrl from './service.bin?url';
import militaryUrl from './military.bin?url';
import animalsUrl from '../world/animals.bin?url';
import natureUrl from '../world/nature.bin?url';
import streetUrl from '../world/street.bin?url';
import parkUrl from '../world/park.bin?url';
import restUrl from '../world/rest.bin?url';
import marketUrl from '../world/market.bin?url';
import walkUrl from '../world/walk.bin?url';
import highwayUrl from '../world/highway.bin?url';
import beachUrl from '../world/beach.bin?url';
import type { CarGeometries, PartMat } from './carBody';
import { buildShell, type Piece } from './bodyShell';

/**
 * In Blender modellierte Karosserien (`scripts/blender/autos.py`, Nutzfahrzeuge `nutzfahrzeuge.py`, Militär `militaer.py`, Tiere `tiere.py`, Natur `natur.py`, Straßenmöbel `moebel.py`, Parks `park.py`, Bahnen `strassenbahn.py`, `zug.py`). Die Dateien werden einmal beim Start geholt
 * (`modelsLoad.ts`), erst danach lassen sich diese Modelle bauen; alle anderen kommen aus `carBody.ts`.
 * Aufbau: Länge (u32), JSON {Modell: {plates, seat, parts: [[Material, Punkte, Indizes]]}}, je Teil int16 Lage
 * (1/`scale` m, sonst 0,2 mm; Flugzeuge gröber, weil ihre Flügel weiter reichen), int8 Normale, u16 Indizes.
 * Steht hinter den Indizes eine 1, folgen auf die Normalen RGB-Bytes (sRGB) je Punkt: weiche Vertexfarben (Fell).
 * Danach kann die Kennung des Bauteils stehen (`headL`, `doorR+`, `hood!`, siehe `bodyShell.ts`) und zuletzt die Nummer eines
 * früheren, bytegleichen Teils der Datei, dessen Daten auch hier gelten (Räder, Polizei- und Taxi-Karosserie).
 */
interface Head { scale?: number; /** Weitere Modelle, deren Teile dazukommen: Name und Versatz in z (Lieferwagen-Varianten, Fahrerhaus der Lastwagen). */ use?: [string, number][]; door?: [number, number, number, number]; /** Hecktüren: halbe Breite, Unter- und Oberkante; Liegeplätze im Wagen. */ gate?: [number, number, number]; /** Gelenk der Türschalen am Rettungshubschrauber: halbe Breite, z. */ hinge?: [number, number]; racks?: [number, number, number][]; raeder?: CarGeometries['raeder']; blau?: CarGeometries['blau']; /** In Blender animierte Abläufe (`traffic/towModels.ts`), abgetastet mit `fps`. */ fps?: number; clips?: Clips; style: string; sign: boolean; plates: [number, number][]; seat: [number, number, number, number]; parts: [string, number, number, (0 | 1)?, string?, number?][] }
export type Clips = Record<string, { dur: number; loop?: 1; tracks: Record<string, number[]> }>;
type Model = CarGeometries & { fps?: number; clips?: Clips; /** Teile von Brems- und Blinklicht mit ihrer Kennung */ lamps: Map<string, Piece[]>; style: string; sign: boolean; /** Fahrertür: Scharnier z, Länge, Unter- und Oberkante (nur Nutzfahrzeuge). */ door?: { z: number; len: number; y0: number; y1: number }; gate?: { x: number; y0: number; y1: number }; hinge?: readonly [number, number]; racks?: readonly [number, number, number][] };
const cars = new Map<string, Model>();
/** Gelesene, aber noch nicht gebaute Modelle: `find` baut beim ersten Zugriff (Tests brauchen je Datei nur wenige), das Spiel gleich beim Laden (`buildAll`). */
const waiting = new Map<string, () => void>();
function find(name: string) { const make = waiting.get(name); if (make) { waiting.delete(name); make(); } return cars.get(name); }
const buildAll = () => { for (const name of [...waiting.keys()]) find(name); };

const SRGB = Float32Array.from({ length: 256 }, (_, i) => new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r);

export function setCarData(buf: ArrayBuffer) {
  const len = new DataView(buf).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Record<string, Head>;
  let at = 4 + len;
  const starts: number[] = []; // Beginn jedes Teils der Datei
  for (const [name, head] of Object.entries(list)) {
    const mine = head.parts.map(([, verts, indices, colored, , same]) => {
      const start = same === undefined ? at : starts[same];
      if (same === undefined) { at += verts * (colored ? 12 : 9); at += at % 2; at += indices * 2; }
      starts.push(start);
      return start;
    });
    cars.delete(name);
    waiting.set(name, () => build(buf, mine, name, head));
  }
}

function build(buf: ArrayBuffer, starts: number[], name: string, head: Head) {
  const parts: CarGeometries['parts'] = [], named = new Map<string, Piece[]>();
  for (const [i, [mat, verts, indices, colored, part]] of head.parts.entries()) {
    let at = starts[i];
    const position = new Int16Array(buf, at, verts * 3); at += verts * 6;
    const normal = new Int8Array(buf, at, verts * 3); at += verts * 3;
    const rgb = colored ? new Uint8Array(buf, at, verts * 3) : null; if (rgb) at += verts * 3;
    at += at % 2;
    const index = new Uint16Array(buf, at, indices), g = new THREE.BufferGeometry(); // ohne Index wie die erzeugten Karosserien, damit sie sich zusammenfassen lassen
    g.setAttribute('position', new THREE.BufferAttribute(scaled(position, head.scale ?? 5000, index), 3));
    const n = scaled(normal, 127, index); for (let k = 0; k < n.length; k += 3) if (!n[k] && !n[k + 1] && !n[k + 2]) n[k + 1] = 1; // ohne Normale rechnet die Grafikkarte NaN, das Leuchten macht daraus ein schwarzes Bild
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(indices * 2), 2)); // ohne Textur, aber `mergeGeometries` verlangt gleiche Attribute
    if (rgb) g.setAttribute('color', new THREE.BufferAttribute(looked(rgb, SRGB, index), 3));
    if (mat === 'brake' || mat === 'blinkL' || mat === 'blinkR') named.set(mat, [...named.get(mat) ?? [], { g, part }]);
    else parts.push({ g, mat: (/^\d+$/.test(mat) ? Number(mat) : mat) as PartMat, part });
  }
  const used = (head.use ?? []).map(([from, dz]) => ({ m: find(from)!, move: (g: THREE.BufferGeometry) => dz ? g.clone().translate(0, 0, dz) : g }));
  if (used.length && !head.plates.length) { cars.set(name, { ...used[0].m, style: head.style, parts: [...used[0].m.parts, ...parts] }); return; } // reine Variante: Sitz, Leuchten und Tür des Grundmodells
  for (const { m, move } of used) parts.unshift(...m.parts.map((p) => ({ g: move(p.g), mat: p.mat, part: p.part })));
  /** Leuchten des Modells und seiner Bausteine zusammen (Blinker vorn am Fahrerhaus, hinten am Rahmen). */
  const lamps = new Map<string, Piece[]>();
  const lamp = (own: string, of: (m: Model) => THREE.BufferGeometry | undefined) => {
    const list = [...named.get(own) ?? [], ...used.flatMap(({ m, move }) => (m.lamps.get(own) ?? []).map((p) => ({ g: move(p.g), part: p.part })))];
    if (list.length) lamps.set(own, list);
    if (list.some((p) => p.part)) return buildShell(list).near;
    const mine = named.get(own) && mergeGeometries(named.get(own)!.map((p) => p.g))!;
    const all = [mine, ...used.map(({ m, move }) => { const g = of(m); return g && move(g); })].filter((g) => !!g);
    return all.length > 1 ? mergeGeometries(all)! : all[0]!;
  };
  const [x, y, z, s] = head.seat, d = head.door;
  cars.set(name, {
    lamps, style: head.style, sign: head.sign, parts, brake: lamp('brake', (m) => m.brake), blink: [lamp('blinkL', (m) => m.blink[0]), lamp('blinkR', (m) => m.blink[1])],
    plates: head.plates.map(([py, pz], i) => ({ y: py, z: pz, rear: i === 1 })),
    seat: { x, y, z, s }, door: d && { z: d[0], len: d[1], y0: d[2], y1: d[3] }, gate: head.gate && { x: head.gate[0], y0: head.gate[1], y1: head.gate[2] }, hinge: head.hinge, racks: head.racks, raeder: head.raeder, blau: head.blau, fps: head.fps, clips: head.clips,
  });
}

export async function loadCars() {
  (await Promise.all([url, serviceUrl, militaryUrl, animalsUrl, natureUrl, streetUrl, parkUrl, restUrl, marketUrl, walkUrl, highwayUrl, beachUrl].map(fetchBin))).forEach(setCarData);
  buildAll();
}

/** Schienenfahrzeuge: erst mit ihrem Modul geladen (`trains/railModels.ts`). */
export const loadModels = async (file: string) => { setCarData(await fetchBin(file)); buildAll(); };

/** Fertiges Modell (geteilt, nie verändern) oder `undefined`, wenn es noch keines gibt. */
export const carModel = find;
