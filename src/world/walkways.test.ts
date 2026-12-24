import { describe, expect, it } from 'vitest';
import { generateChunk, type ChunkData, type Furniture } from './city';
import { BLOCK, CELL } from './dims';
import { streetGeometry, type StreetModel } from './propShapes';
import { dressWalks } from './walkways';

const chunks: ChunkData[] = [];
for (let x = -3; x <= 2; x++) for (let z = -3; z <= 2; z++) chunks.push(generateChunk(x, z));
const all = (m: StreetModel) => chunks.flatMap((d) => (d.furniture ?? []).filter((f) => f.model === m).map((f) => ({ d, f })));
const mod = (v: number) => ((v % CELL) + CELL) % CELL;
/** Abstand zur nächsten Bordsteinkante des Blocks. */
const inset = (x: number, z: number) => { const u = mod(x), v = mod(z); return Math.min(u, BLOCK - u, v, BLOCK - v); };
const SOLID: StreetModel[] = ['Stadtplan', 'Paketstation', 'Altglas', 'Ladesaeule', 'Zeitungskasten', 'E-Roller', 'Schwengelpumpe', 'Pollerkette', 'Pflasterarbeiten'];
const near = (d: ChunkData, f: Furniture, r: number) => d.colliders.filter((c) => c.r > 0 && Math.hypot(c.x - f.x, c.z - f.z) < r);

describe('Gehwege (Baumscheiben und Möbel je Bezirk)', () => {
  it('jedes Möbel kommt in der Stadt vor', () => {
    for (const m of [...SOLID, 'Baumscheibe', 'Baumgitter', 'Kanaldeckel', 'Strassenablauf', 'Stadtrad', 'Stadtrad-blau', 'Standuhr'] as StreetModel[]) expect(all(m).length, m).toBeGreaterThan(3);
  });

  it('steht nicht in Gebäuden und nicht vor Ladentüren', () => {
    for (const m of SOLID) for (const { d, f } of all(m)) {
      for (const b of d.buildings) expect(Math.abs(b.x - f.x) < b.w / 2 && Math.abs(b.z - f.z) < b.d / 2, `${m} bei ${f.x},${f.z}`).toBe(false);
      for (const s of d.shops) expect(Math.hypot(s.x - f.x, s.z - f.z), `${m} bei ${f.x},${f.z}`).toBeGreaterThan(3);
    }
  });

  it('lässt die Laufspur der Fußgänger frei (0,75 m vom Bordstein) und hat zu jedem Modell ein Hindernis', () => {
    for (const m of SOLID) for (const { d, f } of all(m)) {
      const own = near(d, f, 0.7);
      expect(own.length, `${m} bei ${f.x},${f.z}`).toBeGreaterThan(0);
      const c = own.reduce((a, b) => (Math.hypot(a.x - f.x, a.z - f.z) <= Math.hypot(b.x - f.x, b.z - f.z) ? a : b));
      expect(Math.abs(inset(c.x, c.z) - 0.75) - c.r, `${m} bei ${f.x},${f.z}`).toBeGreaterThan(0.15);
    }
  });

  it('Baumscheiben liegen unter einem Baum im Pflaster, nie im Park', () => {
    for (const m of ['Baumscheibe', 'Baumgitter'] as const) for (const { d, f } of all(m)) {
      expect(d.trees.some((t) => t.x === f.x && t.z === f.z)).toBe(true);
      expect(d.blocks.some((b) => b.park && Math.abs(b.x - f.x) < BLOCK / 2 && Math.abs(b.z - f.z) < BLOCK / 2)).toBe(false);
    }
  });

  it('hängt nur an und ist deterministisch', () => {
    const d = generateChunk(1, 0), copy: ChunkData = { ...d, props: [...d.props], colliders: [...d.colliders], furniture: [...(d.furniture ?? [])] };
    expect(generateChunk(1, 0).colliders).toEqual(d.colliders);
    dressWalks(copy, 1, 0);
    expect(copy.props.slice(0, d.props.length)).toEqual(d.props);
    expect(copy.trees).toEqual(d.trees);
  });

  it('Abläufe und Kanaldeckel sind flach', () => {
    for (const m of ['Kanaldeckel', 'Strassenablauf', 'Baumscheibe'] as const) expect(streetGeometry(m).boundingBox!.max.y).toBeLessThan(0.03);
  });
});

describe('Wochenmarkt', () => {
  const markets = chunks.filter((d) => d.stalls?.length);
  it('Händler steht hinter dem Stand, die Ware zeigt zur Gasse', () => {
    expect(markets.length).toBeGreaterThan(3);
    for (const d of markets) for (const s of d.stalls!) {
      const f = d.furniture!.find((q) => q.model.startsWith('Stand-') && !q.model.startsWith('Stand-Dach') && q.x === s.x && q.z === s.z)!;
      expect(Math.cos(f.ry)).toBeCloseTo(-s.back); // Vorderseite des Modells (+z) weg vom Händler
      for (const side of [1.5 * s.back, -1.7 * s.back]) for (const c of d.colliders) if (c.r > 0) expect(Math.hypot(c.x - (side * s.back > 0 ? s.x : s.x + 1.1), c.z - (s.z + side)), `${s.x},${s.z}`).toBeGreaterThan(c.r);
    }
  });

  it('durch das Portal kommt man in die Gasse', () => {
    for (const d of markets) for (const f of d.furniture!.filter((q) => q.model === 'Marktportal')) {
      const out = Math.cos(f.ry);
      for (let k = 0; k < 5; k++) for (const x of [-1.5, 0, 1.5]) for (const c of d.colliders) if (c.r > 0 && !c.br) expect(Math.hypot(c.x - (f.x + x), c.z - (f.z - out * k * 0.8)), `Portal bei ${f.x},${f.z}`).toBeGreaterThan(c.r);
      expect(d.labels.some((l) => l.text === 'MARKT' && Math.abs(l.x - f.x) < 0.1 && Math.abs(l.z - f.z) < 0.2)).toBe(true);
    }
  });
});
