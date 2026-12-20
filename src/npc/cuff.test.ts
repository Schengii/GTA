import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PoliceManager } from './police';
import type { Vehicle } from '../vehicles/vehicle';
import { investigationReady } from './investigationDesk';

await investigationReady; // Tatortarbeit wird nachgeladen

/** Ermittler am Tatort als Testbeamte holen. */
function withOfficer() {
  const vehicles: Vehicle[] = [];
  const police = new PoliceManager(new THREE.Scene(), vehicles);
  police.report(30, 40);
  let o = police.officers.find((q) => q.invest);
  for (let t = 0; t < 120 && !o; t += 0.1) { police.update(0.1, 0, 0, 0, 0, null); o = police.officers.find((q) => q.invest); }
  return { police, o: o! };
}

describe('Polizisten fesseln', () => {
  it('nur niedergeschlagene, lebende Beamte lassen sich fesseln und ausnehmen', () => {
    const { police, o } = withOfficer();
    expect(o).toBeDefined();
    expect(police.cuff(o)).toBe(0); // steht noch
    police.damageOfficer(o, 1, { stun: 3 });
    expect(o.state).toBe('down');
    expect(police.cuffable(o.x, o.z)).toBe(o);
    expect(police.cuffable(o.x + 10, o.z)).toBeNull();
    const loot = police.cuff(o);
    expect(loot).toBeGreaterThanOrEqual(120);
    expect(police.cuff(o)).toBe(0); // nur einmal
    expect(police.cuffable(o.x, o.z)).toBeNull();
  });

  it('gefesselter Beamter steht nicht mehr auf und verschwindet nach 20 s', () => {
    const { police, o } = withOfficer();
    police.damageOfficer(o, 1, { stun: 1 });
    police.cuff(o);
    for (let t = 0; t < 10; t += 0.1) police.update(0.1, 0, 500, 500, 0, null);
    expect(o.state).toBe('down');
    for (let t = 0; t < 12; t += 0.1) police.update(0.1, 0, 500, 500, 0, null);
    expect(police.officers.includes(o)).toBe(false);
  });

  it('tödlich getroffene lassen sich nicht fesseln', () => {
    const { police, o } = withOfficer();
    expect(police.damageOfficer(o, 9999)).toBe('killed');
    expect(police.cuff(o)).toBe(0);
  });
});
