import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import url from './cars.bin?url';
import serviceUrl from './service.bin?url';
import militaryUrl from './military.bin?url';
import animalsUrl from '../world/animals.bin?url';
import natureUrl from '../world/nature.bin?url';
import streetUrl from '../world/street.bin?url';
import parkUrl from '../world/park.bin?url';
import type { CarGeometries, PartMat } from './carBody';

/**
 * In Blender modellierte Karosserien (`scripts/blender/autos.py`, Nutzfahrzeuge `nutzfahrzeuge.py`, Militär `militaer.py`, Tiere `tiere.py`, Natur `natur.py`, Straßenmöbel `moebel.py`, Parks `park.py`, Bahnen `strassenbahn.py`, `zug.py`). Die Dateien werden einmal beim Start geholt
 * (`carsLoad.ts`), erst danach lassen sich diese Modelle bauen; alle anderen kommen aus `carBody.ts`.
 * Aufbau: Länge (u32), JSON {Modell: {plates, seat, parts: [[Material, Punkte, Indizes]]}}, je Teil int16 Lage
 * (1/`scale` m, sonst 0,2 mm; Flugzeuge gröber, weil ihre Flügel weiter reichen), int8 Normale, u16 Indizes.
 * Steht hinter den Indizes eine 1, folgen auf die Normalen RGB-Bytes (sRGB) je Punkt: weiche Vertexfarben (Fell).
 */
interface Head { scale?: number; /** Weitere Modelle, deren Teile dazukommen: Name und Versatz in z (Lieferwagen-Varianten, Fahrerhaus der Lastwagen). */ use?: [string, number][]; door?: [number, number, number, number]; style: string; sign: boolean; plates: [number, number][]; seat: [number, number, number, number]; parts: [string, number, number, 1?][] }
type Model = CarGeometries & { style: string; sign: boolean; /** Fahrertür: Scharnier z, Länge, Unter- und Oberkante (nur Nutzfahrzeuge). */ door?: { z: number; len: number; y0: number; y1: number } };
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
  for (const [name, head] of Object.entries(list)) {
    const start = at;
    for (const [, verts, indices, colored] of head.parts) { at += verts * (colored ? 12 : 9); at += at % 2; at += indices * 2; }
    cars.delete(name);
    waiting.set(name, () => build(buf, start, name, head));
  }
}

function build(buf: ArrayBuffer, at: number, name: string, head: Head) {
  const parts: CarGeometries['parts'] = [], named = new Map<string, THREE.BufferGeometry>();
  for (const [mat, verts, indices, colored] of head.parts) {
    const position = Float32Array.from(new Int16Array(buf, at, verts * 3), (v) => v / (head.scale ?? 5000)); at += verts * 6;
    const normal = Float32Array.from(new Int8Array(buf, at, verts * 3), (v) => v / 127); at += verts * 3;
    const rgb = colored ? Float32Array.from(new Uint8Array(buf, at, verts * 3), (v) => SRGB[v]) : null; if (rgb) at += verts * 3;
    at += at % 2;
    const index = new Uint16Array(buf.slice(at, at + indices * 2)); at += indices * 2;
    const indexed = new THREE.BufferGeometry();
    indexed.setAttribute('position', new THREE.BufferAttribute(position, 3));
    indexed.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    indexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(verts * 2), 2)); // ohne Textur, aber `mergeGeometries` verlangt gleiche Attribute
    if (rgb) indexed.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    indexed.setIndex(new THREE.BufferAttribute(index, 1));
    const g = indexed.toNonIndexed(); // wie die erzeugten Karosserien, damit sie sich zusammenfassen lassen
    indexed.dispose();
    if (mat === 'brake' || mat === 'blinkL' || mat === 'blinkR') named.set(mat, g);
    else parts.push({ g, mat: (/^\d+$/.test(mat) ? Number(mat) : mat) as PartMat });
  }
  const used = (head.use ?? []).map(([from, dz]) => ({ m: find(from)!, move: (g: THREE.BufferGeometry) => dz ? g.clone().translate(0, 0, dz) : g }));
  if (used.length && !head.plates.length) { cars.set(name, { ...used[0].m, style: head.style, parts: [...used[0].m.parts, ...parts] }); return; } // reine Variante: Sitz, Leuchten und Tür des Grundmodells
  for (const { m, move } of used) parts.unshift(...m.parts.map((p) => ({ g: move(p.g), mat: p.mat })));
  /** Leuchten des Modells und seiner Bausteine zusammen (Blinker vorn am Fahrerhaus, hinten am Rahmen). */
  const lamp = (own: string, of: (m: Model) => THREE.BufferGeometry | undefined) => {
    const all = [named.get(own), ...used.map(({ m, move }) => { const g = of(m); return g && move(g); })].filter((g) => !!g);
    return all.length > 1 ? mergeGeometries(all)! : all[0]!;
  };
  const [x, y, z, s] = head.seat, d = head.door;
  cars.set(name, {
    style: head.style, sign: head.sign, parts, brake: lamp('brake', (m) => m.brake), blink: [lamp('blinkL', (m) => m.blink[0]), lamp('blinkR', (m) => m.blink[1])],
    plates: head.plates.map(([py, pz], i) => ({ y: py, z: pz, rear: i === 1 })),
    seat: { x, y, z, s }, door: d && { z: d[0], len: d[1], y0: d[2], y1: d[3] },
  });
}

async function fetchModels(u: string) {
  const res = await fetch(u);
  if (!res.ok) throw new Error(`Fahrzeugmodelle fehlen (${res.status})`);
  return res.arrayBuffer();
}

export async function loadCars() {
  (await Promise.all([url, serviceUrl, militaryUrl, animalsUrl, natureUrl, streetUrl, parkUrl].map(fetchModels))).forEach(setCarData);
  buildAll();
}

/** Schienenfahrzeuge: erst mit ihrem Modul geladen (`trains/railModels.ts`). */
export const loadModels = async (file: string) => { setCarData(await fetchModels(file)); buildAll(); };

/** Fertiges Modell (geteilt, nie verändern) oder `undefined`, wenn es noch keines gibt. */
export const carModel = find;
