import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carModel, loadModels } from '../vehicles/carData';
import url from './furnishing.bin?url';

/** Einrichtung der Innenräume aus Blender (`scripts/blender/einrichtung.py`): Maße in Metern, Vorderseite +z, Fuß bei y = 0. */
export type Furnishing = 'Sofa' | 'Sessel' | 'Couchtisch' | 'Bett' | 'Nachttisch' | 'Esstisch' | 'Stuhl' | 'Schalenstuhl' | 'Buerostuhl' | 'Schreibtisch' | 'Schultisch' | 'Cafetisch'
  | 'Kaffeemaschine' | 'Buecherregal' | 'Buecherwand' | 'Fernseher' | 'Pflanze' | 'Kueche' | 'Stehlampe' | 'Kleiderschrank' | 'Tresor' | 'Waffenschrank' | 'Kirchenbank' | 'Altar'
  | 'Laufband' | 'Hantelbank' | 'Kurzhanteln' | 'Krankenbett' | 'Stockbett' | 'Spind' | 'Aktenschrank' | 'Wartebank' | 'Tresen' | 'Tresenkurz' | 'Kiste' | 'Werkbank' | 'Gepaeckwagen'
  | 'Konferenztisch' | 'Kindertisch' | 'Wasserspender' | 'Kuchenplatte';

let loading: Promise<void> | null = null;
/** Modelle laden, bevor der erste Innenraum gebaut wird (nach einem Fehler erneut). */
export const loadFurnishing = () => loading ??= loadModels(url).catch((e: unknown) => { loading = null; throw e; });

/** Oberkante des Bodens in den Innenräumen. */
const FLOOR = 0.1;
const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true }), glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
/** Selbstleuchtende Teile: Bildschirme und Lampen. */
const GLOW: Record<string, number> = { schirm: 0x3f78ac, licht: 0xffe6b4 };

/** Sammelt Möbel eines Raums und fasst sie zu höchstens zwei Meshes zusammen (matt und leuchtend). */
export function furnish() {
  const solid: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const api = {
    /** Stellt ein Möbel auf: Lage im Raum, Drehung, Farbe des Bezugs (`stoff`), Maßstab, Höhe über dem Boden. */
    put(model: Furnishing, x: number, z: number, ry = 0, tint = 0x808890, s: number | [number, number, number] = 1, y = 0) {
      const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
      m.compose(new THREE.Vector3(x, FLOOR + y, z), q.setFromAxisAngle(up, ry), new THREE.Vector3(sx, sy, sz));
      for (const p of carModel(model)!.parts) {
        const mat = p.mat as string | number, g = p.g.clone().applyMatrix4(m), n = g.attributes.position.count;
        const rgb = new THREE.Color(typeof mat === 'number' ? mat : GLOW[mat] ?? tint).multiplyScalar(mat === 'stoff2' ? 0.55 : 1).toArray();
        g.deleteAttribute('uv');
        g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => rgb[i % 3]), 3));
        (typeof mat === 'string' && mat in GLOW ? glow : solid).push(g);
      }
      return api;
    },
    /** Hängt die fertigen Meshes in die Gruppe. */
    into(group: THREE.Object3D) {
      for (const [parts, mat] of [[solid, solidMat], [glow, glowMat]] as const) {
        if (!parts.length) continue;
        const mesh = new THREE.Mesh(mergeGeometries(parts)!, mat);
        mesh.name = 'einrichtung';
        for (const g of parts) g.dispose();
        group.add(mesh);
      }
    },
  };
  return api;
}
