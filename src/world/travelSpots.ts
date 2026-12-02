import { PROPERTIES, propertyPos } from '../gameplay/home';
import { PIER_X, PIER_Z, ROAD_OFFSET, TUNNEL_X, TUNNEL_Z, WILD_ROAD_SPACING, bridgeNear, riverCenter, terrainHeight } from './terrain';

/** Schnellreise-Ziele (Pausenmenü): Stadt, eigene Immobilien, Strand, Pier, Wüste, Hügel, Brücke, Tunnel. */
export function travelSpots(properties: readonly (keyof typeof PROPERTIES)[], startX: number, startZ: number) {
  let beachZ = 1400;
  for (let z = 900; z < 3000; z += 8) if (terrainHeight(ROAD_OFFSET, z) < 0.2) { beachZ = z - 40; break; }
  const zr = ROAD_OFFSET - 8 * WILD_ROAD_SPACING, br = bridgeNear(zr, 0.1);
  return [
    { name: 'Stadtmitte', x: startX, z: startZ, heading: 0 },
    ...properties.map((id) => { const d = propertyPos(id).door; return { name: PROPERTIES[id].name, x: d.x + 1.8, z: d.z, heading: Math.PI / 2 }; }),
    { name: 'Strand', x: ROAD_OFFSET + 12, z: beachZ, heading: 0 },
    { name: 'Pier', x: PIER_X, z: PIER_Z - 14, heading: 0 },
    { name: 'Wüste', x: 2700, z: ROAD_OFFSET + 6, heading: Math.PI / 2 },
    { name: 'Hügelland', x: -2400, z: ROAD_OFFSET + 6, heading: -Math.PI / 2 },
    { name: 'Brücke über den Fluss', x: (br ? br.xc : riverCenter(zr)) - 60, z: zr + 3, heading: Math.PI / 2 },
    { name: 'Tunnel', x: TUNNEL_X + 3, z: TUNNEL_Z + 135, heading: Math.PI },
  ];
}
