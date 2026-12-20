import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PoliceManager, loadHeli, roadblockSpot, roadblocksForStars } from './police';
import { PoliceHeli, heliForStars } from './helicopter';
import { ROAD_CENTER } from '../traffic/trafficAI';
import { CELL } from '../world/dims';
import { ROAD_OFFSET, WILD_ROAD_SPACING } from '../world/terrain';
import type { Vehicle } from '../vehicles/vehicle';
import { investigationReady } from './investigationDesk';

await investigationReady; // Tatortarbeit und Sperren werden nachgeladen

describe('Straßensperren', () => {
  it('Zahl nach Sternen: erst ab 3', () => {
    expect([0, 1, 2, 3, 4, 5].map(roadblocksForStars)).toEqual([0, 0, 0, 1, 2, 3]);
  });
  it('Ort liegt vor dem Spieler auf seiner Straße (Stadt), zwischen den Kreuzungen', () => {
    const x = ROAD_CENTER + 2 * CELL + 1, z = 20;
    const s = roadblockSpot(x, z, 0, 20)!; // fährt in +z
    expect(s).not.toBeNull();
    expect(s.road).toBe('z');
    expect(s.x).toBeCloseTo(ROAD_CENTER + 2 * CELL);
    expect(s.z).toBeGreaterThan(z + 120);
    const m = ((s.z % CELL) + CELL) % CELL;
    expect(m).toBeGreaterThanOrEqual(8); expect(m).toBeLessThanOrEqual(40);
    const e = roadblockSpot(10, ROAD_CENTER + CELL - 2, 18, 0)!; // fährt in +x
    expect(e.road).toBe('x');
    expect(e.z).toBeCloseTo(ROAD_CENTER + CELL);
  });
  it('keine Sperre, wenn zu langsam oder nicht auf einer Straße', () => {
    expect(roadblockSpot(ROAD_CENTER, 0, 0, 3)).toBeNull();
    expect(roadblockSpot(ROAD_CENTER + 25, 0, 0, 20)).toBeNull(); // 25 m neben der Straße (auf dem Block)
  });
  it('Landstraße: Sperre sitzt auf der Landstraßen-Linie', () => {
    const rz = ROAD_OFFSET + 3 * WILD_ROAD_SPACING; // Wüste im Osten, Straße verläuft in x-Richtung
    const s = roadblockSpot(2500, rz + 1, 25, 0)!;
    expect(s).not.toBeNull();
    expect(s.road).toBe('x');
    expect(s.z).toBeCloseTo(rz);
  });
  it('Verwaltung: ab 3 Sternen entsteht eine Sperre aus zwei Wagen mit Lücke und zwei Posten, bei 0 Sternen verschwindet sie', () => {
    const vehicles: Vehicle[] = [];
    const pm = new PoliceManager(new THREE.Scene(), vehicles);
    const x = ROAD_CENTER + 1, z = 30;
    // Sperren entstehen nur, solange ein Verfolger den Spieler sieht: erst bis die Streife heran ist, dann bis zur Sperre
    for (let i = 0; i < 160 && pm.blocks.length === 0; i++) pm.update(0.25, 3, x, z, 20, null, { x: 0, z: 20 });
    expect(pm.blocks.length).toBe(1);
    expect(pm.blocks[0].cars).toHaveLength(2);
    expect(pm.blocks[0].officers).toHaveLength(2);
    expect(pm.blocks[0].officers.every((o) => o.post)).toBe(true);
    expect(pm.isCop(pm.blocks[0].cars[0].vehicle)).toBe(true);
    expect(pm.officerCount).toBeLessThanOrEqual(3); // Posten zählen nicht als Streife
    for (let i = 0; i < 8; i++) pm.update(0.25, 0, x, z, 20, null);
    expect(pm.blocks.length).toBe(0);
    expect(pm.officers.filter((o) => o.post).length).toBe(0);
  });
});

describe('Hubschrauber', () => {
  it('erst ab 4 Sternen; kommt, kreist über dem Spieler, zieht bei Fahndungsende ab und verschwindet', async () => {
    await loadHeli(); // das Modell wird sonst erst beim ersten Bedarf nachgeladen
    expect([3, 4, 5].map(heliForStars)).toEqual([false, true, true]);
    const pm = new PoliceManager(new THREE.Scene(), []);
    for (let i = 0; i < 10; i++) pm.update(0.1, 3, 0, 0, 0, null);
    expect(pm.heli).toBeNull();
    for (let i = 0; i < 1500; i++) pm.update(0.1, 4, 0, 0, 0, null);
    expect(pm.heli).not.toBeNull();
    expect(pm.heliDistance(0, 0)).toBeLessThan(40);
    expect(pm.heli!.y).toBeGreaterThan(20);
    for (let i = 0; i < 2000 && pm.heli; i++) pm.update(0.1, 0, 0, 0, 0, null);
    expect(pm.heli).toBeNull();
  });
  it('schießt nur bei 5 Sternen', () => {
    let shots4 = 0, shots5 = 0;
    const pm4 = new PoliceManager(new THREE.Scene(), []);
    pm4.onHeliFire.push(() => shots4++);
    for (let i = 0; i < 1500; i++) pm4.update(0.1, 4, 0, 0, 0, null);
    const pm5 = new PoliceManager(new THREE.Scene(), []);
    pm5.onHeliFire.push(() => shots5++);
    for (let i = 0; i < 1500; i++) pm5.update(0.1, 5, 0, 0, 0, null);
    expect(shots4).toBe(0);
    expect(shots5).toBeGreaterThan(3);
  });
  it('Hubschrauber-Objekt bewegt sich auf das Ziel zu', () => {
    const h = new PoliceHeli(300, 0);
    const d0 = h.distTo(0, 0);
    for (let i = 0; i < 50; i++) h.update(0.1, 0, 0, 0, true);
    expect(h.distTo(0, 0)).toBeLessThan(d0);
  });
});
