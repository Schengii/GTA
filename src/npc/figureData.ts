import * as THREE from 'three';
import url from './figures.bin?url';
import clothUrl from './cloth.webp?url';
import { clothRelief } from './humanBody';

/**
 * In Blender modellierte Körperteile (`scripts/blender/figuren.py`). Die Datei wird einmal beim Start geholt
 * (`loadFigures` in `main.ts`), erst danach lassen sich Figuren bauen.
 * Aufbau: Länge (u32), JSON [[Name, Punkte, Indizes]], je Teil int16 Lage (0,1 mm), int8 Normale, u16 Indizes.
 */
interface Part { position: Float32Array; normal: Float32Array; index: Uint16Array }
const parts = new Map<string, Part>();

export function setFigureData(buf: ArrayBuffer) {
  const len = new DataView(buf).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as [string, number, number][];
  let at = 4 + len;
  for (const [name, verts, indices] of list) {
    const position = Float32Array.from(new Int16Array(buf, at, verts * 3), (v) => v / 10000); at += verts * 6;
    const normal = Float32Array.from(new Int8Array(buf, at, verts * 3), (v) => v / 127); at += verts * 3;
    at += at % 2;
    const index = new Uint16Array(buf.slice(at, at + indices * 2)); at += indices * 2;
    parts.set(name, { position, normal, index });
  }
}

export async function loadFigures() {
  const [res, img] = await Promise.all([fetch(url), fetch(clothUrl)]);
  if (!res.ok || !img.ok) throw new Error(`Figurenmodelle fehlen (${res.status}, ${img.status})`);
  setFigureData(await res.arrayBuffer());
  clothRelief.image = await createImageBitmap(await img.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  clothRelief.needsUpdate = true;
}

/** Eigene Kopie eines Teils; `mirror` spiegelt an der Mittelebene (linke Seite). */
export function figurePart(name: string, mirror = false): THREE.BufferGeometry {
  const p = parts.get(name);
  if (!p) throw new Error(`Figurenteil ${name} nicht geladen`);
  const position = p.position.slice(), normal = p.normal.slice(), index = p.index.slice();
  if (mirror) {
    for (let i = 0; i < position.length; i += 3) { position[i] *= -1; normal[i] *= -1; }
    for (let i = 0; i < index.length; i += 3) { const t = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = t; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
