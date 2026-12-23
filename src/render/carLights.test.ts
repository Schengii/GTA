import { describe, expect, it } from 'vitest';
import { LIGHT_REACH, MAX_LIT, placeCarLights, type LitCar } from './carLights';

const car = (x: number, z: number, o: Partial<LitCar> = {}): LitCar => ({
  x, z, heading: 0, aiControlled: true, wrecked: false, airborne: false, braking: false,
  spec: { length: 4.4, width: 1.85 }, group: { position: { y: 0 } }, ...o,
});

describe('Licht der KI-Fahrzeuge', () => {
  it('ist tagsüber aus', () => {
    expect(placeCarLights([car(0, 0)], null, 0, 0, 0, 0)).toEqual([]);
    expect(placeCarLights([car(0, 0)], null, 0.15, 0, 0, 0)).toEqual([]);
  });

  it('setzt nachts Scheinwerferfleck vor und roten Schein hinter den Wagen', () => {
    const [head, tail] = placeCarLights([car(10, 20)], null, 1, 0, 0, 0);
    expect(head.z).toBeGreaterThan(20); // Fahrtrichtung +z
    expect(head.heading).toBe(0);
    expect(head.l).toBeGreaterThan(8);
    expect(tail.z).toBeLessThan(20);
    expect(tail.heading).toBeCloseTo(Math.PI);
    expect(tail.r).toBeGreaterThan(tail.g * 5); // rot
    expect(head.g).toBeGreaterThan(head.r * 0.8); // warmweiß
  });

  it('lässt geparkte Autos, Wracks, Boote und den Wagen des Spielers dunkel', () => {
    const mine = car(0, 5);
    const cars = [car(0, 0, { aiControlled: false }), car(0, 10, { wrecked: true }), car(0, 15, { spec: { length: 7, width: 2.4, kind: 'boat' } }), mine];
    expect(placeCarLights(cars, mine, 1, 0, 0, 0)).toEqual([]);
  });

  it('Wagen des Spielers: je heilem Scheinwerfer ein Streifen an dessen Stelle', () => {
    const lamps = [{ x: 0.7, y: 0.65, z: 2.1 }, { x: -0.7, y: 0.65, z: 2.1 }], mine = car(10, 20, { headLamps: () => lamps });
    const both = placeCarLights([mine], mine, 1, 0, 0, 0);
    expect(both.map((l) => Math.sign(l.x - 10))).toEqual([1, -1]);
    expect(both.every((l) => l.z > 22 && l.r > l.b)).toBe(true);
    expect(placeCarLights([mine], car(10, 20, { headLamps: () => lamps.slice(1) }), 1, 0, 0, 0).filter((l) => l.l > 15)).toHaveLength(1);
    expect(placeCarLights([mine], mine, 0, 0, 0, 0)).toEqual([]);
  });

  it('Blinker werfen nachts gelben Schein zur Seite, auch am Wagen des Spielers', () => {
    const c = car(0, 0, { aiControlled: false, blinkLamps: () => [{ x: 0.8, y: 0.6, z: 2 }, { x: 0.8, y: 0.6, z: -2 }] });
    const out = placeCarLights([c], c, 1, 0, 0, 0);
    expect(out).toHaveLength(2);
    expect(out.every((l) => l.x > 0 && l.heading > 0 && l.r > l.g && l.g > l.b * 5)).toBe(true);
    expect(placeCarLights([c], c, 0, 0, 0, 0)).toEqual([]);
  });

  it('Bremsen macht den Heckschein heller, Regen alles heller', () => {
    const [, tail] = placeCarLights([car(0, 0)], null, 1, 0, 0, 0);
    const [, braking] = placeCarLights([car(0, 0, { braking: true })], null, 1, 0, 0, 0);
    expect(braking.r).toBeGreaterThan(tail.r);
    const [wet] = placeCarLights([car(0, 0)], null, 1, 1, 0, 0);
    const [dry] = placeCarLights([car(0, 0)], null, 1, 0, 0, 0);
    expect(wet.r).toBeGreaterThan(dry.r);
  });

  it('nimmt nur die nächsten Wagen in Reichweite, höchstens MAX_LIT', () => {
    const many = Array.from({ length: MAX_LIT + 20 }, (_, i) => car(i * 2, 0));
    const out = placeCarLights([...many, car(LIGHT_REACH + 5, 0)], null, 1, 0, 0, 0);
    expect(out.length).toBe(MAX_LIT * 2);
    expect(Math.max(...out.map((l) => l.x))).toBeLessThan((MAX_LIT + 1) * 2 + 3); // die fernen fallen weg
  });

  it('blendet in der Dämmerung ein statt zu springen', () => {
    const [dusk] = placeCarLights([car(0, 0)], null, 0.2, 0, 0, 0);
    const [deep] = placeCarLights([car(0, 0)], null, 0.9, 0, 0, 0);
    expect(dusk.r).toBeGreaterThan(0);
    expect(dusk.r).toBeLessThan(deep.r);
  });
});
