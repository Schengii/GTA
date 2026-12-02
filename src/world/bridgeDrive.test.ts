import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { BRIDGE_DECK, BRIDGE_HALF, ROAD_OFFSET, WILD_ROAD_SPACING, bridgeNear } from './terrain';
import { CHUNK_SIZE } from './dims';

describe('Brücke befahrbar', () => {
  it('kein Collider blockiert ein Auto auf dem Deck (beide Fahrspuren, ganze Länge)', () => {
    const zr0 = ROAD_OFFSET + -8 * WILD_ROAD_SPACING, br = bridgeNear(zr0, 0.1)!;
    expect(br).toBeTruthy();
    const kx = Math.floor(br.xc / CHUNK_SIZE), kz = Math.floor(br.zr / CHUNK_SIZE);
    const cols = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) cols.push(...generateChunk(kx + dx, kz + dz).colliders);
    const R = 1.3; // breiter Wagen (Bus)
    for (const lane of [-2.3, 2.3]) for (let x = br.xc - BRIDGE_HALF - 20; x <= br.xc + BRIDGE_HALF + 20; x += 0.5) {
      const y = BRIDGE_DECK;
      for (const o of cols) {
        if (o.r < 0) continue;
        const oy = o.y ?? 0.15;
        if (y < oy - 2.5 || y > oy + o.h + 1) continue; // gleiche Prüfung wie pushOutCircle
        expect(Math.hypot(x - o.x, br.zr + lane - o.z) >= R + o.r, `blockiert bei x=${x.toFixed(1)} Spur ${lane} durch Collider (${o.x.toFixed(1)}, ${o.z.toFixed(1)}) r=${o.r}`).toBe(true);
      }
    }
  }, 30000);
});
