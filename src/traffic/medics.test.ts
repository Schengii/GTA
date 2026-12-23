import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { MedicService } from './medics';
import { PedestrianManager } from '../npc/pedestrians';
import { createHuman } from '../npc/human';
import type { Vehicle } from '../vehicles/vehicle';

describe('Rettungsdienst', () => {
  it('Schwer verletzte bleiben liegen, der Rettungswagen bringt sie ins Krankenhaus', () => {
    const scene = new THREE.Scene();
    const peds = new PedestrianManager(scene, 2);
    for (let t = 0; t < 1.5; t += 0.1) peds.update(0.1, 55, 55, []);
    const p = peds.peds[0];
    expect(peds.damage(p, 31, 1, 0, { anger: 0 })).toBe("hit"); // 4 Leben übrig
    expect(p.injured).toBe(true);
    for (let t = 0; t < 20; t += 0.1) peds.update(0.1, 55, 55, []);
    expect(p.state).toBe('down'); // steht nicht von selbst auf
    const vehicles: Vehicle[] = [];
    const hospital = { x: p.x + 120, z: p.z };
    const svc = new MedicService(scene, vehicles, peds, { hospitals: () => [hospital] });
    let amb = false;
    for (let t = 0; t < 400; t += 0.1) {
      peds.update(0.1, p.x, p.z, vehicles);
      svc.update(0.1, p.x, p.z, null);
      if (vehicles.some((v) => v.spec.name === 'Krankenwagen')) amb = true;
      if (svc.patients.length) break;
    }
    expect(amb).toBe(true);
    expect(peds.peds.includes(p)).toBe(false); // eingeladen
    expect(svc.patients.length).toBe(1);
    expect(svc.patientsAt(hospital.x, hospital.z).length).toBe(1);
    expect(svc.takePatient(hospital.x, hospital.z)).toBe(true);
    expect(svc.patients.length).toBe(0);
  });

  /** Einsatz mit liegenden Opfern: `n` Tote (von Zeugen gefunden), Verletzte und gefallene Beamte um einen Punkt; Dauer bis alle weg sind. */
  function bigScene(dead: number, hurt: number, cops: number) {
    const scene = new THREE.Scene(), peds = new PedestrianManager(scene, 0), vehicles: Vehicle[] = [], fallen: any[] = [];
    let k = 0;
    const spot = () => { const a = k++ * 2.4, r = 3 + k * 1.3; return { x: 60 + Math.cos(a) * r, z: 6 + Math.sin(a) * r * 0.3 }; };
    const body = (hp: number) => { const human = createHuman({ shirt: 1, pants: 2, skin: 3 }), p = spot(); human.fall(1); human.group.position.set(p.x, 0, p.z); human.group.rotation.y = k; scene.add(human.group); return { ...p, hp, human, state: 'down', downT: 0 }; };
    for (let i = 0; i < dead; i++) peds.peds.push({ ...body(0), called: true } as never);
    for (let i = 0; i < hurt; i++) peds.peds.push({ ...body(4), injured: true } as never);
    for (let i = 0; i < cops; i++) fallen.push(body(0));
    const svc = new MedicService(scene, vehicles, peds, { hospitals: () => [{ x: 200, z: 6 }], fallen: { list: () => fallen, remove: (b) => { fallen.splice(fallen.indexOf(b), 1); } } });
    const bodies = new Set<any>([...peds.peds, ...fallen]), cops0 = new Set(fallen), cop: number[] = [], rest: number[] = [], hurtUp: number[] = [];
    let t = 0, copsGone = -1, hurtGone = -1, big = false, most = 0;
    for (; t < 600 && (peds.peds.length || fallen.length); t += 0.1) {
      svc.update(0.1, 60, 6, null);
      big ||= vehicles.some((v) => v.spec.name === 'Großraum-Rettungswagen'); most = Math.max(most, svc.vehiclesAll.length);
      if (copsGone < 0 && !fallen.length) copsGone = t;
      if (hurtGone < 0 && !peds.peds.some((p) => p.hp > 0)) hurtGone = t;
      for (const b of [...bodies]) if (b.human.group.position.y > 0.4) { bodies.delete(b); (cops0.has(b) ? cop : b.hp > 0 ? hurtUp : rest).push(+t.toFixed(0)); } // nicht mehr am Boden
    }
    return { cop, rest, hurtUp, t, copsGone, hurtGone, big, most, patients: svc.patients.length };
  }
  it('Großeinsatz: Großraum-Rettungswagen mit zwei Trupps, Beamte und Verletzte vor den übrigen Toten', () => {
    const r = bigScene(4, 2, 3);
    expect(r.big).toBe(true);
    expect(r.most).toBeGreaterThan(1);
    expect(r.t).toBeLessThan(220); // alle neun abgeholt (früher 276 s)
    expect(Math.max(...r.cop)).toBeLessThan(80); // gefallene Beamte lagen früher bis zu 255 s da
    expect(Math.max(...r.cop)).toBeLessThan(Math.max(...r.rest));
    expect(Math.max(...r.hurtUp)).toBeLessThan(Math.max(...r.rest)); // der erste Wagen vor Ort nimmt die Verletzten
    expect(r.hurtUp.length).toBe(2);
  }, 30_000);
  it('ein einzelner gefallener Beamter wird sofort geholt', () => {
    const r = bigScene(0, 0, 1);
    expect(r.big).toBe(false);
    expect(r.t).toBeLessThan(90);
  }, 30_000);
});
