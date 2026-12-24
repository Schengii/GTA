import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createHuman } from '../npc/human';
import { gearGeometry } from '../traffic/gearModels';
import { groundHeight } from '../world/city';
import { PIER_LEN, PIER_X, PIER_Z, SEA_LEVEL } from '../world/terrain';
import { FishingGear, castSpot } from './fishingGear';

const top = (x: number, z: number) => groundHeight(x, z);

describe('Angelzeug', () => {
  it('wirft auf freies Wasser, nicht auf den Steg; ohne Wasser gibt es keine Stelle', () => {
    for (const z of [PIER_Z + PIER_LEN - 3, PIER_Z + PIER_LEN + 4, PIER_Z + PIER_LEN - 20]) for (const h of [0, 1.5, 3, -2]) {
      const s = castSpot(PIER_X, z, h, top)!;
      expect(s, `${z} ${h}`).toBeTruthy(); expect(top(s.x, s.z)).toBeLessThan(SEA_LEVEL);
    }
    expect(castSpot(0, 0, 0, top)).toBeNull();
  });

  it('Rute, Schnur und Fang erscheinen und verschwinden wieder', () => {
    const scene = new THREE.Scene(), human = createHuman({ shirt: 1, pants: 2, skin: 3 }), gear = new FishingGear(scene), z = PIER_Z + PIER_LEN - 3;
    human.group.position.set(PIER_X, 1, z); scene.add(human.group);
    const run = (state: 'idle' | 'wait' | 'bite', n: number) => { for (let i = 0; i < n; i++) { gear.update(0.05, state, human, true); human.animate(0, 0.05); } };
    gear.cast(PIER_X, z, 0, top); run('wait', 40);
    expect(gear.active).toBe(true); expect(scene.children.length).toBe(4);
    const float = scene.children.find((o) => (o as THREE.Mesh).geometry === gearGeometry('Schwimmer'))!, still = float.position.y;
    expect(Math.abs(still - SEA_LEVEL)).toBeLessThan(0.05);
    run('bite', 4); expect(float.position.y).toBeLessThan(still - 0.03);
    gear.land(7); run('idle', 5);
    expect(gear.active).toBe(true); expect(float.visible).toBe(false); expect(scene.children.length).toBe(5);
    run('idle', 60);
    expect(gear.active).toBe(false); expect(scene.children).toEqual([human.group]);
  });

  it('alle Gegenstände sind geladen und klein genug', () => {
    for (const m of ['Paeckchen', 'Handgranate', 'Luftrakete', 'Geldsack', 'Schmuckkoffer', 'Handtasche', 'Angelrute', 'Schwimmer', 'Fisch', 'Zielscheibe', 'Kopfgeldbuero', 'Tuerblatt', 'Fahrerarm']) {
      const g = gearGeometry(m); expect(g, m).toBeTruthy(); expect(g!.attributes.position.count / 3, m).toBeLessThan(4000);
    }
  });
});
