import { describe, expect, it } from 'vitest';
import { Way, WayFlag } from './mapFormat';
import { FELDER, Raeumkarte, Raeumstand, WEITE, stufe, winterGriff } from './raeumkarte';
import { fegezeit } from './winterdienst';

const weg = (cls: number, flags = 0) => ({ cls, flags });
/** Zwei Straßen: Hauptstraße längs z bei x = 0, Wohnstraße quer bei z = 50. */
const graph = () => ({ ways: [{ ...weg(Way.haupt), w: 80 }, { ...weg(Way.wohn), w: 60 }], edges: [{ way: 0, len: 400, pts: new Float32Array([0, -200, 0, 200]) }, { way: 1, len: 200, pts: new Float32Array([10, 50, 210, 50]) }], near: () => [0, 1] }) as never;

describe('Dringlichkeit im Winterdienst', () => {
  it('Hauptstraßen und steile Sammelstraßen zuerst, Wohnstraßen zuletzt', () => {
    expect(stufe(weg(Way.haupt), 0)).toBe(1); expect(stufe(weg(Way.sammel), 0)).toBe(2); expect(stufe(weg(Way.sammel), 0.08)).toBe(1); expect(stufe(weg(Way.wohn), 0)).toBe(3); expect(stufe(weg(Way.wohn), 0.08)).toBe(2); expect(stufe(weg(Way.wohn, WayFlag.bus), 0)).toBe(2);
  });
  it('hält bei Schneefall nur Stufe 1 und arbeitet danach der Reihe nach', () => {
    const s = new Raeumstand(); for (let i = 0; i < 200; i++) s.update(1, 0.8); expect(s.k[0]).toBeGreaterThan(0.5); expect(s.k[1]).toBe(0); expect(s.k[2]).toBe(0);
    for (let i = 0; i < 40; i++) s.update(1, 0); expect(s.k[0]).toBe(1); expect(s.k[1]).toBeLessThan(0.5); expect(s.k[2]).toBe(0); for (let i = 0; i < 500; i++) s.update(1, 0); expect(s.k[1]).toBe(1); expect(s.k[2]).toBeCloseTo(0.6, 2);
  });
});

describe('Räumkarte', () => {
  it('unterscheidet Haupt- und Wohnstraße, das Räumfahrzeug macht auch die Wohnstraße frei, Schneefall deckt sie wieder zu', () => {
    const k = new Raeumkarte(graph(), () => 50); k.update(0.25, 0, 0, [1, 0.5, 0], 0); expect(k.frei(0, 20)).toBe(1); expect(k.frei(100, 50)).toBe(0); expect(k.frei(1e5, 0)).toBe(0.7);
    k.raeume(60, 50, 120, 50); k.update(0.25, 0, 0, [1, 0.5, 0], 0); expect(k.frei(100, 50)).toBe(1); expect(k.frei(180, 50)).toBe(0);
    k.update(0.25, 150, 0, [1, 0.5, 0], 0); expect(k.frei(100, 50), 'nach dem Mitwandern').toBe(1); expect(k.frei(180, 50)).toBe(0); for (let i = 0; i < 400; i++) k.update(0.25, 150, 0, [1, 0.5, 0], 1); expect(k.frei(100, 50)).toBe(0);
  });
  it('reicht rund 480 m weit', () => { expect(FELDER * WEITE).toBe(960); });
});

describe('Winter auf der Straße', () => {
  it('geräumt fährt es sich fast wie sonst, verschneit rutschig', () => { expect(winterGriff(0, 0.5, 1)).toBeGreaterThan(0.95); expect(winterGriff(0, 1, 0)).toBeLessThan(0.75); expect(winterGriff(1, 1, 0)).toBe(0.4); expect(winterGriff(0.5, 0.5, 1)).toBeGreaterThan(winterGriff(0.5, 0.5, 0)); });
  it('Anlieger fegen ab sieben, sonntags ab neun, nicht bei Schneefall', () => { expect(fegezeit(7.5, 1, 0)).toBe(true); expect(fegezeit(6, 1, 0)).toBe(false); expect(fegezeit(7.5, 6, 0)).toBe(false); expect(fegezeit(9.5, 6, 0)).toBe(true); expect(fegezeit(7.5, 1, 0.6)).toBe(false); });
});
