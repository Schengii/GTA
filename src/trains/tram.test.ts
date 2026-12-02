import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TramSystem, TRAM_STOP_SIDE } from './tram';
import { tramPoint, TRAM_STOPS } from '../world/tramRoute';

/** Bis eine Bahn am Halt steht (Türen offen) simulieren. */
function untilStop(sys: TramSystem) {
  let time = 0;
  for (let i = 0; i < 20000; i++) {
    time += 0.05;
    sys.update(0.05, { time, blockers: [], night: 0 });
    const t = sys.trams.find((x) => x.dwell > 2);
    if (t) return t;
  }
  throw new Error('keine Bahn hat gehalten');
}

describe('Straßenbahn: Mitfahren', () => {
  it('Haltestelle liegt am Gehweg neben dem Gleis, dort kann man einsteigen', () => {
    const sys = new TramSystem(new THREE.Scene());
    const t = untilStop(sys);
    const sp = sys.stopSpot(t), p = tramPoint(TRAM_STOPS[t.nextStop].s);
    expect(Math.hypot(sp.x - p.x, sp.z - p.z)).toBeCloseTo(TRAM_STOP_SIDE, 3);
    const car = sys.boardable(sp.x, sp.z);
    expect(car?.tram).toBe(t);
    expect(sys.atStop(car!)).toBe(true);
    // weit weg von jeder Haltestelle und Bahn: nichts
    expect(sys.boardable(sp.x + 200, sp.z + 200)).toBeNull();
  });

  it('Spieler zu Fuß: seitlich nur weggeschoben, von der fahrenden Front erfasst', () => {
    const sys = new TramSystem(new THREE.Scene());
    const t = sys.trams[0], front = t.cars[0], mid = t.cars[1];
    t.speed = 8; mid.speed = 8; front.speed = 8;
    const s = Math.sin(mid.heading), c = Math.cos(mid.heading);
    // neben dem Mittelteil, knapp im Wagenkasten
    const side = { x: mid.x + c * 1.2, z: mid.z - s * 1.2 };
    let hit: boolean | null = null;
    sys.collide([], side, (h) => { hit = h; });
    expect(hit).toBe(false);
    expect(Math.hypot(side.x - mid.x, side.z - mid.z)).toBeCloseTo(1.5, 2);
    // dieselbe Stelle noch einmal: liegt jetzt auf der Grenze, kein erneuter Kontakt
    hit = null; sys.collide([], side, (h) => { hit = h; });
    expect(hit).toBeNull();
    // an der Front des vorderen Wagenteils
    const fs = Math.sin(front.heading), fc = Math.cos(front.heading);
    const ahead = { x: front.x + fs * (front.spec.length / 2 - 0.5), z: front.z + fc * (front.spec.length / 2 - 0.5) };
    sys.collide([], ahead, (h) => { hit = h; });
    expect(hit).toBe(true);
  });

  it('fahrende Bahn nimmt niemanden mit', () => {
    const sys = new TramSystem(new THREE.Scene());
    const t = untilStop(sys);
    let time = 0;
    while (t.dwell > 0) { time += 0.05; sys.update(0.05, { time, blockers: [], night: 0 }); }
    for (let i = 0; i < 100; i++) { time += 0.05; sys.update(0.05, { time, blockers: [], night: 0 }); }
    const c = t.cars[1];
    if (t.dwell <= 1) expect(sys.boardable(c.x, c.z)?.tram).not.toBe(t);
  });
});
