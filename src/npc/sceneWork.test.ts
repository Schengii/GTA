import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MARKS, SceneWork, detour, type Actor } from './sceneWork';
import { createHuman } from './human';
import { agentLook, forensicLook, FBI_SPEC } from './fbiUnits';
import { Vehicle } from '../vehicles/vehicle';

function setup() {
  const root = new THREE.Group(), c = { x: 0, z: 0, y: 0 }, flash = new THREE.Group(), v = new Vehicle(FBI_SPEC, 0, -11, 0);
  const step = (m: Actor, x: number, z: number, fx: number, fz: number, dt: number) => {
    const p = m.h.group.position, d = Math.hypot(x - p.x, z - p.z), s = Math.min(d, 1.8 * dt);
    if (d > 0.1) { p.x += ((x - p.x) / d) * s; p.z += ((z - p.z) / d) * s; return false; }
    m.h.group.rotation.y = Math.atan2(fx - p.x, fz - p.z); return true;
  };
  const work = new SceneWork<Actor>(root, c, () => 0, step, () => v, () => null, flash);
  const actor = (h: Actor['h']) => { h.group.position.set(2, 0, -11); return { h }; };
  return { root, work, v, flash, actor };
}
const DT = 0.05;

describe('Tatortarbeit der Sonderkommission', () => {
  it('die Spurensicherung klappt den Koffer auf, stellt alle Tafeln auf und packt sie wieder ein', () => {
    const { root, work, actor } = setup(), m = actor(createHuman(forensicLook(0.3)));
    for (let t = 0; t < 70; t += DT) { work.run(m, DT, () => work.forensics(m)); work.update(DT); }
    expect(work.markers.length).toBe(MARKS.length);
    work.markers.forEach((k, i) => { expect(k.parent).toBe(root); expect(k.position.x).toBeCloseTo(MARKS[i][0]); expect(k.position.z).toBeCloseTo(MARKS[i][1]); });
    expect(work.kit.parent).toBe(root);
    work.stop(m);
    let busy = true;
    for (let t = 0; t < 40 && busy; t += DT) { busy = work.run(m, DT, () => work.packForensics(m)); work.update(DT); }
    expect(busy).toBe(false);
    expect(root.children.length).toBe(0); // nichts bleibt liegen
    expect(work.kit.parent).toBeNull();
  });

  it('der Fotograf stellt den Scanner auf, blitzt und räumt ihn weg; die Kofferraumklappe geht wieder zu', () => {
    const { root, work, v, flash, actor } = setup(), m = actor(createHuman(forensicLook(0.6))), parts = v.group.children.length;
    let flashes = 0, open = false;
    for (let t = 0; t < 40; t += DT) { work.run(m, DT, () => work.photo(m)); work.update(DT); if (flash.visible) flashes++; open ||= v.group.children.length > parts; }
    expect(open).toBe(true);
    expect(v.group.children.length).toBe(parts);
    expect(work.scan.parent).toBe(root);
    expect(flashes).toBeGreaterThan(4);
    work.stop(m);
    for (let t = 0; t < 30; t += DT) { work.run(m, DT, () => work.packPhoto(m)); work.update(DT); }
    expect(root.children.length).toBe(0);
    expect(flash.visible).toBe(false);
  });

  it('nach der Befragung sind beide Hände wieder leer', () => {
    const { work, actor } = setup(), m = actor(createHuman(agentLook(0.2)));
    for (let t = 0; t < 5; t += DT) work.run(m, DT, () => work.question(m, { x: 3, z: -11 }));
    expect(m.h.group.getObjectByName('linksGehalten')).toBeTruthy(); // Notizblock
    work.stop(m);
    expect(m.h.group.getObjectByName('linksGehalten')).toBeUndefined();
    expect(m.h.group.getObjectByName('hand')!.children.length).toBe(0);
  });

  it('niemand läuft über das Opfer', () => {
    const c = { x: 5, z: 5 };
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, from = { x: 5 + Math.sin(a) * 2.5, z: 5 + Math.cos(a) * 2.5 }, to = { x: 5 - Math.sin(a + 0.2) * 2.5, z: 5 - Math.cos(a + 0.2) * 2.5 };
      const by = detour(from, to, c)!;
      expect(by).not.toBeNull();
      for (const [p, q] of [[from, by], [by, to]]) for (let k = 0; k <= 20; k++) {
        const x = p.x + (q.x - p.x) * (k / 20) - 5, z = p.z + (q.z - p.z) * (k / 20) - 5;
        expect(Math.abs(x) < 0.38 && Math.abs(z) < 0.9).toBe(false);
      }
    }
    expect(detour({ x: 8, z: 2 }, { x: 8, z: 8 }, c)).toBeNull();
  });
});
