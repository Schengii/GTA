import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PoliceManager, POLICE_SPEC, officerMode } from './police';
import { Vehicle } from '../vehicles/vehicle';
import { Wanted } from '../gameplay/wanted';

describe('Schweregrad der Fahndung', () => {
  it('ohne schwere Tat wird bei 1 und 2 Sternen nur verhaftet', () => {
    expect(officerMode(1, false)).toBe('melee');
    expect(officerMode(2, false)).toBe('melee');
    expect(officerMode(2, true)).toBe('armed');
    expect(officerMode(3, false)).toBe('armed');
  });
  it('Wanted.lethal wird beim Abkühlen und Löschen zurückgesetzt', () => {
    const w = new Wanted();
    w.atLeast(8); w.markLethal();
    expect(w.lethal).toBe(true);
    w.clear();
    expect(w.lethal).toBe(false);
    w.atLeast(3); w.markLethal();
    w.heat = 0; w.update(0.1, false);
    expect(w.lethal).toBe(false);
  });
});

describe('Streifenwagen im Verkehr', () => {
  it('Streife schließt sich bei Fahndung der Verfolgung an und sieht Verbrechen', () => {
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(new THREE.Scene(), vehicles);
    const v = new Vehicle(POLICE_SPEC, 30, 0, 0);
    v.aiControlled = true;
    vehicles.push(v);
    let released = 0;
    police.releasePatrol = () => released++;
    expect(police.isPatrol(v)).toBe(true);
    expect(police.witness(40, 0)).toBe(true);
    expect(police.witness(400, 0)).toBe(false);
    police.update(0.1, 0, 0, 0, 0, null);
    expect(police.cops.length).toBe(0); // ohne Fahndung bleibt die Streife im Verkehr
    police.update(0.1, 2, 0, 0, 0, null);
    expect(released).toBe(1);
    expect(police.cops.some((c) => c.vehicle === v)).toBe(true);
  });
  it('gestohlene Streife gilt als Polizeiklau', () => {
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(new THREE.Scene(), vehicles);
    const v = new Vehicle(POLICE_SPEC, 30, 0, 0);
    v.aiControlled = true;
    vehicles.push(v);
    expect(police.release(v)).toBe(true);
    expect(police.isPatrol(v)).toBe(false);
  });
});
