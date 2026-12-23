import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import url from './cars.bin?url';
import serviceUrl from './service.bin?url';
import type { CarGeometries, PartMat } from './carBody';

/**
 * In Blender modellierte Karosserien (`scripts/blender/autos.py`, Nutzfahrzeuge `nutzfahrzeuge.py`). Die Dateien werden einmal beim Start geholt
 * (`carsLoad.ts`), erst danach lassen sich diese Modelle bauen; alle anderen kommen aus `carBody.ts`.
 * Aufbau: Länge (u32), JSON {Modell: {plates, seat, parts: [[Material, Punkte, Indizes]]}}, je Teil int16 Lage
 * (1/`scale` m, sonst 0,2 mm; Flugzeuge gröber, weil ihre Flügel weiter reichen), int8 Normale, u16 Indizes.
 */
interface Head { scale?: number; /** Weitere Modelle, deren Teile dazukommen: Name und Versatz in z (Lieferwagen-Varianten, Fahrerhaus der Lastwagen). */ use?: [string, number][]; door?: [number, number, number, number]; style: string; sign: boolean; plates: [number, number][]; seat: [number, number, number, number]; parts: [string, number, number][] }
type Model = CarGeometries & { style: string; sign: boolean; /** Fahrertür: Scharnier z, Länge, Unter- und Oberkante (nur Nutzfahrzeuge). */ door?: { z: number; len: number; y0: number; y1: number } };
const cars = new Map<string, Model>();

export function setCarData(buf: ArrayBuffer) {
  const len = new DataView(buf).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Record<string, Head>;
  let at = 4 + len;
  for (const [name, head] of Object.entries(list)) {
    const parts: CarGeometries['parts'] = [], named = new Map<string, THREE.BufferGeometry>();
    for (const [mat, verts, indices] of head.parts) {
      const position = Float32Array.from(new Int16Array(buf, at, verts * 3), (v) => v / (head.scale ?? 5000)); at += verts * 6;
      const normal = Float32Array.from(new Int8Array(buf, at, verts * 3), (v) => v / 127); at += verts * 3;
      at += at % 2;
      const index = new Uint16Array(buf.slice(at, at + indices * 2)); at += indices * 2;
      const indexed = new THREE.BufferGeometry();
      indexed.setAttribute('position', new THREE.BufferAttribute(position, 3));
      indexed.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      indexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(verts * 2), 2)); // ohne Textur, aber `mergeGeometries` verlangt gleiche Attribute
      indexed.setIndex(new THREE.BufferAttribute(index, 1));
      const g = indexed.toNonIndexed(); // wie die erzeugten Karosserien, damit sie sich zusammenfassen lassen
      indexed.dispose();
      if (mat === 'brake' || mat === 'blinkL' || mat === 'blinkR') named.set(mat, g);
      else parts.push({ g, mat: (/^\d+$/.test(mat) ? Number(mat) : mat) as PartMat });
    }
    const used = (head.use ?? []).map(([from, dz]) => ({ m: cars.get(from)!, move: (g: THREE.BufferGeometry) => dz ? g.clone().translate(0, 0, dz) : g }));
    if (used.length && !head.plates.length) { cars.set(name, { ...used[0].m, style: head.style, parts: [...used[0].m.parts, ...parts] }); continue; } // reine Variante: Sitz, Leuchten und Tür des Grundmodells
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
}

export async function loadCars() {
  const files = await Promise.all([url, serviceUrl].map(async (u) => {
    const res = await fetch(u);
    if (!res.ok) throw new Error(`Fahrzeugmodelle fehlen (${res.status})`);
    return res.arrayBuffer();
  }));
  files.forEach(setCarData);
}

/** Fertiges Modell (geteilt, nie verändern) oder `undefined`, wenn es noch keines gibt. */
export const carModel = (name: string) => cars.get(name);
