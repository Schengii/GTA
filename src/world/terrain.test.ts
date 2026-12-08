import { describe, expect, it } from 'vitest';
import { SEA_LEVEL, WILD_ROAD_SPACING, ROAD_OFFSET, biomeAt, distToCity, isCityChunk, roadDistance, terrainHeight, terrainSlope } from './terrain';
import { CHUNK_SIZE } from './dims';

describe('Gelände', () => {
  it('Stadt in der Mitte ist flach und Stadt-Chunk', () => {
    for (let cx = -2; cx <= 1; cx++) for (let cz = -2; cz <= 1; cz++) expect(isCityChunk(cx, cz)).toBe(true);
    expect(terrainHeight(10, 10)).toBe(0);
    expect(biomeAt(10, 10)).toBe('city');
  });
  it('ist deterministisch', () => {
    expect(terrainHeight(5000, -3000)).toBe(terrainHeight(5000, -3000));
  });
  it('Stadtrand: Höhe wächst stetig von 0 (keine Sprünge an Chunkkanten zur Stadt)', () => {
    // Wildnis-Chunk, der an die Stadt grenzt: Höhen an der Stadtkante sind ~0
    let checked = 0;
    for (let cx = -9; cx <= 9; cx++) for (let cz = -9; cz <= 9; cz++) {
      if (isCityChunk(cx, cz)) continue;
      for (const [nx, nz, ex, ez] of [[1, 0, 1, 0.5], [-1, 0, 0, 0.5], [0, 1, 0.5, 1], [0, -1, 0.5, 0]] as const) {
        if (!isCityChunk(cx + nx, cz + nz)) continue;
        for (let k = 0; k <= 8; k++) {
          const px = (cx + (nx === 0 ? k / 8 : ex)) * CHUNK_SIZE - nx * 0.01, pz = (cz + (nz === 0 ? k / 8 : ez)) * CHUNK_SIZE - nz * 0.01;
          expect(Math.abs(terrainHeight(px, pz))).toBeLessThan(0.05);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
  it('Gebiete in festen Richtungen: Süden Meer, Osten Wüste, Westen/Norden Hügel', () => {
    expect(biomeAt(0, 4000)).toBe('sea');
    expect(terrainHeight(0, 4000)).toBeLessThan(SEA_LEVEL - 3);
    expect(biomeAt(4000, 0)).toBe('desert');
    expect(biomeAt(-4000, 0)).toBe('hills');
    expect(biomeAt(0, -4000)).toBe('hills');
    expect(terrainHeight(-4000, 0)).toBeGreaterThan(3);
  });
  it('Landstraßen bleiben befahrbar: Steigung entlang der Mittellinie gering', () => {
    let worst = 0;
    for (const base of [-4000, 4000]) for (let t = 0; t < 600; t += 10) {
      const x = ROAD_OFFSET + 6 * WILD_ROAD_SPACING * 0 + WILD_ROAD_SPACING * 10, z = base + t; // Linie in z-Richtung
      worst = Math.max(worst, Math.abs(terrainHeight(x, z + 10) - terrainHeight(x, z)) / 10);
      expect(roadDistance(x, z)).toBeLessThan(0.001);
    }
    expect(worst).toBeLessThan(0.25);
  });
  it('Hänge bleiben begrenzt', () => {
    let worst = 0;
    for (let i = 0; i < 300; i++) worst = Math.max(worst, terrainSlope(-2500 - i * 17, -1700 + i * 11));
    expect(worst).toBeLessThan(1.2);
  });
  it('distToCity: 0 in der Stadt, wächst nach außen', () => {
    expect(distToCity(0, 0)).toBe(0);
    expect(distToCity(0, 3000)).toBeGreaterThan(distToCity(0, 1700));
    expect(distToCity(0, 1700)).toBeGreaterThan(0);
  });
});

import { BRIDGE_DECK, BRIDGE_HALF, BRIDGE_RAMP, TUNNEL_HALF, TUNNEL_X, TUNNEL_Z, TUNNEL_HEIGHT, TERRAIN_STEP, bridgeDeckAt, bridgeNear, riverCenter, terrainSurface, tunnelFloorAt, tunnelGapBand, tunnelGapCell } from './terrain';
import { groundHeight } from './city';

describe('Brücke und Tunnel', () => {
  const zr = ROAD_OFFSET + (-8) * WILD_ROAD_SPACING;
  const br = bridgeNear(zr, 0.1)!;
  it('Fluss im Norden hat Brücken an den Ost-West-Landstraßen, im Süden und nahe der Stadt keine', () => {
    expect(br).not.toBeNull();
    expect(br.xc).toBeCloseTo(riverCenter(zr));
    expect(bridgeNear(ROAD_OFFSET + 3 * WILD_ROAD_SPACING, 0.1)).toBeNull();
    expect(bridgeNear(ROAD_OFFSET - 3 * WILD_ROAD_SPACING, 0.1)).toBeNull(); // Quelle noch zu schwach
  });
  it('Flussbett liegt unter Wasser, Deck darüber', () => {
    expect(terrainHeight(br.xc, br.zr)).toBeLessThan(SEA_LEVEL);
    expect(bridgeDeckAt(br.xc, br.zr)).not.toBeNull();
    expect(BRIDGE_DECK).toBeGreaterThan(SEA_LEVEL + 3);
  });
  it('Auf dem Deck trägt das Deck, darunter (Wasser) das Flussbett', () => {
    expect(groundHeight(br.xc, br.zr, BRIDGE_DECK)).toBeCloseTo(BRIDGE_DECK);
    expect(groundHeight(br.xc, br.zr, SEA_LEVEL - 0.7)).toBeLessThan(SEA_LEVEL);
  });
  it('Straße steigt zur Brücke stetig an (kein Sprung bei Deckanfang und Auffahrt)', () => {
    let prev = terrainSurface(br.xc - BRIDGE_RAMP - 30, br.zr, 30);
    for (let dx = BRIDGE_RAMP + 30; dx >= -BRIDGE_HALF; dx -= 2) {
      const y = terrainSurface(br.xc - dx, br.zr, prev);
      expect(Math.abs(y - prev)).toBeLessThan(0.7);
      prev = y;
    }
  });
  it('Tunnel: Fahrbahn unten, Berg oben', () => {
    const floor = tunnelFloorAt(TUNNEL_X, TUNNEL_Z)!;
    const top = terrainHeight(TUNNEL_X, TUNNEL_Z);
    expect(top).toBeGreaterThan(floor + TUNNEL_HEIGHT + 3);
    expect(terrainSurface(TUNNEL_X, TUNNEL_Z, floor)).toBeCloseTo(floor);
    expect(terrainSurface(TUNNEL_X, TUNNEL_Z, top)).toBeCloseTo(top);
    expect(tunnelFloorAt(TUNNEL_X + 20, TUNNEL_Z)).toBeNull();
    expect(tunnelFloorAt(TUNNEL_X, TUNNEL_Z + TUNNEL_HALF + 5)).toBeNull();
  });
  it('Tunnel: kein Gelände in der Röhre, auch nahe den Portalen', () => {
    // Gezeichnet wird das Raster; jede nicht ausgesparte Netzzelle über der Fahrbahn liegt unter dem Boden oder über der Decke
    const s = TERRAIN_STEP;
    for (let z = Math.floor((TUNNEL_Z - TUNNEL_HALF) / s) * s; z < TUNNEL_Z + TUNNEL_HALF; z += s) {
      const x = Math.floor(TUNNEL_X / s) * s;
      if (tunnelGapCell(x, z)) continue;
      const zc = Math.min(Math.max(z + s / 2, TUNNEL_Z - TUNNEL_HALF + 0.1), TUNNEL_Z + TUNNEL_HALF - 0.1);
      const floor = tunnelFloorAt(TUNNEL_X, zc)!;
      for (const [dx, dz] of [[0, 0], [s, 0], [0, s], [s, s]]) {
        const h = terrainHeight(x + dx + 0.001, z + dz + 0.001);
        expect(h < floor + 0.3 || h > floor + TUNNEL_HEIGHT + 0.9).toBe(true);
      }
    }
    expect(tunnelGapBand(1)[0]).toBeLessThan(TUNNEL_Z + TUNNEL_HALF);
    expect(tunnelGapBand(-1)[1]).toBeGreaterThan(TUNNEL_Z - TUNNEL_HALF);
  });
  it('Tunnelzufahrt ohne Sprung: Fahrbahnhöhe entlang der Straße ändert sich langsam', () => {
    let prev = terrainSurface(TUNNEL_X, TUNNEL_Z - TUNNEL_HALF - 120, 20);
    for (let z = TUNNEL_Z - TUNNEL_HALF - 120; z <= TUNNEL_Z + TUNNEL_HALF + 120; z += 2) {
      const y = terrainSurface(TUNNEL_X, z, prev);
      expect(Math.abs(y - prev)).toBeLessThan(0.6);
      prev = y;
    }
  });
});

describe('Pier', () => {
  it('Steg trägt über dem Wasser und ist an Land bündig', async () => {
    const T = await import('./terrain');
    const mid = T.PIER_Z + T.PIER_LEN - 5;
    expect(T.terrainHeight(T.PIER_X, mid)).toBeLessThan(T.SEA_LEVEL);
    expect(T.terrainSurface(T.PIER_X, mid, 2)).toBe(T.PIER_DECK);
    expect(T.terrainSurface(T.PIER_X + 10, mid, 2)).toBeLessThan(T.SEA_LEVEL);
    expect(T.terrainSurface(T.PIER_X, T.PIER_Z + T.PIER_LEN + 3, 2)).toBe(T.PIER_DECK);
    expect(Math.abs(T.terrainHeight(T.PIER_X, T.PIER_Z - T.PIER_LAND) - T.PIER_DECK)).toBeLessThan(1);
  });
});

describe('Autobahn', () => {
  it('Fahrbahn ist quer eben und längs flach genug, Gelände fügt sich an', async () => {
    const { HW_Z, HW_HALF, highwayHeight } = await import('./terrain');
    for (const x of [-4000, -2500, 1800, 2600, 4200]) {
      const h = highwayHeight(x);
      for (const dz of [-HW_HALF, -5, 0, 5, HW_HALF]) { expect(Math.abs(terrainHeight(x, HW_Z + dz) - terrainHeight(x, HW_Z))).toBeLessThan(0.02); expect(Math.abs(terrainHeight(x, HW_Z + dz) - h)).toBeLessThan(0.25); } // quer eben; Netz weicht längs nur wenig vom glatten Profil ab
      expect(Math.abs(highwayHeight(x + 10) - h) / 10).toBeLessThan(0.12);
    }
  });
});
