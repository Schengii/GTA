import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { liftPose, RefuseCrew, RefuseRounds, type BinSpot } from './refuse';
import type { TrafficAI } from './trafficAI';

const SPOTS: BinSpot[] = [0, 1, 2].map((k) => ({ x: 4 + k * 0.66, z: -4, ry: Math.PI, lid: 0x3c8d4f }));
const truck = () => new Vehicle(VEHICLE_SPECS.garbage, 0, 0, 0);

describe('Müllabfuhr', () => {
  it('der Lifter hebt, kippt über die Waagerechte und stellt die Tonne wieder ab', () => {
    expect(liftPose(0)).toMatchObject({ y: 0, tip: 0 });
    expect(liftPose(0.55).tip).toBeGreaterThan(Math.PI / 2);
    expect(liftPose(1).y).toBeCloseTo(0);
    expect(liftPose(1).tip).toBeCloseTo(0);
  });

  it('Arbeiter fahren auf den Trittbrettern mit, holen jede Tonne ans Heck und bringen sie an ihren Platz zurück', () => {
    const scene = new THREE.Scene(), crew = new RefuseCrew(scene, truck(), () => 0);
    crew.setBins(SPOTS);
    crew.update(0.05, null);
    for (const w of crew.state.workers) { expect(w.step).toBe(1); expect(Math.abs(w.x)).toBeCloseTo(0.92); }
    const tipped = new Set<number>(), T = crew.time;
    let prev = crew.state;
    for (let t = 0; t <= T; t += 0.05) {
      crew.update(0.05, t / T);
      const s = crew.state;
      s.bins.forEach((b, i) => { if (b.tip > 1.8) { tipped.add(i); expect(Math.hypot(b.x, b.z + 4)).toBeLessThan(0.6); } });
      s.workers.forEach((w, i) => expect(Math.hypot(w.x - prev.workers[i].x, w.z - prev.workers[i].z), `Sprung bei ${t.toFixed(2)} s`).toBeLessThan(0.35)); // kein Versetzen
      s.bins.forEach((b, i) => expect(Math.hypot(b.x - prev.bins[i].x, b.z - prev.bins[i].z), `Tonne springt bei ${t.toFixed(2)} s`).toBeLessThan(0.35));
      prev = s;
    }
    expect(tipped.size).toBe(3);
    crew.update(0.05, 1);
    crew.state.bins.forEach((b, i) => { expect(b.x).toBeCloseTo(SPOTS[i].x, 1); expect(b.z).toBeCloseTo(SPOTS[i].z, 1); expect(b.tip).toBeCloseTo(0); });
    const n = scene.children.length;
    crew.end();
    expect(n).toBeGreaterThan(0);
    expect(scene.children.length).toBe(0); // nichts bleibt zurück
  });

  it('neben einem langen Wagen: Arbeiter und Tonnen gehen um das Heck herum, nie durch den Aufbau', () => {
    const v = new Vehicle({ ...VEHICLE_SPECS.garbage, length: 9.6, width: 2.5 }, 0, 0, 0), crew = new RefuseCrew(new THREE.Scene(), v, () => 0), tipped = new Set<number>();
    crew.setBins([0, 1, 2, 3].map((k) => ({ x: -2.5, z: -5.5 + k * 0.7, ry: Math.PI / 2, lid: 0 }))); crew.update(0.05, null); const T = crew.time;
    for (const w of crew.state.workers) expect(w.z).toBeCloseTo(-4.94, 1); // Trittbrett am Heck
    for (let t = 0; t <= T; t += 0.05) { crew.update(0.05, t / T); const s = crew.state; for (const q of [...s.workers.filter((w) => w.step < 0.05), ...s.bins]) expect(Math.abs(q.x) < 1.25 && q.z > -4.85, `${t.toFixed(2)} s: ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`).toBe(false); s.bins.forEach((b, i) => { if (b.tip > 1.8) { tipped.add(i); expect(b.z).toBeCloseTo(-5.22, 1); } }); }
    expect(tipped.size).toBe(4);
  });

  it('KI-Müllwagen hält an einer Tonnenreihe, leiht sie aus und stellt sie zurück; dieselbe Reihe kommt nicht sofort wieder dran', () => {
    const scene = new THREE.Scene(), v = truck(), ai = { vehicle: v, yieldT: 0 } as unknown as TrafficAI, rounds = new RefuseRounds(scene, () => 0);
    const row = { model: 'Muelltonnen' as const, x: -5, z: 30, ry: Math.PI / 2, br: [0, 1] as [number, number] };
    let lent = 0, back = 0;
    const city = { furnitureNear: (x: number, z: number, r: number) => (Math.hypot(row.x - x, row.z - z) < r ? [row] : []), lendFurniture: () => { lent++; return () => { back++; }; } };
    let speed = 7, stopped = 0;
    for (let i = 0; i < 1600; i++) {
      speed = ai.yieldT > 0 ? Math.max(0, speed - 5 * 0.05) : Math.min(7, speed + 3 * 0.05);
      ai.yieldT = Math.max(0, ai.yieldT - 0.05);
      v.z += speed * 0.05; v.vx = 0; v.vz = speed; v.sync();
      rounds.update(0.05, 0, 0, [ai], city as never);
      if (rounds.rounds[0]?.job && speed === 0) stopped++;
      if (back) break;
    }
    expect(lent).toBe(1);
    expect(back).toBe(1);
    expect(stopped * 0.05).toBeGreaterThan(8);
    rounds.update(0.05, 0, 0, [], city as never); // Wagen weg: alles aufgeräumt
    expect(rounds.rounds.length).toBe(0);
    expect(scene.children.length).toBe(0);
  });
});
