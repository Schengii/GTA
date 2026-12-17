import * as THREE from 'three';
import { patchRailMaterial } from '../render/materials';
import { BLOCK, CELL } from './dims';
import { RAIL_I0, RAIL_I1, RAIL_Z } from './rail';
import { buildBlock, buildSleepers } from './railGeo';

/** Sichtweite der Blöcke, der einzeln gezeichneten Schwellen und der Schattenwürfe (m). */
export const RAIL_REACH = 560, SLEEPER_REACH = 105, RAIL_SHADOW = 95;
interface Block { i: number; x: number; mesh: THREE.Mesh | null; sleepers: THREE.Mesh | null }

let shared: THREE.MeshLambertMaterial | null = null;
/** Ein Material für die ganze Bahnanlage (auch die Ringbahn nutzt es). */
export const railMaterial = () => (shared ??= patchRailMaterial(new THREE.MeshLambertMaterial({ vertexColors: true })));

/** Sichtbare Bahnanlage (nachgeladen): je Block ein Netz, das beim Näherkommen gebaut wird (höchstens eins je Bild), dazu Schwellen in der Nähe. */
export class RailScene {
  readonly group = new THREE.Group();
  private blocks: Block[] = [];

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
