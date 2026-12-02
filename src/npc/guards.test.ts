import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PoliceManager, GUARD_RANGE } from './police';
import type { Vehicle } from '../vehicles/vehicle';

function setup() {
  const police = new PoliceManager(new THREE.Scene(), [] as Vehicle[]);
  police.stationsNear = () => [{ x: 100, z: 100, big: false }];
  const shots: number[] = [];
  police.onOfficerFire.push(() => shots.push(1));
  return { police, shots };
}
const guards = (p: PoliceManager) => p.officers.filter((o) => o.guard);

describe('Wachen vor Polizeistationen', () => {
  it('stehen vor der Wache, aber nicht vor den Augen des Spielers', () => {
    const { police } = setup();
    for (let t = 0; t < 5; t += 0.1) police.update(0.1, 0, 100, 110, 0, null); // Spieler direkt dabei
    expect(guards(police).length).toBe(0);
    for (let t = 0; t < 5; t += 0.1) police.update(0.1, 0, 100, 250, 0, null); // Spieler weg
    expect(guards(police).length).toBe(2);
    expect(guards(police).every((g) => g.post && g.x !== 100)).toBe(true);
  });
  it('schießen ab zwei Sternen in Reichweite, sonst nie', () => {
    const { police, shots } = setup();
    for (let t = 0; t < 5; t += 0.1) police.update(0.1, 0, 100, 250, 0, null);
    expect(guards(police).length).toBe(2);
    const px = 100, pz = 100 + 6 + 1.2 + GUARD_RANGE - 6; // innerhalb der Reichweite
    for (let t = 0; t < 10; t += 0.1) police.update(0.1, 0, px, pz, 0, null);
    expect(shots.length).toBe(0); // 0 Sterne: stehen nur da
    for (let t = 0; t < 10; t += 0.1) police.update(0.1, 1, px, pz, 0, null);
    expect(shots.length).toBe(0); // ein Stern: nur Abstand halten
    for (let t = 0; t < 10; t += 0.1) police.update(0.1, 3, px, pz, 0, null);
    expect(shots.length).toBeGreaterThan(2);
  });
  it('Wachen zählen nicht zur Streifenstärke bei Fahndung', () => {
    const { police } = setup();
    for (let t = 0; t < 5; t += 0.1) police.update(0.1, 0, 100, 250, 0, null);
    expect(police.officerCount).toBe(0);
  });
});

describe('Suchzone der Fahndung', () => {
  it('sucht nur bei Sternen ohne Sichtkontakt und merkt sich die letzte Position', () => {
    const { police } = setup();
    police.update(0.1, 0, 500, 500, 0, null);
    expect(police.searching).toBe(false); // keine Fahndung
    police.sees = () => false; // Sichtlinie versperrt
    for (let t = 0; t < 3; t += 0.1) police.update(0.1, 2, 500, 500, 0, null); // niemand in der Nähe, der sie sieht
    expect(police.searching).toBe(true);
    expect(police.lastSeen).not.toBeNull();
    police.update(0.1, 0, 500, 500, 0, null);
    expect(police.searching).toBe(false);
  });
});
