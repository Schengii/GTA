import { describe, expect, it } from 'vitest';
import { ENTER_REACH, boardingTargets, bodyDistance, tooFarText, type BoardCar } from './boarding';

const car = (name: string, length: number, width: number, o: Partial<BoardCar> = {}): BoardCar =>
  ({ x: 0, z: 0, heading: 0, speed: 0, wrecked: false, spec: { name, length, width }, ...o });

describe('Einsteigen', () => {
  it('misst vom Fahrzeugrand, nicht von der Mitte', () => {
    const sedan = car('Limousine', 4.4, 1.85);
    expect(bodyDistance(sedan, 0, 0)).toBe(0);
    expect(bodyDistance(sedan, 2, 0)).toBeCloseTo(2 - 0.925); // seitlich (heading 0: quer = x)
    expect(bodyDistance(sedan, 0, 4)).toBeCloseTo(4 - 2.2); // vorn
    const turned = car('Limousine', 4.4, 1.85, { heading: Math.PI / 2 }); // fährt Richtung +x
    expect(bodyDistance(turned, 4, 0)).toBeCloseTo(4 - 2.2);
  });

  it('ein langer Bus ist auch an Bug und Heck erreichbar, nicht nur in der Mitte', () => {
    const bus = car('Linienbus', 10, 2.6);
    expect(boardingTargets([bus], 2.4, 4.5).near).toBe(bus); // an der Seite nahe dem Heck
    expect(boardingTargets([bus], 0, 6.5).near).toBe(bus); // vor der Front
  });

  it('nimmt den nächsten, überspringt Wracks, schnelle und ausgeschlossene Wagen', () => {
    const a = car('A', 4.4, 1.85, { x: 0 }), b = car('B', 4.4, 1.85, { x: 3 }), wreck = car('W', 4.4, 1.85, { x: 1.2, wrecked: true });
    expect(boardingTargets([a, b, wreck], 2.2, 0).near).toBe(b);
    expect(boardingTargets([car('F', 4.4, 1.85, { speed: 12 })], 1.5, 0).near).toBeNull();
    expect(boardingTargets([a], 1.5, 0, (c) => c === a).near).toBeNull();
  });

  it('meldet einen Wagen in der Nähe, wenn keiner erreichbar ist', () => {
    const taxi = car('Taxi', 4.4, 1.85);
    const t = boardingTargets([taxi], 11, 0);
    expect(t.near).toBeNull();
    expect(t.close).toBe(taxi);
    expect(tooFarText(taxi, t.closeD)).toMatch(/Taxi.*\d+ m/);
    expect(boardingTargets([taxi], 0.925 + ENTER_REACH - 0.2, 0).close).toBeNull(); // in Reichweite: kein Hinweis
    expect(boardingTargets([taxi], 40, 0).close).toBeNull(); // zu weit für den Hinweis
  });
});
