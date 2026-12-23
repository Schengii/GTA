import * as THREE from 'three';
import url from './weapons.bin?url';

/**
 * In Blender modellierte Waffen (`scripts/blender/waffen.py`), einmal beim Start geholt (`weaponsLoad.ts`).
 * Aufbau: Länge (u32), JSON {Waffe: [Punkte, Indizes]}, je Waffe int16 Lage (0,05 mm), int8 Normale, u8 Farbe (sRGB), u16 Indizes.
 */
const shapes = new Map<string, THREE.BufferGeometry>();

export function setWeaponData(buf: ArrayBuffer) {
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Record<string, [number, number]>;
  let at = 4 + len;
  for (const [id, [verts, indices]] of Object.entries(head)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(buf, at, verts * 3), (v) => v / 20000), 3)); at += verts * 6;
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf.slice(at, at + verts * 3)), 3, true)); at += verts * 3;
    g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(new Uint8Array(buf, at, verts * 3), (v) => (v / 255) ** 2.2), 3)); at += verts * 3;
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(at, at + indices * 2)), 1)); at += indices * 2;
    shapes.set(id, g);
  }
}

export async function loadWeapons() {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Waffenmodelle fehlen (${res.status})`);
  setWeaponData(await res.arrayBuffer());
}

/** Geteilte Geometrie einer Waffe (nie verändern oder freigeben). */
export const weaponShape = (id: string): THREE.BufferGeometry => shapes.get(id)!;
