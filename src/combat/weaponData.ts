import * as THREE from 'three';
import { fetchBin, looked, scaled } from '../binFile';
import url from './weapons.bin?url';

/**
 * In Blender modellierte Waffen (`scripts/blender/waffen.py`), einmal beim Start geholt (`modelsLoad.ts`).
 * Aufbau: Länge (u32), JSON {Waffe: [Punkte, Indizes]}, je Waffe int16 Lage (0,05 mm), int8 Normale, u8 Farbe (sRGB), u16 Indizes.
 */
const shapes = new Map<string, THREE.BufferGeometry>();

const GAMMA = Array.from({ length: 256 }, (_, v) => (v / 255) ** 2.2);
export function setWeaponData(buf: ArrayBuffer) {
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Record<string, [number, number]>;
  let at = 4 + len;
  for (const [id, [verts, indices]] of Object.entries(head)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(scaled(new Int16Array(buf, at, verts * 3), 20000), 3)); at += verts * 6;
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf.slice(at, at + verts * 3)), 3, true)); at += verts * 3;
    g.setAttribute('color', new THREE.BufferAttribute(looked(new Uint8Array(buf, at, verts * 3), GAMMA), 3)); at += verts * 3;
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(at, at + indices * 2)), 1)); at += indices * 2;
    shapes.set(id, g);
  }
}

export async function loadWeapons() {
  setWeaponData(await fetchBin(url));
}

/** Geteilte Geometrie einer Waffe (nie verändern oder freigeben). */
export const weaponShape = (id: string): THREE.BufferGeometry => shapes.get(id)!;
