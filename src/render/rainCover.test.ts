import { describe, expect, it } from 'vitest';
import { rainCover, BRIDGE_COVER_R, TUNNEL_COVER_R } from './rainCover';
import { TUNNEL_X, TUNNEL_Z } from '../world/terrain';
import { overpassHeight } from '../world/overpass';
import { footbridgeHeight } from '../world/footbridge';

describe('Regen unter Dächern', () => {
  it('im Tunnel ist die ganze Regenbox trocken, auf freier Fläche nicht', () => {
    expect(rainCover(TUNNEL_X, 3, TUNNEL_Z)).toBe(TUNNEL_COVER_R);
    expect(rainCover(0, 2, 0)).toBe(0);
  });
  it('unter einer Überführung trocken, darauf und daneben nicht', () => {
    let found: [number, number, number] | null = null;
    for (let x = -1500; x <= 1500 && !found; x += 3) for (let z = -1500; z <= 1500 && !found; z += 3) { const h = overpassHeight(x, z); if (h > 3) found = [x, z, h]; }
    expect(found).not.toBeNull();
    const [x, z, h] = found!;
    expect(rainCover(x, 1.5, z)).toBe(BRIDGE_COVER_R);
    expect(rainCover(x, h + 1.7, z)).toBe(0); // oben auf dem Deck
  });
  it('unter einem Fußgängersteg trocken', () => {
    let found: [number, number, number] | null = null;
    for (let x = -1500; x <= 1500 && !found; x += 2) for (let z = -1500; z <= 1500 && !found; z += 2) { const h = footbridgeHeight(x, z); if (h > 3) found = [x, z, h]; }
    expect(found).not.toBeNull();
    const [x, z, h] = found!;
    expect(rainCover(x, 1.5, z)).toBe(BRIDGE_COVER_R);
    expect(rainCover(x, h + 1.7, z)).toBe(0);
  });
});
