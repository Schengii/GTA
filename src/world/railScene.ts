import * as THREE from 'three';
import { patchRailMaterial } from '../render/materials';
import { BLOCK, CELL } from './dims';
import { HUB, RAIL_I0, RAIL_I1, RAIL_Z, STATIONS } from './rail';
import { buildBlock, buildSleepers } from './railGeo';
import { stationHouse } from './stationHouse';

/** Sichtweite der Blöcke, der einzeln gezeichneten Schwellen und der Schattenwürfe (m). */
export const RAIL_REACH = 560, SLEEPER_REACH = 105, RAIL_SHADOW = 95;
/** Empfangsgebäude sind aus der Luft weiter zu sehen als die Gleise. */
export const HOUSE_REACH = 1500;
interface Block { i: number; x: number; mesh: THREE.Mesh | null; sleepers: THREE.Mesh | null }

let shared: THREE.MeshLambertMaterial | null = null;
/** Ein Material für die ganze Bahnanlage (auch die Ringbahn nutzt es). */
export const railMaterial = () => (shared ??= patchRailMaterial(new THREE.MeshLambertMaterial({ vertexColors: true })));

/** Sichtbare Bahnanlage (nachgeladen): je Block ein Netz, das beim Näherkommen gebaut wird (höchstens eins je Bild), dazu Schwellen in der Nähe. */
export class RailScene {
  readonly group = new THREE.Group();
  private blocks: Block[] = [];
  private houses = STATIONS.filter((_, k) => k !== HUB).map((s) => ({ i: s.i, x: s.i * CELL + BLOCK / 2, mesh: null as THREE.Mesh | null }));

  constructor(scene: THREE.Scene) {
    this.group.name = 'railScene';
    for (let i = RAIL_I0; i <= RAIL_I1; i++) this.blocks.push({ i, x: i * CELL + BLOCK / 2, mesh: null, sleepers: null });
    scene.add(this.group);
  }

  private make(geo: THREE.BufferGeometry, name: string) {
    const m = new THREE.Mesh(geo, railMaterial());
    m.name = name; m.receiveShadow = true; m.matrixAutoUpdate = false;
    this.group.add(m);
    return m;
  }

  update(px: number, pz: number) {
    const dz = Math.abs(pz - RAIL_Z);
    let built = false;
    for (const h of this.houses) {
      const d = Math.hypot(h.x - px, dz), see = d < HOUSE_REACH;
      if (see && !h.mesh && !built) { h.mesh = this.make(stationHouse(h.i)!.build(), `bahnhof-${h.i}`); built = true; }
      if (h.mesh) { h.mesh.visible = see; h.mesh.castShadow = d < RAIL_SHADOW + 40; }
    }
    if (built) return; // höchstens ein Netz je Bild
    let next: Block | null = null, nextD = Infinity;
    for (const b of this.blocks) {
      const d = Math.hypot(Math.max(0, Math.abs(b.x - px) - CELL / 2), dz), see = d < RAIL_REACH, near = d < SLEEPER_REACH;
      if (((see && !b.mesh) || (near && !b.sleepers)) && d < nextD) { next = b; nextD = d; }
      if (b.mesh) { b.mesh.visible = see; b.mesh.castShadow = d < RAIL_SHADOW; }
      if (b.sleepers) b.sleepers.visible = near;
    }
    if (next && !next.mesh) next.mesh = this.make(buildBlock(next.i).build(), `bahn-${next.i}`);
    else if (next) next.sleepers = this.make(buildSleepers(next.i).build(), `schwellen-${next.i}`);
  }
}
