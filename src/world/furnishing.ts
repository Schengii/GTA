import * as THREE from 'three';
import { loadModels } from '../vehicles/carData';
import { modelKit } from './modelKit';
import url from './furnishing.bin?url';
import shopUrl from './shopfit.bin?url';

/** Einrichtung der Innenräume aus Blender (`scripts/blender/einrichtung.py`): Maße in Metern, Vorderseite +z, Fuß bei y = 0. */
export type Furnishing = 'Sofa' | 'Sessel' | 'Couchtisch' | 'Bett' | 'Nachttisch' | 'Esstisch' | 'Stuhl' | 'Schalenstuhl' | 'Buerostuhl' | 'Schreibtisch' | 'Schultisch' | 'Cafetisch'
  | 'Kaffeemaschine' | 'Buecherregal' | 'Buecherwand' | 'Fernseher' | 'Pflanze' | 'Kueche' | 'Stehlampe' | 'Kleiderschrank' | 'Tresor' | 'Waffenschrank' | 'Kirchenbank' | 'Altar'
  | 'Laufband' | 'Hantelbank' | 'Kurzhanteln' | 'Krankenbett' | 'Stockbett' | 'Spind' | 'Aktenschrank' | 'Wartebank' | 'Tresen' | 'Tresenkurz' | 'Kiste' | 'Werkbank' | 'Gepaeckwagen'
  | 'Konferenztisch' | 'Kindertisch' | 'Wasserspender' | 'Kuchenplatte';
/** Ladeneinrichtung (`scripts/blender/laden.py` → `shopfit.bin`), gleiche Regeln. */
export type ShopFitting = 'Warenregal' | 'Getraenkewand' | 'Tabakregal' | 'Kaffeestation' | 'Zeitungsstaender' | 'Sitzbank' | 'Dinertisch' | 'Barhocker' | 'Pendelleuchte' | 'Bestellterminal'
  | 'Musikbox' | 'Imbisskueche' | 'Broetchenregal' | 'Tablettstation' | 'Schmuckvitrine' | 'Schmucktheke' | 'Kronleuchter' | 'Tresortuer' | 'Banktresor' | 'Hebesaeule' | 'Reifenmontage' | 'Wuchtmaschine'
  | 'Kompressor' | 'Diagnosewagen' | 'Reifenregal' | 'Oelfass' | 'Werkstattwagen' | 'Werkzeugwand' | 'Teileregal' | 'Rolltor' | 'Geldautomat' | 'Absperrpfosten' | 'Kordel' | 'Waffentheke'
  | 'Westenpuppe' | 'Serverschrank' | 'Kartentisch';

let loading: Promise<void> | null = null;
/** Modelle laden, bevor der erste Innenraum gebaut wird (nach einem Fehler erneut). */
export const loadFurnishing = () => loading ??= Promise.all([loadModels(url), loadModels(shopUrl)]).then(() => {}).catch((e: unknown) => { loading = null; throw e; });

/** Oberkante des Bodens in den Innenräumen. */
const FLOOR = 0.1;
const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true }), glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });

/** Sammelt Möbel eines Raums und fasst sie zu höchstens zwei Meshes zusammen (matt und leuchtend). */
export function furnish() {
  const kit = modelKit();
  const api = {
    /** Stellt ein Möbel auf: Lage im Raum, Drehung, Farbe des Bezugs (`stoff`), Maßstab, Höhe über dem Boden. */
    put(model: Furnishing | ShopFitting, x: number, z: number, ry = 0, tint?: number, s?: number | [number, number, number], y = 0) { kit.put(model, x, FLOOR + y, z, ry, tint, s); return api; },
    /** Hängt die fertigen Meshes in die Gruppe. */
    into(group: THREE.Object3D) {
      for (const [g, mat] of [[kit.solid(), solidMat], [kit.glow(), glowMat]] as const) {
        if (!g) continue;
        const mesh = new THREE.Mesh(g, mat);
        mesh.name = 'einrichtung';
        group.add(mesh);
      }
    },
  };
  return api;
}
