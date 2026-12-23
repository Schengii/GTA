import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { AIM_POSES, heldModel, weaponGeometry, weaponMesh, type HeldId } from './models';

const IDS: HeldId[] = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'sniper', 'grenade', 'bat', 'autoshot', 'dmr', 'lmg', 'rpg'];
/** Länge entlang der Laufachse (-y in Hand-Lage), grob wie die echten Waffen. */
const LENGTH: Record<HeldId, [number, number]> = { pistol: [0.18, 0.3], revolver: [0.22, 0.36], sniper: [1.15, 1.45], smg: [0.45, 0.7], shotgun: [0.9, 1.15], rifle: [0.95, 1.2], grenade: [0.06, 0.12], bat: [0.85, 1.0], autoshot: [0.95, 1.25], dmr: [1.1, 1.45], lmg: [1.1, 1.45], rpg: [1.1, 1.45] };

describe('Waffenmodelle', () => {
  it('jede Waffe ist ein Mesh mit Vertexfarben, Lauf zeigt nach -y, Länge plausibel', () => {
    for (const id of IDS) {
      const g = weaponGeometry(id);
      expect(g.getAttribute('color'), id).toBeTruthy();
      expect(g.getAttribute('normal'), id).toBeTruthy();
      g.computeBoundingBox();
      const b = g.boundingBox!, len = b.max.y - b.min.y;
      expect(len, id).toBeGreaterThan(LENGTH[id][0]);
      expect(len, id).toBeLessThan(LENGTH[id][1]);
      expect(-b.min.y, `${id}: Mündung vorn (−y) weiter weg als das Heck`).toBeGreaterThan(b.max.y);
      expect(b.max.x - b.min.x, `${id}: schmal`).toBeLessThan(0.12);
      expect(g.index!.count / 3, `${id}: Dreiecke`).toBeLessThan(6000);
      expect(Math.max(...(g.index!.array as Uint16Array)), id).toBeLessThan(g.getAttribute('position').count);
    }
  });
  it('Meshes teilen sich die Geometrie, die Spielfigur bekommt je Waffe ein festes Objekt', () => {
    expect(weaponMesh('pistol').geometry).toBe(weaponMesh('pistol').geometry);
    expect(heldModel('rifle')).toBe(heldModel('rifle'));
    expect((heldModel('rifle').children[0] as THREE.Mesh).geometry).toBe(weaponGeometry('rifle'));
  });
  it('beidhändiger Anschlag nur für Langwaffen', () => {
    expect(Object.keys(AIM_POSES).sort()).toEqual(['autoshot', 'dmr', 'lmg', 'rifle', 'rpg', 'shotgun', 'smg', 'sniper']);
  });
});
