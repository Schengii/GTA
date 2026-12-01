import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { seedRandom } from '../testUtil';
import * as THREE from 'three';
import { PoliceManager, POLICE_SPEC, officerMode } from './police';
import { Vehicle } from '../vehicles/vehicle';
import { Wanted } from '../gameplay/wanted';

// Ganze Datei mit festem Zufall, damit kein Lauf vom Zufall abhängt
let restoreAll = () => {};
beforeEach(() => { restoreAll = seedRandom(7); });
afterEach(() => restoreAll());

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

import { BASE_CENTER } from '../world/military';
describe('Militär ab 4 Sternen', () => {
  let restore = () => {};
  beforeEach(() => { restore = seedRandom(1); }); // fester Zufall (Fehlerfall Seed 2 und 18 war der Abzugs-Fehler, behoben)
  afterEach(() => restore());
  it('schickt bei 4 Sternen einen gepanzerten Wagen mit Infanterie, bei 5 einen Panzer', () => {
    for (const [stars, kind] of [[4, 'armored'], [5, 'tank']] as const) {
      const police = new PoliceManager(new THREE.Scene(), []);
      let mil = false;
      police.onMilitary.push(() => { mil = true; });
      for (let t = 0; t < 120 && !mil; t += 0.25) police.update(0.25, stars, BASE_CENTER.x + 400, BASE_CENTER.z, 0, null);
      expect(mil).toBe(true);
      const c = police.cops.find((q) => q.military);
      expect(c).toBeDefined();
      expect(kind === 'tank' ? c!.vehicle.spec.kind === 'tank' : c!.vehicle.spec.style === 'armored').toBe(true);
      expect(police.officers.some((o) => o.army)).toBe(true);
    }
  });
});
