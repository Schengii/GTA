import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { DispatchService, DISPATCH_INFO, type DispatchKind } from './dispatch';
import type { Vehicle } from '../vehicles/vehicle';
import { seedRandom } from '../testUtil';

let restore = () => {};
afterEach(() => restore());

const PX = 55, PZ = 55;

function setup() {
  restore = seedRandom(5);
  const vehicles: Vehicle[] = [];
  const log: string[] = [];
  const svc = new DispatchService(new THREE.Scene(), vehicles, {
    arrived: (k) => log.push('arrived:' + k),
    serve: (k, _dt, done) => { if (done) log.push('done:' + k); },
  });
  return { svc, vehicles, log };
}

describe('Notruf-Dienst', () => {
  it.each(['police', 'ambulance', 'fire'] as DispatchKind[])('%s kommt, bedient und fährt wieder weg', (kind) => {
    const { svc, vehicles, log } = setup();
    expect(svc.call(kind, PX, PZ)).toBe(true);
    expect(svc.busy(kind)).toBe(true);
    expect(svc.call(kind, PX, PZ)).toBe(false); // nur ein Einsatz je Art
    expect(vehicles.length).toBe(1);
    for (let t = 0; t < 200 && svc.calls.length; t += 0.05) svc.update(0.05, PX, PZ, null);
    expect(log[0]).toBe('arrived:' + kind);
    expect(log).toContain('done:' + kind);
    expect(svc.calls.length).toBe(0);
    expect(vehicles.length).toBe(0); // Wagen ist wieder entfernt
  });
  it('Spieler übernimmt den Wagen: Einsatz endet, Wagen bleibt', () => {
    const { svc, vehicles } = setup();
    svc.call('police', PX, PZ);
    const v = vehicles[0];
    expect(svc.active).toEqual([v]);
    expect(svc.release(v)).toBe(true);
    expect(svc.busy('police')).toBe(false);
    expect(v.aiControlled).toBe(false);
    expect(vehicles.length).toBe(1);
  });
  it('Gebühren: Rettungswagen kostet, Polizei und Feuerwehr nicht', () => {
    expect(DISPATCH_INFO.ambulance.fee).toBeGreaterThan(0);
    expect(DISPATCH_INFO.police.fee).toBe(0);
    expect(DISPATCH_INFO.fire.fee).toBe(0);
  });
});
