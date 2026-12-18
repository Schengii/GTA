import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createHuman } from './human';
import type { Ped } from './pedestrians';
import { ownsUmbrella, Umbrellas, wantsUmbrella } from './umbrellas';

const ped = (o: Partial<Ped> = {}): Ped => {
  const p = { human: createHuman({ shirt: 1, pants: 2, skin: 3 }), hp: 35, state: 'walk', panic: 0, speed: 1.2, x: 0, z: 0, ...o } as Ped;
  while (!ownsUmbrella(p)) p.speed += 0.0007;
  return p;
};

describe('Regenschirme', () => {
  it('werden nur bei Regen und mit freier Hand gehalten', () => {
    expect(wantsUmbrella(ped(), 0)).toBe(false);
    expect(wantsUmbrella(ped(), 0.8)).toBe(true);
    for (const o of [{ walkPhone: true }, { panic: 3 }, { state: 'down' }, { hp: 0 }, { activity: 'sit' }, { angry: true }] as Partial<Ped>[]) expect(wantsUmbrella(ped(o), 0.8), JSON.stringify(o)).toBe(false);
  });

  it('das Dach steht über dem Kopf, nach dem Regen ist der Schirm weg und der Arm wieder frei', () => {
    const scene = new THREE.Scene(), u = new Umbrellas(scene), p = ped();
    const tick = (rain: number, n: number) => { for (let i = 0; i < n; i++) { p.human.animate(0, 0.05); p.human.group.updateMatrixWorld(true); u.update(0.05, [p], rain, 0, 0); } };
    let held = -1; const set = p.human.umbrella.bind(p.human); p.human.umbrella = (k) => { held = k; set(k); }; // Haltung mitschreiben (Handhöhe schwankt mit den zufälligen Gesten im Stand)
    tick(0, 5);
    expect(u.mesh).toBeNull(); // ohne Regen wird nichts gebaut
    tick(0.9, 40);
    expect(u.mesh!.count).toBe(1);
    const m = new THREE.Matrix4(); u.mesh!.getMatrixAt(0, m);
    const top = new THREE.Vector3(0, 0.8, 0).applyMatrix4(m);
    expect(top.y).toBeGreaterThan(1.8); expect(top.y).toBeLessThan(2.4);
    expect(Math.hypot(top.x, top.z)).toBeLessThan(0.35); // Dachmitte nah über dem Kopf
    tick(0, 60);
    expect(u.mesh!.visible).toBe(false);
    expect(held).toBe(0); // Arm wieder frei
  });

  it('teilt sich einen Zeichenaufruf für alle', () => {
    const scene = new THREE.Scene(), u = new Umbrellas(scene), ps = Array.from({ length: 60 }, () => ped());
    u.update(0.05, ps, 1, 0, 0);
    expect(scene.children.length).toBe(1);
    expect(u.mesh!.count).toBeLessThanOrEqual(40);
  });
});
