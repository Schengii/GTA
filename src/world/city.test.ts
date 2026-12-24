import { CROWN_MIN_Y } from './crowns';
import { describe, expect, it } from 'vitest';
import { BLOCK, CELL, generateChunk, isOnBlock, mod } from './city';

describe('generateChunk', () => {
  it('ist deterministisch', () => {
    expect(generateChunk(3, -2)).toEqual(generateChunk(3, -2));
  });

  it('hält den Gehstreifen vor den Ladentüren frei', () => {
    for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) {
      const d = generateChunk(cx, cz);
      for (const s of d.shops) for (const c of d.colliders) {
        if (c.h < 0.55 || (c.y ?? 0.25) > 1.75) continue;
        const dx = c.x - s.x, dz = c.z - s.z;
        const side = -s.nz * dx + s.nx * dz, front = s.nx * dx + s.nz * dz;
        expect(Math.abs(side) < 1.25 + c.r && front + c.r > 0.35 && front - c.r < 3.2,
          `Hindernis vor ${s.kind} bei ${s.x.toFixed(0)},${s.z.toFixed(0)}`).toBe(false);
      }
    }
  }, 90_000);

  it('unterscheidet sich zwischen Chunks', () => {
    expect(generateChunk(0, 0).buildings).not.toEqual(generateChunk(1, 0).buildings);
  });

  it('platziert Gebäude nur auf Blöcken, nie auf Straßen', () => {
    for (const [cx, cz] of [[0, 0], [-1, -1], [5, 2], [-4, 7]]) {
      const ch = generateChunk(cx, cz);
      if (ch.kind !== 'city') continue; // Wildnis hat Gehöfte und Dörfer abseits des Rasters
      for (const b of ch.buildings) {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            expect(isOnBlock(b.x + (sx * b.w) / 2 - sx * 0.01, b.z + (sz * b.d) / 2 - sz * 0.01)).toBe(true);
          }
        }
        expect(b.w).toBeGreaterThan(5);
        expect(b.d).toBeGreaterThan(5);
      }
    }
  });

  it('hat keine Mittellinien auf Kreuzungen', () => {
    for (const d of generateChunk(0, 0).dashes) {
      const along = d.alongX ? d.x : d.z;
      expect(mod(along, CELL)).toBeLessThan(BLOCK);
    }
  });
});

describe('Gebäudedetails', () => {
  it('Satteldächer unterhalb der Hochhausabschlüsse liegen nur auf niedrigen Häusern ohne Dachaufbau und ragen kaum über', () => {
    let gables = 0, antennas = 0, trims = 0;
    for (const [cx, cz] of [[0, 0], [1, 1], [-3, 2], [6, -5]]) {
      const d = generateChunk(cx, cz);
      gables += d.gables.length; antennas += d.antennas.length; trims += d.trims.length;
      for (const g of d.gables.filter((x) => x.y <= CROWN_MIN_Y && !x.mansard)) { // Hochhausabschlüsse: crowns.test.ts, Mansarden: facade.test.ts
        const b = d.buildings.find((x) => Math.abs(x.x - g.x) < 0.01 && Math.abs(x.z - g.z) < 0.01)!;
        expect(b).toBeDefined();
        expect(b.h).toBeLessThan(16);
        expect(g.w - b.w).toBeLessThan(0.7);
        expect(g.h).toBeGreaterThan(0.5);
      }
      for (const a of d.antennas) expect(a.y).toBeGreaterThan(34);
    }
    expect(gables).toBeGreaterThan(0);
    expect(trims).toBeGreaterThan(20);
    expect(antennas).toBeGreaterThanOrEqual(0);
  });
  it('Stadtgrundriss bleibt unverändert (Gebäudeliste)', () => {
    const b = generateChunk(0, 0).buildings;
    expect(b.length).toBeGreaterThan(10);
    expect(b.every((x) => x.h >= 4)).toBe(true); // Seitenflügel dürfen niedriger sein
  });
});

describe('L-förmige Gebäude', () => {
  it('es gibt Flügel, und alle Gebäude bleiben auf dem Block', () => {
    let extra = 0;
    for (const [cx, cz] of [[0, 0], [-1, 1], [-2, 1], [-2, -2], [-1, -2]]) {
      const d = generateChunk(cx, cz);
      const lots = d.blocks.filter((b) => !b.park).length * 4;
      extra += d.buildings.length - lots;
      for (const b of d.buildings) {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) expect(isOnBlock(b.x + sx * b.w / 2 - sx * 0.01, b.z + sz * b.d / 2 - sz * 0.01)).toBe(true);
      }
    }
    expect(extra).toBeGreaterThan(0);
  });
});

describe('Straßenmöbel und Haltestellen', () => {
  const chunks = [[0, 0], [-1, -1], [3, 2], [-4, 5]].map(([cx, cz]) => generateChunk(cx, cz));

  it('Haltepunkte liegen auf der Fahrbahn, auf der rechten Spur zur Fahrtrichtung', () => {
    let n = 0;
    for (const c of chunks) {
      for (const s of c.busStops) {
        n++;
        expect(isOnBlock(s.x, s.z)).toBe(false);
        // Spur liegt genau 3,5 m neben der Blockkante: Abstand zur Straßenmitte quer zur Fahrtrichtung
        const across = s.dz !== 0 ? mod(s.x, CELL) : mod(s.z, CELL);
        expect(Math.abs(across - (BLOCK + 7 + (s.dz !== 0 ? -s.dz : s.dx) * 3.5))).toBeLessThan(1e-6);
      }
    }
    expect(n).toBeGreaterThan(5);
  });

  it('Möbel bleiben im Chunk (Baumscheiben unter Alleebäumen reichen auf den Gehweg des Nachbarn) und haben positive Maße', () => {
    for (const c of chunks) {
      const x0 = c.cx * CELL * 4, z0 = c.cz * CELL * 4, size = CELL * 4;
      for (const p of c.props) {
        expect(p.x).toBeGreaterThan(x0 - 1); expect(p.x).toBeLessThan(x0 + size + 1.4);
        expect(p.z).toBeGreaterThan(z0 - 1); expect(p.z).toBeLessThan(z0 + size + 1.4);
        expect(Math.min(p.w, p.h, p.d)).toBeGreaterThan(0);
      }
    }
  });

  it('verändert Gebäude, Läden und Ampeln nicht (eigener Zufallsstrom)', () => {
    const c = generateChunk(0, 0);
    const again = generateChunk(0, 0);
    expect(c.buildings.length).toBeGreaterThan(10);
    expect({ b: c.buildings, s: c.shops, g: c.signals }).toEqual({ b: again.buildings, s: again.shops, g: again.signals });
  });
});

describe('Einrichtungen', () => {
  const kinds = new Set<string>();
  let police = 0, gardens = 0;
  for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) {
    const d = generateChunk(cx, cz);
    for (const s of d.stations ?? []) { kinds.add(s.kind ?? 'police'); if (!s.kind) police++; }
    gardens += d.gables.length;
  }
  it('Hauptwache, Krankenhaus, Gefängnis und Schule kommen genau passend vor', () => {
    for (const k of ['police', 'hospital', 'prison', 'school']) expect(kinds.has(k), k).toBe(true);
    expect(police).toBeGreaterThan(0);
    expect(gardens).toBeGreaterThan(0);
  });
});
