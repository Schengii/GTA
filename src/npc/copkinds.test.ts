import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TANK_CITY_DELAY, copKindFor, tankAllowed } from './police';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';

describe('Polizeifahrzeuge nach Fahndungsstufe', () => {
  it('bis 3 Sterne nur Streifenwagen', () => {
    for (const s of [1, 2, 3]) expect(copKindFor(s, 0, 0)).toBe('car');
  });
  it('4 Sterne: zwei gepanzerte SUVs, dann Streifenwagen, kein Panzer', () => {
    expect(copKindFor(4, 0, 0)).toBe('armored');
    expect(copKindFor(4, 1, 0)).toBe('armored');
    expect(copKindFor(4, 2, 0)).toBe('car');
  });
  it('5 Sterne: erst ein Panzer, dann drei SUVs', () => {
    expect(copKindFor(5, 0, 0)).toBe('tank');
    expect(copKindFor(5, 0, 1)).toBe('armored');
    expect(copKindFor(5, 3, 1)).toBe('car');
  });
});

describe('Neue Fahrzeuge', () => {
  it('lassen sich bauen und unterscheiden sich in Maßen oder Form', () => {
    const keys = ['muscle', 'cabrio', 'limo', 'truck', 'firetruck', 'camper'] as const;
    const sizes = new Set<string>();
    for (const k of keys) {
      const v = new Vehicle(VEHICLE_SPECS[k], 0, 0, 0);
      let tris = 0; v.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
      expect(tris).toBeGreaterThan(12 * 12); // mindestens zwölf Kästen Karosserie, auch wenn sie zu wenigen Meshes verschmolzen sind
      sizes.add(`${VEHICLE_SPECS[k].length}x${VEHICLE_SPECS[k].width}`);
    }
    expect(sizes.size).toBe(keys.length);
  });
  it('Panzerung (tough) verringert Schaden', () => {
    const a = new Vehicle({ ...VEHICLE_SPECS.suv, tough: 0.3 }, 0, 0, 0), b = new Vehicle(VEHICLE_SPECS.suv, 0, 0, 0);
    a.damage(50); b.damage(50);
    expect(a.hp).toBeGreaterThan(b.hp);
  });
  it('Panzer-Karosserie hat Wanne, Turm mit Mündung und Blaulicht nur bei der Armee', () => {
    const t = new Vehicle({ ...VEHICLE_SPECS.tank, beacon: true }, 0, 0, 0);
    expect(t.beacon).not.toBeNull();
    expect(t.turret).not.toBeNull();
    expect(t.muzzle).not.toBeNull();
    let meshes = 0;
    t.group.traverse((o) => { if ((o as { isMesh?: boolean }).isMesh) meshes++; });
    expect(meshes).toBeLessThanOrEqual(8); // detailliert, aber wenige Zeichenaufrufe
    const own = new Vehicle(VEHICLE_SPECS.tank, 0, 0, 0);
    expect(own.beacon).toBeNull();
  });
});

describe('Nagelband', () => {
  it('platte Reifen bremsen das Fahrzeug auf etwa die halbe Höchstgeschwindigkeit', () => {
    const a = new Vehicle(VEHICLE_SPECS.sport, 0, 0, 0), b = new Vehicle(VEHICLE_SPECS.sport, 0, 0, 0);
    b.flat = 12;
    for (let i = 0; i < 200; i++) { a.update(0.05, { throttle: 1, steer: 0, handbrake: false }, null); b.update(0.05, { throttle: 1, steer: 0, handbrake: false }, null); }
    expect(b.speed).toBeLessThan(a.speed * 0.7);
  });
});

describe('Panzer in der Stadt', () => {
  it('rückt im Umland sofort aus, in der Stadt erst nach TANK_CITY_DELAY', () => {
    expect(tankAllowed(false, 0)).toBe(true);
    expect(tankAllowed(true, 0)).toBe(false);
    expect(tankAllowed(true, TANK_CITY_DELAY - 1)).toBe(false);
    expect(tankAllowed(true, TANK_CITY_DELAY)).toBe(true);
  });
  it('ohne Freigabe kommen bei 5 Sternen gepanzerte SUVs statt Panzer', () => {
    expect(copKindFor(5, 0, 0, false)).toBe('armored');
    expect(copKindFor(5, 3, 0, false)).toBe('car');
  });
});
