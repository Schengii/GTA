import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RACE_COUNTDOWN, StreetRace, gridSlots, placeReward, racePlace } from './race';
import type { Vehicle } from '../vehicles/vehicle';
import { intersectionCenter } from '../traffic/trafficAI';

describe('Straßenrennen', () => {
  it('Platz: Gegner im Ziel, mit mehr Checkpoints oder weniger Restweg liegen vorn; ausgeschiedene zählen nicht', () => {
    const r = (cp: number, dist: number, done = false, out = false) => ({ cp, dist, done, out });
    expect(racePlace({ cp: 2, dist: 50 }, [r(1, 10), r(2, 80)])).toBe(1);
    expect(racePlace({ cp: 2, dist: 50 }, [r(3, 90), r(2, 20)])).toBe(3);
    expect(racePlace({ cp: 2, dist: 50 }, [r(5, 0, true), r(4, 0, false, true)])).toBe(2);
  });

  it('Prämie nach Platz', () => {
    expect(placeReward(1000, 1)).toBe(1000);
    expect(placeReward(1000, 2)).toBe(550);
    expect(placeReward(1000, 3)).toBe(300);
    expect(placeReward(1000, 9)).toBe(300);
  });

  it('Startplätze liegen hinter dem Start auf der rechten Spur Richtung erstem Checkpoint', () => {
    const s = intersectionCenter(0, 0), f = intersectionCenter(3, 0); // erster Checkpoint im Osten
    const slots = gridSlots(s, f, () => true);
    expect(slots).toHaveLength(2);
    for (const p of slots) { expect(p.x).toBeLessThan(s.x); expect(p.z).toBeCloseTo(s.z + 3.5, 5); expect(p.heading).toBeCloseTo(Math.PI / 2, 5); }
    // Richtung Osten blockiert: nächstbeste Richtung
    expect(gridSlots(s, f, (x) => x > s.x).length).toBe(2);
  });

  it('Gegner warten den Countdown ab, fahren alle Checkpoints ab und bekommen Zielplätze', () => {
    const vehicles: Vehicle[] = [];
    const race = new StreetRace(new THREE.Scene(), vehicles);
    const s = intersectionCenter(0, 0);
    const cps = [intersectionCenter(2, 0), intersectionCenter(2, 2), intersectionCenter(4, 2)];
    race.start(s, cps, null);
    expect(race.rivals).toHaveLength(2);
    expect(vehicles).toHaveLength(2);
    const p0 = vehicles.map((v) => [v.x, v.z]);
    for (let t = 0; t < RACE_COUNTDOWN - 0.1; t += 0.05) race.update(0.05, null);
    vehicles.forEach((v, k) => expect(Math.hypot(v.x - p0[k][0], v.z - p0[k][1])).toBeLessThan(0.5));
    const places: number[] = [];
    let time = 0;
    for (; time < 120 && places.length < 2; time += 0.05) for (const r of race.update(0.05, null)) places.push(r.place!);
    expect(places).toEqual([1, 2]);
    expect(time).toBeLessThan(60); // rund 370 m Strecke
    expect(race.finish()).toBe(3); // Spieler danach: Dritter
    expect(race.place(0, 500)).toBe(3);
    race.end();
    expect(vehicles.every((v) => v.disposable && !v.aiControlled)).toBe(true);
    expect(race.active).toBe(false);
  });

  it('Wüstenrennen: Gegner fahren direkt durchs Gelände und kommen ins Ziel', () => {
    const vehicles: Vehicle[] = [];
    const race = new StreetRace(new THREE.Scene(), vehicles);
    const s = { x: 2000, z: 100 };
    const cps = [{ x: 2250, z: 150 }, { x: 2480, z: 320 }, { x: 2700, z: 300 }];
    race.start(s, cps, null, true);
    expect(race.offroad).toBe(true);
    expect(race.rivals).toHaveLength(2);
    const places: number[] = [];
    let time = 0;
    for (; time < 150 && places.length < 2; time += 0.05) for (const r of race.update(0.05, null)) places.push(r.place!);
    expect(places).toEqual([1, 2]);
    expect(time).toBeLessThan(90); // rund 750 m ohne Straßen
    race.end();
    expect(race.offroad).toBe(false);
  });

  it('übernommener oder zerstörter Gegner scheidet aus', () => {
    const vehicles: Vehicle[] = [];
    const race = new StreetRace(new THREE.Scene(), vehicles);
    race.start(intersectionCenter(0, 0), [intersectionCenter(2, 0)], null);
    expect(race.release(vehicles[0])).toBe(true);
    vehicles[1].wrecked = true;
    race.countdown = 0;
    race.update(0.05, null);
    expect(race.rivals.every((r) => r.out)).toBe(true);
    expect(race.place(0, 999)).toBe(1);
  });
});
