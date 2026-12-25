import { describe, expect, it } from 'vitest';
import { carSellValue, muggingLoot, robberyLoot } from './shops';
import { VEHICLE_SPECS } from '../vehicles/vehicle';
import { fittingLook, parkedLook, townLook } from '../vehicles/parkedCars';
import { DECK_CAR, generateChunk } from '../world/city';
import { MissionManager } from './missions';

describe('Autoankauf und Überfälle', () => {
  it('Sportwagen bringt mehr als Limousine, Schaden senkt den Preis', () => {
    const sedan = carSellValue(VEHICLE_SPECS.sedan, 100), sport = carSellValue(VEHICLE_SPECS.sport, 100);
    expect(sport).toBeGreaterThan(sedan);
    expect(carSellValue(VEHICLE_SPECS.sedan, 20)).toBeLessThan(sedan);
    expect(carSellValue(VEHICLE_SPECS.sedan, 0)).toBeGreaterThanOrEqual(50);
    expect(carSellValue(VEHICLE_SPECS.bike, 100)).toBeLessThan(sedan);
  });
  it('Beute liegt in der Spanne der Geschäftsart', () => {
    for (const k of ['food', 'gun', 'garage', 'dealer'] as const) expect(robberyLoot(k, 1)).toBeGreaterThan(robberyLoot(k, 0));
    expect(robberyLoot('dealer', 0)).toBeGreaterThan(robberyLoot('food', 1));
    expect(muggingLoot(0)).toBeGreaterThanOrEqual(15);
    expect(muggingLoot(1)).toBeLessThanOrEqual(180);
  });
});

describe('Parkplätze', () => {
  it('es gibt Stellplätze mit eindeutiger Kennung, und das Modell eines Platzes ist stabil', { timeout: 30_000 }, () => { // erzeugt viele Chunks (49 Stück, allein rund 3 s; 121 brauchten 7 s und rissen unter Last das Zeitlimit)
    const ids = new Set<string>(); let total = 0;
    for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) for (const k of generateChunk(cx, cz).parking) { expect(ids.has(k.id)).toBe(false); ids.add(k.id); total++; expect(parkedLook(k.seed)).toEqual(parkedLook(k.seed)); }
    expect(total).toBeGreaterThan(10);
  });
  it('im Parkhaus stehen nur Autos, die nicht in die Rampe ragen', () => {
    for (let seed = 0; seed < 200; seed++) expect(fittingLook(seed, DECK_CAR).spec.length).toBeLessThanOrEqual(DECK_CAR);
    expect(fittingLook(7)).toEqual(parkedLook(7));
    let bunt = 0; for (let seed = 0; seed < 1000; seed++) { const l = townLook(seed, 5.2); expect(l.spec.length).toBeLessThanOrEqual(5.2); const r = l.color >> 16, g = (l.color >> 8) & 255, b = l.color & 255; if (Math.max(r, g, b) - Math.min(r, g, b) > 60) bunt++; }
    expect(bunt).toBeGreaterThan(50); expect(bunt).toBeLessThan(200); // Bonn: überwiegend Grau, Schwarz und Weiß
  });
  it('mindestens eine Werkstatt kauft Autos an', { timeout: 30_000 }, () => {
    let buys = 0, garages = 0;
    for (let cx = -6; cx <= 6; cx++) for (let cz = -4; cz <= 4; cz++) for (const s of generateChunk(cx, cz).shops) if (s.kind === 'garage') { garages++; if (s.buys) buys++; }
    expect(buys).toBeGreaterThan(0);
    expect(buys).toBeLessThanOrEqual(garages);
  });
});

describe('Missionen: Checkpoints', () => {
  it('remaining listet nur die laufende Mission ab dem aktuellen Ziel', () => {
    const m = new MissionManager(() => 0.5);
    expect(m.remaining).toEqual([]);
    m.offerNear(0, 0);
    m.update(0.1, m.offer.x, m.offer.z, true);
    expect(m.phase).toBe('active');
    const all = m.remaining.length;
    expect(all).toBeGreaterThan(0);
    expect(m.remaining[0]).toEqual(m.target);
  });
});

import { SHOPS } from './shops';
describe('Autoankauf lohnt nicht mehr als der Kauf', () => {
  it('jedes Fahrzeug bringt weniger als die Hälfte seines Autohauspreises ein', () => {
    const pairs: [keyof typeof VEHICLE_SPECS, string][] = [['bike', 'Motorrad'], ['taxi', 'Taxi'], ['sedan', 'Limousine'], ['sport', 'Sportwagen'], ['scooter', 'Roller'], ['hatch', 'Kleinwagen'], ['suv', 'Geländewagen'], ['pickup', 'Pickup']];
    for (const [k, label] of pairs) {
      const price = SHOPS.dealer.items.find((i) => i.label.startsWith(label))!.price;
      expect(carSellValue(VEHICLE_SPECS[k], 100)).toBeLessThan(price / 2);
    }
  });
});
