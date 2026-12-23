import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carModel } from '../vehicles/carData';

/** Selbstleuchtende Teile: Bildschirme und Lampen. */
const GLOW: Record<string, number> = { schirm: 0x3f78ac, licht: 0xffe6b4 };

/**
 * Sammelt Modelle aus Blender an festen Plätzen und fasst sie zu Geometrien mit Vertexfarben zusammen. `stoff` nimmt die Farbe
 * der Aufstellung an, `stoff2` dieselbe dunkler; Leuchtendes landet getrennt.
 */
export function modelKit() {
  const solid: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const merged = (parts: THREE.BufferGeometry[]) => {
    if (!parts.length) return null;
    const g = mergeGeometries(parts)!;
    for (const p of parts) p.dispose();
    return g;
  };
  const kit = {
    /** Fertiges Teil in Weltlage dazulegen (nur Lage und Normale; die Farbe kommt hier dazu). */
    add(g: THREE.BufferGeometry, color: number, k = 1, shining = false) {
      const n = g.attributes.position.count, rgb = new THREE.Color(color).multiplyScalar(k).toArray();
      g.deleteAttribute('uv');
      g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => rgb[i % 3]), 3));
      (shining ? glow : solid).push(g);
    },
    put(model: string, x: number, y: number, z: number, ry = 0, tint = 0x808890, s: number | [number, number, number] = 1) {
      const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
      m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, ry), new THREE.Vector3(sx, sy, sz));
      for (const p of carModel(model)!.parts) {
        const mat = p.mat as string | number, shining = typeof mat === 'string' && mat in GLOW;
        kit.add(p.g.clone().applyMatrix4(m), typeof mat === 'number' ? mat : GLOW[mat] ?? tint, mat === 'stoff2' ? 0.55 : 1, shining);
      }
      return kit;
    },
    solid: () => merged(solid),
    glow: () => merged(glow),
    /** Alles in einem, auch das Leuchtende (draußen genügt die helle Farbe). */
    all: () => merged([...solid, ...glow]),
  };
  return kit;
}
export type ModelKit = ReturnType<typeof modelKit>;
