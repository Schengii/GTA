import * as THREE from 'three';
import { fetchBin, scaled } from '../binFile';
import url from './trees.bin?url';
import atlasUrl from './trees.webp?url';
import winterUrl from './trees-winter.webp?url';
import type { TreeForm } from './treeLook';

/**
 * In Blender modellierte Bäume (`scripts/blender/baeume.py`), einmal beim Start geholt (`modelsLoad.ts`).
 * Aufbau: Länge (u32), JSON {Form: [[Punkte, Indizes] nah, fern]}, je Stufe int16 Lage (0,25 mm), int8 Normale,
 * u16 Atlaslage, u8 Kennung (Schattierung, Laub ja/nein), u16 Indizes.
 */
const forms = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>();

/** Zweige, Rinde und Fernbilder; Farbwerte mit dem Alphawert vorverrechnet, sonst bekämen die Blätter dunkle Ränder. */
export const treeAtlas = new THREE.Texture();
treeAtlas.generateMipmaps = true;
treeAtlas.minFilter = THREE.LinearMipmapLinearFilter;
treeAtlas.anisotropy = 4;
treeAtlas.flipY = false; // ImageBitmap: schon beim Einlesen gedreht

export function setTreeData(buf: ArrayBuffer) {
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Record<string, [number, number][]>;
  let at = 4 + len;
  for (const [form, lods] of Object.entries(head)) {
    forms.set(form, lods.map(([verts, indices]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(scaled(new Int16Array(buf, at, verts * 3), 4000), 3)); at += verts * 6;
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf.slice(at, at + verts * 3)), 3, true)); at += verts * 3;
      at += at % 2;
      g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf.slice(at, at + verts * 4)), 2, true)); at += verts * 4;
      g.setAttribute('aLeaf', new THREE.BufferAttribute(new Uint8Array(buf.slice(at, at + verts * 2)), 2, true)); at += verts * 2;
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(at, at + indices * 2)), 1)); at += indices * 2;
      return g;
    }) as [THREE.BufferGeometry, THREE.BufferGeometry]);
  }
}

async function bild(von: string) { const r = await fetch(von); if (!r.ok) throw new Error(`Baumbilder fehlen (${r.status})`); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }); }
const zeige = (b: ImageBitmap) => { treeAtlas.image = b; treeAtlas.needsUpdate = true; };
let sommer: ImageBitmap | null = null, winter: Promise<ImageBitmap> | null = null, kahl = false;
export async function loadTrees() {
  const [geo, img] = await Promise.all([fetchBin(url), bild(atlasUrl)]); setTreeData(geo); sommer = img; if (!kahl) zeige(img);
}
/** Kahle Bäume im Winter: anderes Bild der Zweige, erst beim ersten Mal geholt. */
export function setKahl(an: boolean) {
  if (an === kahl) return; kahl = an; if (!an) { if (sommer) zeige(sommer); return; }
  (winter ??= bild(winterUrl)).then((b) => { if (kahl) zeige(b); }).catch(() => { winter = null; kahl = false; });
}

/** Geteilte Geometrie einer Baumform (nie verändern oder freigeben); `far`: Stamm und drei gekreuzte Bilder der Krone. */
export const treeGeometry = (form: TreeForm, far = false) => forms.get(form)![far ? 1 : 0];
