import * as THREE from 'three';
import { fetchBin, scaled } from '../binFile';
import url from './figures.bin?url';
import clothUrl from './cloth.webp?url';
import { clothRelief } from './humanBody';

/**
 * In Blender modellierte Körperteile (`scripts/blender/figuren.py`). Die Datei wird einmal beim Start geholt
 * (`loadFigures` in `main.ts`), erst danach lassen sich Figuren bauen.
 * Aufbau: Länge (u32), JSON [[Name, Punkte, Indizes, 1 = mit Haardaten]], je Teil int16 Lage (0,1 mm), int8 Normale,
 * bei Haar int16 Strähne quer, Länge, Helligkeit (1/1000), u16 Indizes.
 */
interface Part { position: Float32Array; normal: Float32Array; strand: Float32Array | null; index: Uint16Array }
const parts = new Map<string, Part>();

export function setFigureData(buf: ArrayBuffer) {
  const len = new DataView(buf).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as [string, number, number, 1?][];
  let at = 4 + len;
  for (const [name, verts, indices, hair] of list) {
    const position = scaled(new Int16Array(buf, at, verts * 3), 10000); at += verts * 6;
    const normal = scaled(new Int8Array(buf, at, verts * 3), 127); at += verts * 3;
    at += at % 2;
    const strand = hair ? scaled(new Int16Array(buf, at, verts * 3), 1000) : null; if (hair) at += verts * 6;
    const index = new Uint16Array(buf.slice(at, at + indices * 2)); at += indices * 2;
    parts.set(name, { position, normal, strand, index });
  }
}

export async function loadFigures() {
  const [figures, img] = await Promise.all([fetchBin(url), fetch(clothUrl)]);
  if (!img.ok) throw new Error(`Stoffbild fehlt (${img.status})`);
  setFigureData(figures);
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
  if (p.strand) g.setAttribute('strand', new THREE.BufferAttribute(p.strand, 3)); // nimmt `finish` in aHead auf
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
