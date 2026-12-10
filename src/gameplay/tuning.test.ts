import { describe, expect, it } from 'vitest';
import { TUNE_MAX, baseKey, decodeVehicle, emptyTune, encodeVehicle, tuneCost, tunedStats } from './tuning';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { parseSave, serializeSave } from './save';
import { SHOPS } from './shops';
import { buy } from './shopBuy';
import { PlayerStats } from './health';
import { parkVehicle, emptyHome, parseHome } from './home';

describe('Fahrzeug-Tuning', () => {
  it('Schlüssel mit Anhang: ungetunt bleibt der Schlüssel, getunt wird ein- und ausgelesen', () => {
    expect(encodeVehicle('sport', emptyTune())).toBe('sport');
    const k = encodeVehicle('sport', { engine: 2, armor: 0, tires: 1 });
    expect(k).toBe('sport:2:0:1');
    expect(baseKey(k)).toBe('sport');
    expect(decodeVehicle(k)).toEqual({ key: 'sport', tune: { engine: 2, armor: 0, tires: 1 } });
    expect(decodeVehicle('sport:9:x:-1').tune).toEqual({ engine: 3, armor: 0, tires: 0 });
  });
  it('Stufen machen schneller, griffiger und robuster; Preise steigen', () => {
    const base = { maxSpeed: 40, accel: 10, grip: 5, brake: 20, tough: 1 };
    const t = tunedStats(base, { engine: TUNE_MAX, armor: TUNE_MAX, tires: TUNE_MAX });
    expect(t.maxSpeed).toBeGreaterThan(base.maxSpeed);
    expect(t.accel).toBeGreaterThan(base.accel);
    expect(t.grip).toBeGreaterThan(base.grip);
    expect(t.brake).toBeGreaterThan(base.brake);
    expect(t.tough).toBeLessThan(base.tough);
    expect(tuneCost('engine', 1)).toBeGreaterThan(tuneCost('engine', 0));
  });
  it('setTune ändert nur die eigene Spezifikation, nicht die geteilte', () => {
    const shared = VEHICLE_SPECS.sport;
    const before = shared.maxSpeed;
    const own = { ...shared };
    const v = new Vehicle(own, 0, 0, 0);
    v.setTune({ engine: 2, armor: 1, tires: 0 });
    expect(own.maxSpeed).toBeGreaterThan(before);
    expect(shared.maxSpeed).toBe(before);
    v.setTune(emptyTune()); // zurücksetzen geht auch
    expect(own.maxSpeed).toBeCloseTo(before);
  });
  it('Spielstand und Garage übernehmen getunte Schlüssel, ungültige fliegen raus', () => {
    const raw = serializeSave({ money: 1, health: 100, timeOfDay: 0.5, missionsCompleted: 0, x: 0, z: 0, story: 0, armor: 0, rapid: false, side: 0, owned: ['sport:2:0:1', 'muscle', 'raketenwerfer', 'sport:x'], earned: 0 });
    expect(parseSave(raw)!.owned).toEqual(['sport:2:0:1', 'muscle']);
    const h = emptyHome();
    expect(parkVehicle(h, 'home', 'sport:1:1:1').ok).toBe(true);
    expect(parseHome(JSON.parse(JSON.stringify(h))).stash.home.garage).toEqual(['sport:1:1:1']);
    expect(parkVehicle(h, 'home', 'panzer:1:1:1').ok).toBe(false);
  });
  it('Werkstatt: Tuning-Artikel gehen über den Kauf-Callback, Preis wird dort verlangt', () => {
    expect(SHOPS.garage.items.length).toBe(5);
    const s = new PlayerStats();
    s.money = 0;
    const calls: string[] = [];
    const ctx = { stats: s, repair: () => 'none' as const, recolor: () => false, tune: (k: string) => { calls.push(k); return { ok: true, msg: 'ok' }; } };
    expect(buy('garage', 2, ctx).ok).toBe(true); // Geld prüft der Callback, nicht der statische Preis
    expect(buy('garage', 4, ctx).ok).toBe(true);
    expect(calls).toEqual(['engine', 'tires']);
  });
});

import { homeDecor } from '../world/interior';
describe('Wohnungs-Einrichtung', () => {
  it('jede Stufe stellt mehr Schmuck in den Raum', () => {
    const n = [0, 1, 2, 3].map((l) => homeDecor(l).children.length);
    expect(n[0]).toBe(0);
    expect(n[1]).toBeGreaterThan(n[0]);
    expect(n[2]).toBeGreaterThan(n[1]);
    expect(n[3]).toBeGreaterThan(n[2]);
  });
});

import { FLEET, FLEET_KINDS, MAX_FLEET, parseFleet } from './fleet';
describe('Fuhrpark (Flugzeuge und Boote)', () => {
  it('Hangar verkauft jede Art zum Flottenpreis, Kauf läuft über den Callback', () => {
    expect(SHOPS.hangar.items.length).toBe(1 + FLEET_KINDS.length);
    FLEET_KINDS.forEach((k, i) => expect(SHOPS.hangar.items[i + 1].price).toBe(FLEET[k].price));
    const got: string[] = [];
    const s = new PlayerStats();
    s.money = 0;
    const ctx = { stats: s, repair: () => 'none' as const, recolor: () => false, buyFleet: (k: string) => { got.push(k); return { ok: true, msg: 'ok' }; } };
    expect(buy('hangar', 3, ctx).ok).toBe(true);
    expect(got).toEqual(['heli']);
  });
  it('parseFleet liest streng, kappt bei MAX_FLEET und verwirft Ungültiges', () => {
    const good = { kind: 'boat', x: 10, z: -20, heading: 1.5 };
    expect(parseFleet([good, { kind: 'raumschiff', x: 1, z: 1, heading: 0 }, { kind: 'jet', x: NaN, z: 1, heading: 0 }, null, 5])).toEqual([good]);
    expect(parseFleet(Array(10).fill(good)).length).toBe(MAX_FLEET);
    expect(parseFleet('x')).toEqual([]);
    const raw = serializeSave({ money: 1, health: 100, timeOfDay: 0.5, missionsCompleted: 0, x: 0, z: 0, story: 0, armor: 0, rapid: false, side: 0, owned: [], earned: 0, fleet: [good] });
    expect(parseSave(raw)!.fleet).toEqual([good]);
  });
});
