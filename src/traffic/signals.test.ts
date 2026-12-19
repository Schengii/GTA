import { afterEach, describe, expect, it, vi } from 'vitest';
import { CYCLE, signalState } from './signals';
import { TrafficAI, intersectionCenter, laneOffset } from './trafficAI';
import { junctionPath } from './lanePath';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { BLOCK, CELL, ROAD, generateChunk, isOnBlock } from '../world/city';

describe('Ampelphasen', () => {
  it('beide Achsen sind nie gleichzeitig grün oder gelb', () => {
    for (let t = 0; t < CYCLE * 2; t += 0.25) {
      const x = signalState(t, 'x'), z = signalState(t, 'z');
      expect(x === 'red' || z === 'red').toBe(true);
    }
  });

  it('jede Achse durchläuft grün, gelb, rot und hat Rot-Rot-Pausen', () => {
    const seen = new Set<string>();
    let bothRed = false;
    for (let t = 0; t < CYCLE; t += 0.25) {
      seen.add(signalState(t, 'z'));
      if (signalState(t, 'x') === 'red' && signalState(t, 'z') === 'red') bothRed = true;
    }
    expect([...seen].sort()).toEqual(['green', 'red', 'yellow']);
    expect(bothRed).toBe(true);
  });

  it('wiederholt sich periodisch', () => {
    expect(signalState(3, 'z')).toBe(signalState(3 + CYCLE, 'z'));
    expect(signalState(-5, 'x')).toBe(signalState(CYCLE - 5, 'x'));
  });
});

afterEach(() => vi.restoreAllMocks());

describe('KI an Ampeln', () => {
  const setup = () => {
    const c = intersectionCenter(0, 0);
    const d = { dx: 0, dz: 1 };
    const o = laneOffset(d);
    const v = new Vehicle(VEHICLE_SPECS.sedan, c.x + o.x, c.z - 100, 0);
    vi.spyOn(Math, 'random').mockReturnValue(0.1); // immer geradeaus
    const ai = new TrafficAI(v, c, d, 14);
    return { c, v, ai };
  };

  it('hält bei Rot vor der Kreuzung an', () => {
    const { c, v, ai } = setup();
    const redForZ = 20; // z-Achse: rot
    expect(signalState(redForZ, 'z')).toBe('red');
    for (let i = 0; i < 14 * 30; i++) ai.step(1 / 30, null, [], [], redForZ);
    expect(v.speed).toBeLessThan(0.5);
    expect(v.z).toBeLessThan(c.z - 8); // noch vor der Kreuzung
    expect(v.z).toBeGreaterThan(c.z - 13); // aber nah an der Haltelinie
  });

  it('ein LKW, der den Wegpunkt an der Haltelinie weit verfehlt, dreht nicht im Kreis', () => {
    const { c } = setup();
    const d = { dx: 0, dz: 1 }, o = laneOffset(d);
    const v = new Vehicle(VEHICLE_SPECS.truck, c.x + o.x + 6.4, c.z - 16.2, 0.23); // nach dem Ausweichen: neben der Spur, schräg zu ihr
    const ai = new TrafficAI(v, c, d, 14);
    Object.assign(ai, { d2: { dx: 1, dz: 0 }, queue: junctionPath(c, d, { dx: 1, dz: 0 }, 3.5, 3.5, v.spec.width, v.spec.length) }); // will links abbiegen
    let away = 0;
    for (let i = 0; i < 12 * 30; i++) { ai.step(1 / 30, null, [], [], 2); away = Math.min(away, v.heading); }
    expect(away).toBeGreaterThan(-1.2); // dreht nicht rechts herum vom Ziel weg
    expect(Math.hypot(v.x - c.x, v.z - c.z)).toBeGreaterThan(20); // ist weitergefahren
  });

  it('fährt bei Grün durch', () => {
    const { c, v, ai } = setup();
    const greenForZ = 2;
    expect(signalState(greenForZ, 'z')).toBe('green');
    // 30 s: genug Zeit auch für zufälliges, langsames Abbiegen
    for (let i = 0; i < 30 * 30; i++) ai.step(1 / 30, null, [], [], greenForZ);
    expect(Math.hypot(v.x - c.x, v.z - c.z)).toBeGreaterThan(8); // Kreuzung verlassen
    expect(v.z).toBeGreaterThan(c.z - 6); // und tatsächlich hindurchgefahren (nicht vor der Haltelinie)
  });

  it('fährt an, sobald die Ampel grün wird', () => {
    const { c, v, ai } = setup();
    for (let i = 0; i < 14 * 30; i++) ai.step(1 / 30, null, [], [], 20);
    expect(v.speed).toBeLessThan(0.5);
    for (let i = 0; i < 15 * 30; i++) ai.step(1 / 30, null, [], [], 2);
    expect(v.z).toBeGreaterThan(c.z - 8); // hat die Haltelinie überquert
  });
});

describe('Stadtobjekte', () => {
  it('Ampelmasten stehen auf Gehwegen, nicht auf der Fahrbahn', () => {
    for (const s of generateChunk(0, 0).signals) {
      expect(isOnBlock(s.x, s.z)).toBe(true);
    }
  });

  it('jede Hauptkreuzung hat vier Ampelmasten (Chunk 2,1: eine Kreuzung zweier Hauptstraßen)', () => {
    expect(generateChunk(2, 1).signals.length).toBe(4);
  });

  it('Markisen ragen auf den Gehweg, nicht auf die Fahrbahn', () => {
    for (const cx of [0, 1, -1]) {
      for (const a of generateChunk(cx, 0).awnings) {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          expect(isOnBlock(a.x + (sx * a.w) / 2 * 0.99, a.z + (sz * a.d) / 2 * 0.99)).toBe(true);
        }
      }
    }
  });

  it('Stufentürme liegen innerhalb des Gebäudegrundrisses', () => {
    // ein Stadt-Chunk mit Stufentürmen (die Stadt ist kleiner geworden, feste Indizes taugen nicht)
    let ch = generateChunk(0, 0);
    for (let cx = -2; cx <= 2 && !ch.towers.length; cx++) for (let cz = -2; cz <= 2 && !ch.towers.length; cz++) ch = generateChunk(cx, cz);
    expect(ch.towers.length).toBeGreaterThan(0);
    for (const t of ch.towers) {
      // Rücksprünge und Dachabschlüsse (world/crowns.ts) sitzen weiter oben und teils außermittig; das schwebende Dach kragt leicht aus
      const b = ch.buildings.find((b) => Math.abs(b.x - t.x) + t.w / 2 <= b.w / 2 + 0.5 && Math.abs(b.z - t.z) + t.d / 2 <= b.d / 2 + 0.5)!;
      expect(b).toBeDefined();
      expect(t.y).toBeGreaterThan(0.25 + b.h - 0.01);
    }
  });

  it('Konstanten passen zusammen', () => {
    expect(CELL).toBe(BLOCK + ROAD);
  });
});
