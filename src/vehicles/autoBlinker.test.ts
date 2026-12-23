import { describe, expect, it } from 'vitest';
import { AutoBlinker, routeTurn, type Side } from './autoBlinker';
import { VEHICLE_SPECS, Vehicle } from './vehicle';

const run = (b: AutoBlinker, seconds: number, steer: number, speed: number, route: Side = 0) => {
  const seen = new Set<Side>();
  for (let t = 0; t < seconds; t += 0.02) seen.add(b.update(0.02, { steer, speed, route }));
  return seen;
};

describe('Blinker am eigenen Wagen', () => {
  it('blinkt beim Einlenken zur richtigen Seite und geht nach dem Abbiegen aus', () => {
    for (const [steer, side] of [[0.9, -1], [-0.9, 1]] as const) {
      const b = new AutoBlinker();
      run(b, 0.3, steer, 8);
      expect(b.side).toBe(side);
      run(b, 1.5, steer, 8);
      expect(b.side).toBe(side);
      run(b, 0.3, 0, 8);
      expect(b.side, 'kurzer Nachlauf').toBe(side);
      run(b, 0.6, 0, 8);
      expect(b.side).toBe(0);
    }
  });
  it('bleibt aus bei kleinen Korrekturen, in voller Fahrt und beim Zurücksetzen', () => {
    expect([...run(new AutoBlinker(), 3, 0.2, 10)]).toEqual([0]);
    expect([...run(new AutoBlinker(), 0.1, 1, 10)]).toEqual([0]);
    expect([...run(new AutoBlinker(), 3, 1, 28)]).toEqual([0]);
    expect([...run(new AutoBlinker(), 3, 1, -4)]).toEqual([0]);
  });
  it('blinkt schon im Stand, wenn eingelenkt wird', () => {
    const b = new AutoBlinker();
    run(b, 0.6, -1, 0);
    expect(b.side).toBe(1);
  });
  it('kurzes Gegenlenken am Kurvenende schaltet nicht auf die andere Seite', () => {
    const b = new AutoBlinker();
    run(b, 1.5, 1, 8);
    expect(run(b, 0.3, -0.6, 8).has(1)).toBe(false);
  });
  it('blinkt vor einer Abzweigung der Route, ohne dass gelenkt wird', () => {
    const b = new AutoBlinker();
    run(b, 0.1, 0, 14, 1);
    expect(b.side).toBe(1);
    run(b, 2, 0, 14, 0);
    expect(b.side).toBe(0);
  });
  it('die Lampe leuchtet sofort und auf der Seite, zu der der Wagen lenkt', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    const b = new AutoBlinker();
    for (let k = 0; k < 40; k++) { v.update(0.02, { throttle: 1, steer: 1, handbrake: false }, null); b.update(0.02, { steer: v.steer, speed: v.speed, route: 0 }); }
    v.setIndicator(b.side, 0);
    const lamps = v.blinkLamps();
    expect(lamps.length).toBeGreaterThan(0);
    // links heißt: der Wagen dreht sich dorthin, wo auch die leuchtenden Lampen sitzen
    expect(Math.sign(lamps[0].x)).toBe(Math.sign(v.heading));
  });
});

describe('Abzweigung auf der Route', () => {
  const north = Math.PI; // Fahrt nach -z
  it('erkennt links, rechts, geradeaus und die Entfernung', () => {
    const path = (dx: number, dz: number, far = 20) => [{ x: 2, z: 0 }, { x: 0, z: -far }, { x: dx, z: -far + dz }];
    expect(routeTurn(path(60, 0), 2, 0, north)).toBe(1); // Osten liegt bei Fahrt nach Norden rechts
    expect(routeTurn(path(-60, 0), 2, 0, north)).toBe(-1);
    expect(routeTurn(path(0, -60), 2, 0, north)).toBe(0);
    expect(routeTurn(path(60, 0, 80), 2, 0, north)).toBe(0);
    expect(routeTurn(path(0, 60), 2, 0, north)).toBe(0); // Wenden
    expect(routeTurn(null, 0, 0, 0)).toBe(0);
  });
  it('findet auch die zweite Ecke und lässt das kurze Stück zum Ziel aus', () => {
    expect(routeTurn([{ x: 0, z: 0 }, { x: 0, z: -8 }, { x: 0, z: -24 }, { x: 60, z: -24 }], 0, 0, north)).toBe(1);
    expect(routeTurn([{ x: 0, z: 0 }, { x: 0, z: -8 }, { x: 5, z: -8 }], 0, 0, north)).toBe(0);
  });
});
