import { describe, expect, it } from 'vitest';
import { COMBO_IDLE, DriveSkill, MIN_PAYOUT, NEAR_POINTS, comboLabel, laneStateAt, payoutMessage, type SkillOther } from './driveSkill';
import { BLOCK, CELL, ROAD } from '../world/dims';
import { segment } from '../world/network';

const RC = BLOCK + ROAD / 2;
const EAST = Math.PI / 2, WEST = -Math.PI / 2;

/** Spieler fährt mit 25 m/s nach +z, ein Auto kommt auf der Nachbarspur entgegen (lat = Seitenversatz). */
function pass(sk: DriveSkill, lat: number, otherSpeed = 10, impactAt = -1) {
  const other: SkillOther = { x: lat, z: 30, vx: 0, vz: -otherSpeed, heading: Math.PI, spec: { width: 1.9, length: 4.6 } };
  const car = { x: 0, z: 0, heading: 0, speed: 25, width: 1.9 };
  const events = [];
  for (let t = 0; t < 2; t += 0.05) {
    car.z += car.speed * 0.05; other.z += other.vz * 0.05;
    events.push(...sk.update(0.05, car, [other], 'right', t >= impactAt && impactAt >= 0 && t < impactAt + 0.05 ? 8 : 0));
  }
  return events;
}

describe('Fahrkunst', () => {
  it('knapp am Gegenverkehr vorbei zählt als Beinahe-Unfall, mit Abstand nicht', () => {
    const sk = new DriveSkill();
    expect(pass(sk, 2.5).filter((e) => e.type === 'near')).toHaveLength(1); // 0,6 m Luft
    const far = new DriveSkill();
    expect(pass(far, 4.5).filter((e) => e.type === 'near')).toHaveLength(0); // 2,6 m Luft
  });

  it('parkende Autos und langsames Vorbeirollen zählen nicht', () => {
    const sk = new DriveSkill();
    expect(pass(sk, 2.5, 0).filter((e) => e.type === 'near')).toHaveLength(0);
    const slow = new DriveSkill();
    const other: SkillOther = { x: 2.5, z: 10, vx: 0, vz: -4, heading: Math.PI, spec: { width: 1.9, length: 4.6 } };
    const car = { x: 0, z: 0, heading: 0, speed: 5, width: 1.9 };
    for (let t = 0; t < 3; t += 0.05) { car.z += 0.25; other.z -= 0.2; expect(slow.update(0.05, car, [other], 'right', 0)).toEqual([]); }
  });

  it('Kombo steigert den Faktor, wird nach der Pause ausgezahlt und bei einem Aufprall vernichtet', () => {
    const sk = new DriveSkill();
    pass(sk, 2.5); pass(sk, -2.5);
    expect(sk.points).toBe(NEAR_POINTS * 3); // 25 × 1 + 25 × 2
    expect(sk.mult).toBe(3);
    expect(comboLabel(sk)).toContain('2× knapp');
    const car = { x: 0, z: 0, heading: 0, speed: 0, width: 1.9 };
    const ev = [];
    for (let t = 0; t < COMBO_IDLE + 0.2; t += 0.05) ev.push(...sk.update(0.05, car, [], 'none', 0));
    const pay = ev.find((e) => e.type === 'payout');
    expect(pay).toMatchObject({ money: 75, near: 2 });
    expect(payoutMessage(pay as Extract<typeof pay, { type: 'payout' }>)).toBe('FAHRKUNST  +75 €  ·  2× BEINAHE-UNFALL');
    expect(sk.active).toBe(false);

    const crash = new DriveSkill();
    pass(crash, 2.5);
    expect(crash.update(0.05, car, [], 'none', 8)).toEqual([{ type: 'lost', points: NEAR_POINTS }]);
    expect(crash.points).toBe(0);
  });

  it('Gegenspur bei Tempo bringt Punkte je Sekunde, kleine Kombos werden nicht ausgezahlt', () => {
    const sk = new DriveSkill();
    const car = { x: 0, z: 0, heading: 0, speed: 20, width: 1.9 };
    for (let t = 0; t < 2.01; t += 0.05) sk.update(0.05, car, [], 'oncoming', 0);
    expect(sk.points).toBe(16);
    car.speed = 0;
    const ev = [];
    for (let t = 0; t < COMBO_IDLE + 0.2; t += 0.05) ev.push(...sk.update(0.05, car, [], 'none', 0));
    expect(16).toBeLessThan(MIN_PAYOUT);
    expect(ev).toEqual([]);
    expect(sk.points).toBe(0);
  });

  it('Spurlage auf der Hauptstraße: Rechtsverkehr', () => {
    const z = RC, x = RC + CELL / 2; // Ost-West-Hauptstraße j = 0, Mitte zwischen zwei Kreuzungen
    expect(segment('x', 0, 0).type).toBe('main');
    expect(laneStateAt(x, z + 3.5, EAST)).toBe('right');
    expect(laneStateAt(x, z - 3.5, EAST)).toBe('oncoming');
    expect(laneStateAt(x, z - 3.5, WEST)).toBe('right');
    expect(laneStateAt(z - 3.5, x, 0)).toBe('right'); // Nord-Süd-Hauptstraße i = 0 nach +z fährt bei x − 3,5
    expect(laneStateAt(z + 3.5, x, 0)).toBe('oncoming');
    expect(laneStateAt(RC + 2, RC + 2, EAST)).toBe('none'); // Kreuzung
    expect(laneStateAt(x, z + 20, EAST)).toBe('none'); // im Block
  });

  it('Einbahnstraße: gegen die Richtung ist Gegenspur', () => {
    let found = false;
    for (let j = -12; j <= 12 && !found; j++) for (let p = -12; p <= 12 && !found; p++) {
      const s = segment('x', j, p);
      if (s.type !== 'oneway') continue;
      const x = p * CELL + RC + CELL / 2, z = j * CELL + RC;
      if (laneStateAt(x, z, EAST) === 'none' && laneStateAt(x, z, WEST) === 'none') continue; // außerhalb der Stadt
      found = true;
      expect(laneStateAt(x, z, s.dir > 0 ? EAST : WEST)).toBe('right');
      expect(laneStateAt(x, z, s.dir > 0 ? WEST : EAST)).toBe('oncoming');
    }
    expect(found).toBe(true);
  });
});
