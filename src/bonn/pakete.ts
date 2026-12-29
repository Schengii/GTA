/** Versteckte Päckchen in Bonn (nachgeladen mit der Stadt): 25 Stellen an bekannten Orten, immer auf einem Weg. Gefundene stehen als Bitmaske in `ProgressData.pkgC` und zählen getrennt von den 50 der Spielwelt. */
import type * as THREE from 'three';
import { type Collectible, isFound, PICK_HEIGHT, PICK_RADIUS } from '../world/collectibles';
import { buildPackageMesh, updatePackageMesh } from '../world/collectibleMesh';

export const BONN_PAKETE: readonly (readonly [name: string, x: number, z: number])[] = [
  ['Beethoven-Haus', -9999.2, -654.9], ['Hofgarten', -9816.6, -75.1], ['Alter Zoll', -9502.8, -314.5], ['Poppelsdorfer Schloss', -10728.1, 725.7], ['Botanischer Garten', -10728.2, 836.8],
  ['Haus der Geschichte', -8858.3, 1618.6], ['Post Tower', -7965.5, 1822.6], ['Rheinaue', -7269.7, 2418.4], ['Beethovenhalle', -9655.2, -1018.4], ['Beueler Rheinufer', -9135.6, -666.6],
  ['Godesburg', -6675.2, 5262.1], ['Klufterplatz', -8312.9, 3785.5], ['Haus Annaberg', -9214.2, 4568.5], ['Bismarckturm', -6606.8, 6381.7], ['Muffendorf', -5927.4, 6878.9],
  ['Mehlemer Rheinufer', -4011.9, 6962.1], ['Doppelkirche Schwarzrheindorf', -8977.7, -2057.8], ['Wasserburg Lede', -7964.3, -2446.6], ['Siegfähre', -9420.3, -3747.9], ['Dornheckensee', -5260.5, 809.6],
  ['Kreuzbergkirche', -11478.3, 1862.6], ['Burg Endenich', -12031.3, 708.9], ['Waldau', -10540.1, 4568.1], ['Rathaus Duisdorf', -13529.3, 1610.3], ['Dransdorfer Burg', -13672.1, -594.6],
];

export class BonnPakete {
  readonly liste: Collectible[] = BONN_PAKETE.map(([, x, z], id) => ({ id, x, z, y: -1e3 }));
  private mesh: THREE.InstancedMesh; private t = 0; private messen = 0;
  /** `boden`: Höhe des Wegs, stimmt erst, wenn die Kachel steht; deshalb misst `update` in der Nähe immer wieder nach. */
  constructor(scene: THREE.Object3D, private boden: (x: number, z: number) => number) { this.mesh = buildPackageMesh(this.liste); this.mesh.name = 'bonn-pakete'; scene.add(this.mesh); }
  /** Zeichnet die offenen Päckchen ringsum; liefert das, das der Spieler gerade erreicht. */
  update(dt: number, x: number, y: number, z: number, maske: number): { id: number; name: string } | null {
    this.t += dt; if ((this.messen -= dt) <= 0) { this.messen = 1; for (const c of this.liste) if (Math.hypot(c.x - x, c.z - z) < 260) c.y = this.boden(c.x, c.z); }
    updatePackageMesh(this.mesh, this.liste, maske, 0, this.t, x, z);
    const c = this.liste.find((q) => Math.hypot(q.x - x, q.z - z) <= PICK_RADIUS && Math.abs(q.y - y) <= PICK_HEIGHT && !isFound(maske, 0, q.id)); return c ? { id: c.id, name: BONN_PAKETE[c.id][0] } : null;
  }
}
