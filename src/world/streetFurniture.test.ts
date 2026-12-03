import { describe, expect, it } from 'vitest';
import { generateChunk, type ChunkData } from './city';
import { FURNITURE, furnishStreets } from './streetFurniture';

const CHUNKS: [number, number][] = [[0, 0], [1, 0], [0, 1], [-1, 0], [1, 1], [2, -1], [-1, -1]];

/** Chunk einmal mit und einmal ohne die neuen Möbel: die Differenz der Collider sind die neuen Möbel. */
function newColliders(d: ChunkData, cx: number, cz: number) {
  const before = new Set(d.colliders);
  const copy: ChunkData = { ...d, props: [...d.props], colliders: [...d.colliders] };
  furnishStreets(copy, cx, cz);
  return { added: copy.colliders.filter((c) => !before.has(c)), copy };
}

describe('Straßenmöbel (Litfaßsäule, Verteilerkasten, Parkautomat, Fahrradbügel, Blumenkübel)', () => {
  it('gibt es in der Stadt', () => {
    let n = 0;
    for (const [cx, cz] of CHUNKS) n += newColliders(generateChunk(cx, cz), cx, cz).added.length;
    expect(n).toBeGreaterThan(10);
  });

  it('stehen nicht in Gebäuden, nicht vor Ladentüren und nicht auf Stellplätzen', () => {
    for (const [cx, cz] of CHUNKS) {
      const d = generateChunk(cx, cz);
      const { added } = newColliders(d, cx, cz);
      for (const c of added) {
        for (const b of d.buildings) expect(Math.abs(b.x - c.x) < b.w / 2 + c.r && Math.abs(b.z - c.z) < b.d / 2 + c.r, `Gebäude bei ${c.x},${c.z}`).toBe(false);
        for (const s of d.shops) expect(Math.hypot(s.x - c.x, s.z - c.z)).toBeGreaterThan(FURNITURE.shop - 0.01);
        for (const p of d.parking) expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(FURNITURE.park - 0.01);
        for (const t of d.trees) expect(Math.hypot(t.x - c.x, t.z - c.z)).toBeGreaterThan(0.9);
      }
    }
  });

  it('ist deterministisch und lässt die übrige Stadt unverändert (nur angehängt)', () => {
    const a = generateChunk(1, 0), b = generateChunk(1, 0);
    expect(a.props.length).toBe(b.props.length);
    expect(a.colliders).toEqual(b.colliders);
    // Gebäude, Bäume, Läden hängen nicht vom neuen Zufallsstrom ab
    const { copy } = newColliders(a, 1, 0);
    expect(copy.buildings).toEqual(a.buildings);
    expect(copy.props.slice(0, a.props.length)).toEqual(a.props);
  });

  it('zerbrechliche Parkautomaten verweisen auf ihre eigenen Props', () => {
    for (const [cx, cz] of CHUNKS) {
      const d = generateChunk(cx, cz);
      for (const c of d.colliders) if (c.br) { expect(c.br[0]).toBeLessThan(c.br[1]); expect(c.br[1]).toBeLessThanOrEqual(d.props.length); }
    }
  });
});
