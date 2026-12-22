import { describe, it, expect } from 'vitest';
import { generateChunk, FUEL_LOTS, BANK_LOTS } from './city';

describe('Feste Grundstücke werden erzeugt', () => {
  it('alle Banken und Tankstellen sind in der Stadt vorhanden', { timeout: 40_000 }, () => { // erzeugt viele Chunks (allein rund 2 s, unter Last mehr)
    let banks = 0, kiosks = 0;
    for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
      const d = generateChunk(cx, cz);
      if (d.kind === 'wild') continue; // Raststätte in der Wüste zählt nicht (world/restStop.ts)
      banks += d.shops.filter((s) => s.kind === 'bank').length;
      kiosks += d.shops.filter((s) => s.kind === 'kiosk').length;
    }
    expect(banks).toBe(BANK_LOTS.length);
    expect(kiosks).toBe(FUEL_LOTS.length);
  });
});

describe('Türen', () => {
  it('jede Tür in der Stadt gehört zu einem Gebäude', { timeout: 40_000 }, () => { // Fund 2026-12-22: Fitnessstudio unter einer Fußgängerbrücke, nur die Tür blieb stehen
    const lost: string[] = [];
    for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
      const d = generateChunk(cx, cz);
      if (d.kind === 'wild') continue;
      for (const s of d.shops) {
        const x = s.x - s.nx * 2.6, z = s.z - s.nz * 2.6;
        if (!d.buildings.some((b) => Math.abs(b.x - x) < b.w / 2 + 0.6 && Math.abs(b.z - z) < b.d / 2 + 0.6)) lost.push(`${s.kind} ${s.x}, ${s.z}`);
      }
    }
    expect(lost).toEqual([]);
  });
});

describe('Hotels und Wachen', () => {
  it('Hotels, Feuerwachen und Rettungswachen sind vorhanden', async () => {
    const { HOTEL_LOTS, FIRE_LOTS, EMS_LOTS } = await import('./city');
    let hotels = 0, fire = 0, ems = 0;
    for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
      const d = generateChunk(cx, cz);
      if (d.kind === 'wild') continue; // Raststätte in der Wüste zählt nicht (world/restStop.ts)
      hotels += d.shops.filter((s) => s.kind === 'hotel').length;
      for (const s of d.stations ?? []) { if (s.kind === 'fire') fire++; if (s.kind === 'ems') ems++; }
    }
    expect(hotels).toBe(HOTEL_LOTS.length);
    expect(fire).toBe(FIRE_LOTS.length);
    expect(ems).toBe(EMS_LOTS.length);
  });
});

describe('Juweliere', () => {
  it('alle Juweliere sind vorhanden und liegen nicht auf anderen Läden', async () => {
    const { JEWELRY_LOTS } = await import('./city');
    const jew: { x: number; z: number }[] = [], others: { x: number; z: number }[] = [];
    for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
      const d = generateChunk(cx, cz);
      for (const s of d.shops) (s.kind === 'jewelry' ? jew : others).push(s);
    }
    expect(jew.length).toBe(JEWELRY_LOTS.length);
    for (const j of jew) expect(others.some((o) => Math.hypot(o.x - j.x, o.z - j.z) < 12)).toBe(false);
  });
});

describe('Begehbare Gebäude', () => {
  it('Wohnhäuser, Büros, Schulen und Kindergärten haben eine Tür und stehen nicht im Gebäude', () => {
    const count: Record<string, number> = { house: 0, office: 0, school: 0, kinder: 0, church: 0, library: 0, cafe: 0, gym: 0 };
    for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
      const d = generateChunk(cx, cz);
      for (const s of d.shops) if (s.kind in count) {
        count[s.kind]++;
        // Der Türpunkt liegt vor der Wand, nicht im Gebäude
        expect(d.buildings.some((b) => Math.abs(s.x - b.x) < b.w / 2 - 0.2 && Math.abs(s.z - b.z) < b.d / 2 - 0.2), s.kind).toBe(false);
      }
    }
    for (const k of Object.keys(count)) expect(count[k], k).toBeGreaterThan(0);
  });
});

describe('Schrottplätze', () => {
  it('alle Schrottplätze sind vorhanden, haben ein Tor-Ziel auf der Straße und liegen nicht auf anderen Läden', async () => {
    const { SCRAP_LOTS, scrapGateNear, lotCenter } = await import('./city');
    let labels = 0;
    const others: { x: number; z: number }[] = [];
    for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) {
      const d = generateChunk(cx, cz);
      labels += d.labels.filter((l) => l.text === 'SCHROTTPLATZ').length;
      others.push(...d.shops);
    }
    expect(labels).toBe(SCRAP_LOTS.length);
    for (const l of SCRAP_LOTS) {
      const c = lotCenter(l);
      expect(others.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 14)).toBe(false);
      const g = scrapGateNear(c.x, c.z)!;
      expect(g).not.toBeNull();
      expect(Math.hypot(g.x - c.x, g.z - c.z)).toBeLessThan(40);
    }
  });
});
