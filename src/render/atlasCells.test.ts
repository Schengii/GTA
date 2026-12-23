import { describe, expect, it } from 'vitest';
import { cellOf, newPool } from './atlasCells';
import { generateChunk } from '../world/city';

describe('Zellenvergabe der Schilder-Atlanten', () => {
  it('gleicher Schlüssel, gleiche Zelle; neue Schlüssel bekommen der Reihe nach neue Zellen', () => {
    const p = newPool(4);
    expect(cellOf(p, 'a')).toEqual({ idx: 0, fresh: true });
    expect(cellOf(p, 'b')).toEqual({ idx: 1, fresh: true });
    expect(cellOf(p, 'a')).toEqual({ idx: 0, fresh: false });
  });
  it('bei Überlauf wird die älteste Zelle überschrieben und ihr Schlüssel vergessen', () => {
    const p = newPool(3);
    for (const k of ['a', 'b', 'c']) cellOf(p, k);
    const d = cellOf(p, 'd');
    expect(d).toEqual({ idx: 0, fresh: true });
    expect(p.cells.has('a')).toBe(false);
    expect(cellOf(p, 'a').fresh).toBe(true); // später neu angefordert: wird neu gezeichnet statt den Text von 'd' zu zeigen
  });
  it('nie zwei Schlüssel auf derselben Zelle, auch nach vielen Überläufen', () => {
    const p = newPool(16);
    for (let i = 0; i < 500; i++) cellOf(p, `k${(i * 7) % 61}`);
    const idxs = [...p.cells.values()];
    expect(new Set(idxs).size).toBe(idxs.length);
    expect(p.cells.size).toBeLessThanOrEqual(16);
    for (const [k, i] of p.cells) expect(p.owner[i]).toBe(k);
  });
});

describe('Schilder-Atlas: Platzbedarf der Stadt', () => {
  // Kapazitäten aus labels.ts (wide 8x32, sq 8x8, shop 4x16, guide 2x24)
  const CAP = { wide: 256, sq: 64, shop: 64, guide: 48 } as const;
  const atlasOf = (s: string) => (s === 'street' || s === 'number' || s === 'poster' ? 'wide' : s.startsWith('shop') ? 'shop' : s === 'guide' || s === 'motorway' ? 'guide' : 'sq');
  it('die Sichtweite (9 x 9 Chunks um den Start) braucht in jedem Atlas weniger Zellen als vorhanden', () => {
    const texts: Record<string, Set<string>> = { wide: new Set(), sq: new Set(), shop: new Set(), guide: new Set() };
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) for (const l of generateChunk(x, z).labels ?? []) texts[atlasOf(l.style)].add(`${l.style}|${l.text}`);
    for (const k of Object.keys(CAP) as (keyof typeof CAP)[]) expect(texts[k].size, k).toBeLessThan(CAP[k]);
  });
});
