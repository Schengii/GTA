import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CREW_FAR, CREW_NEAR, SCARED, SiteStaff, type Crew } from './siteStaff';
import type { Vehicle } from '../vehicles/vehicle';

const crew: Crew = { id: 'test', x: 0, z: 0, y: 1, roles: [{ route: [{ x: 0, z: 0, look: 0, pause: 1 }, { x: 6, z: 0, look: 0, pause: 1 }] }, { route: [{ x: -5, z: 4, look: 1 }], pose: 'sit' }] };
function setup(vehicles: Vehicle[] = []) {
  const scene = new THREE.Scene(), log: string[] = [];
  const staff = new SiteStaff({ scene, vehicles, isPlayerCar: () => true, ranOver: () => log.push('überfahren'), killed: () => log.push('tot') }, [crew]);
  const run = (s: number, x = 10, z = 0) => { for (let t = 0; t < s; t += 0.05) staff.update(0.05, x, z); };
  return { scene, staff, log, run };
}

describe('Leute an den Orten', () => {
  it('erscheinen in der Nähe und verschwinden erst weiter weg', () => {
    const { scene, staff, run } = setup();
    run(0.1, CREW_NEAR + 20); expect(scene.children.length).toBe(0);
    run(0.1, CREW_NEAR - 5); expect(staff.people('test').length).toBe(2); expect(scene.children.length).toBe(2);
    run(0.1, CREW_FAR - 10); expect(scene.children.length).toBe(2);
    run(0.1, CREW_FAR + 5); expect(scene.children.length).toBe(0); expect(staff.foes()).toEqual([]);
  });
  it('gehen ihren Weg hin und her und stehen auf der Höhe des Ortes', () => {
    const { staff, run } = setup(); let far = 0, near = 9;
    run(3);
    for (let k = 0; k < 40; k++) { run(0.5); const p = staff.people('test')[0]; far = Math.max(far, p.x); if (far > 5.5) near = Math.min(near, p.x); expect(p.h.group.position.y).toBe(1); }
    expect(far).toBeGreaterThan(5.8); expect(near).toBeLessThan(1);
  });
  it('ducken sich bei Schüssen und bleiben stehen, danach geht es weiter', () => {
    const { staff, run } = setup(); run(2.5);
    staff.alarm(20, 0); const x = staff.people('test')[0].x;
    run(SCARED - 1); expect(staff.people('test')[0].x).toBe(x);
    run(6); expect(staff.people('test')[0].x).not.toBe(x);
    staff.alarm(500, 0); const y = staff.people('test')[0].x; run(4); expect(staff.people('test')[0].x).not.toBe(y); // weit weg: egal
  });
  it('lassen sich treffen und fallen nach genug Schaden', () => {
    const { staff, log, run } = setup(); run(0.1);
    const f = staff.foes(); expect(f.length).toBe(2); expect(f.every((q) => !q.threat)).toBe(true);
    expect(f[0].hit(30)).toBe('hit'); expect(f[0].hit(40)).toBe('killed'); expect(log).toEqual(['tot']);
    expect(staff.foes().length).toBe(1);
    run(3); expect(f[0].hit(10)).toBe('killed'); expect(log.length).toBe(1); // zählt nur einmal
  });
});
