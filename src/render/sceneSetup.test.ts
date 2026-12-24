import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createSceneBasics } from './sceneSetup';

const lightsOf = (o: THREE.Object3D) => { const out: THREE.Light[] = []; o.traverseVisible((l) => { if (l instanceof THREE.Light) out.push(l); }); return out; };

describe('Lichter der Szene', () => {
  it('Raumlicht: die Scheinwerferlichter übernehmen Lage und Stärke, die Zahl der Lichter bleibt gleich', () => {
    const scene = new THREE.Scene(), { aimHeadlight } = createSceneBasics(scene), before = lightsOf(scene).map((l) => l.type);
    const spots = lightsOf(scene).filter((l): l is THREE.SpotLight => l instanceof THREE.SpotLight);
    expect(spots).toHaveLength(2);
    const room = new THREE.Group(); room.position.set(100, -300, 50);
    const lamps = [new THREE.PointLight(0xff8040, 14, 18, 1.1), new THREE.PointLight(0x4080ff, 5, 9, 2)];
    lamps.forEach((l, i) => { l.visible = false; l.position.set(i, 4, -i); room.add(l); });
    scene.add(room);
    aimHeadlight(null, 0, 0, lamps);
    expect(lightsOf(scene).map((l) => l.type)).toEqual(before);
    spots.forEach((s, i) => {
      expect(s.position.toArray()).toEqual([100 + i, -296, 50 - i]);
      expect([s.intensity, s.distance, s.decay, s.color.getHex()]).toEqual([lamps[i].intensity, lamps[i].distance, lamps[i].decay, lamps[i].color.getHex()]);
      expect(Math.cos(s.angle)).toBeCloseTo(-1); // rundum wie ein Punktlicht
      expect(s.target.position.y).toBeLessThan(s.position.y); // ohne Abstand hätte der Kegel keine Richtung
    });
  });
  it('wieder draußen: Scheinwerfer wie vorher, ohne Wagen aus', () => {
    const scene = new THREE.Scene(), { aimHeadlight } = createSceneBasics(scene);
    const spots = lightsOf(scene).filter((l): l is THREE.SpotLight => l instanceof THREE.SpotLight), look = () => spots.map((s) => [s.angle, s.penumbra, s.distance, s.decay, s.color.getHex()]), was = look();
    const lamps = [new THREE.PointLight(0xff0000, 9), new THREE.PointLight(0x00ff00, 9)], car = { group: new THREE.Group(), headLamps: () => [{ x: 0.6, y: 0.6, z: 2 }, { x: -0.6, y: 0.6, z: 2 }] };
    aimHeadlight(null, 1, 0, lamps);
    expect(look()).not.toEqual(was);
    aimHeadlight(car, 1, 0);
    expect(look()).toEqual(was);
    expect(spots.every((s) => s.intensity > 0)).toBe(true);
    aimHeadlight(null, 1, 0);
    expect(spots.every((s) => s.intensity === 0)).toBe(true);
  });
});
