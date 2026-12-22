import * as THREE from 'three';
import url from './cars.bin?url';
import type { CarGeometries, PartMat } from './carBody';

/**
 * In Blender modellierte Karosserien (`scripts/blender/autos.py`). Die Datei wird einmal beim Start geholt
 * (`carsLoad.ts`), erst danach lassen sich diese Modelle bauen; alle anderen kommen aus `carBody.ts`.
 * Aufbau: Länge (u32), JSON {Modell: {plates, seat, parts: [[Material, Punkte, Indizes]]}}, je Teil int16 Lage
 * (1/`scale` m, sonst 0,2 mm; Flugzeuge gröber, weil ihre Flügel weiter reichen), int8 Normale, u16 Indizes.
 */
interface Head { scale?: number; style: string; sign: boolean; plates: [number, number][]; seat: [number, number, number, number]; parts: [string, number, number][] }
const cars = new Map<string, CarGeometries & { style: string; sign: boolean }>();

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
    const [x, y, z, s] = head.seat;
    cars.set(name, {
      style: head.style, sign: head.sign, parts, brake: named.get('brake')!, blink: [named.get('blinkL')!, named.get('blinkR')!],
      plates: head.plates.map(([py, pz], i) => ({ y: py, z: pz, rear: i === 1 })),
      seat: { x, y, z, s },
    });
  }
}

export async function loadCars() {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Fahrzeugmodelle fehlen (${res.status})`);
  setCarData(await res.arrayBuffer());
}

/** Fertiges Modell (geteilt, nie verändern) oder `undefined`, wenn es noch keines gibt. */
export const carModel = (name: string) => cars.get(name);
