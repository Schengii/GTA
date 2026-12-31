import { PROPERTIES, propertyPos } from '../gameplay/home';
import { PIER_X, PIER_Z, ROAD_OFFSET, TUNNEL_X, TUNNEL_Z, WILD_ROAD_SPACING, bridgeNear, riverCenter, terrainHeight } from './terrain';
import { TOWN_CHUNKS, chunkBrief } from './chunkFeed';
import { HUB_X0, HUB_Z0 } from './hub';
import { HUB, RAIL_Z, STATIONS, stationX } from './rail';
import { ringLine } from './ringLine';
import { AIRPORT_DOOR } from './airport';
import { FIELD_DOOR } from './airfield';
import { BASE_GATES } from './military';
import { HARBOR_BOARD, SITES, SITE_BOARDS } from './sites';

export interface TravelSpot { name: string; group: string; x: number; z: number; heading: number }

/** Abstand vor der Tür; muss unter der Türreichweite (1,6 m in main.ts) liegen, damit „E: betreten“ sofort erscheint. */
const DOOR_DIST = 1.2;

/** Läden in der Innenstadt: jeweils der Eingang, der der Stadtmitte am nächsten liegt. */
const SHOP_SPOTS = [['hospital', 'Krankenhaus'], ['police', 'Polizeiwache'], ['gun', 'Waffenladen'], ['dealer', 'Autohaus'], ['garage', 'Werkstatt'], ['bank', 'Bank']] as const;
let shopCache: TravelSpot[] | null = null;
function shopSpots(): TravelSpot[] {
  if (shopCache) return shopCache;
  const doors = TOWN_CHUNKS.flatMap(([cx, cz]) => chunkBrief(cx, cz).shops);
  return (shopCache = SHOP_SPOTS.flatMap(([kind, name]) => {
    const s = doors.filter((d) => d.kind === kind).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    return s ? [{ name, group: 'Stadt', x: s.x + s.nx * DOOR_DIST, z: s.z + s.nz * DOOR_DIST, heading: Math.atan2(-s.nx, -s.nz) }] : [];
  }));
}

/** Aufgang des Ringbahnhofs Ost (wie beim Aussteigen aus dem Ring 3 m zur Stadt hin); dahinter zweigt der Abstecher zum Hauptbahnhof ab. */
function ringOst(): TravelSpot {
  const st = ringLine().stations[0], o = Math.atan2(-st.ex, -st.ez);
  return { name: 'Ringbahn Ost (Abzweig)', group: 'Stadt', x: st.ex + Math.sin(o) * 3, z: st.ez + Math.cos(o) * 3, heading: o };
}

/** Schnellreise-Ziele (Pausenmenü), nach Gruppen: Stadt, eigene Immobilien, Flug und Militär, Ausflugsziele. */
export function travelSpots(properties: readonly (keyof typeof PROPERTIES)[], startX: number, startZ: number): TravelSpot[] {
  let beachZ = 700; // letzter trockener Sand: 24 m vor der Stelle, an der das Gelände unter den Meeresspiegel fällt
  for (let z = 500; z < 3000; z += 8) if (terrainHeight(ROAD_OFFSET + 12, z) < -0.2) { beachZ = z - 24; break; }
  const zr = ROAD_OFFSET - 8 * WILD_ROAD_SPACING, br = bridgeNear(zr, 0.1);
  const at = (group: string, name: string, x: number, z: number, heading: number): TravelSpot => ({ name, group, x, z, heading });
  return [
    at('Stadt', 'Stadtmitte', startX, startZ, 0),
    at('Stadt', 'Hauptbahnhof', HUB_X0 + 36, HUB_Z0 + 19, Math.PI), // vor dem Fahrkartenschalter
    at('Stadt', 'Hauptbahnhof Gleis 2 (Ringbahn)', stationX(STATIONS[HUB]) + 8, RAIL_Z + 4.5, 0), // Mittelbahnsteig, hier endet der Abstecher
    ringOst(),
    ...shopSpots(),
    ...properties.map((id) => { const d = propertyPos(id).door; return at('Zuhause', PROPERTIES[id].name, d.x + DOOR_DIST, d.z, Math.PI / 2); }),
    at('Flug und Militär', 'Flughafen', AIRPORT_DOOR.x, AIRPORT_DOOR.z, Math.PI),
    at('Flug und Militär', 'Stadtflughafen', FIELD_DOOR.x, FIELD_DOOR.z, Math.PI),
    at('Flug und Militär', 'Militärbasis (Tor)', BASE_GATES[0].x, BASE_GATES[0].z, Math.PI / 2),
    at('Ausflug', 'Strand', ROAD_OFFSET + 12, beachZ, 0),
    at('Ausflug', 'Pier', PIER_X, PIER_Z - 14, 0),
    at('Ausflug', 'Wüste', 2700, ROAD_OFFSET + 6, Math.PI / 2),
    at('Ausflug', 'Hügelland', -2400, ROAD_OFFSET + 6, -Math.PI / 2),
    at('Ausflug', 'Brücke über den Fluss', (br ? br.xc : riverCenter(zr)) - 60, zr + 3, Math.PI / 2),
    ...[{ name: 'Hafen Süd', b: HARBOR_BOARD }, ...SITES.map((s) => ({ name: s.name, b: SITE_BOARDS[s.id] }))].map(({ name, b }) => at('Umland', name, b.x + Math.sin(b.ry) * 7, b.z + Math.cos(b.ry) * 7, b.ry + Math.PI)),
    at('Ausflug', 'Tunnel', TUNNEL_X + 3, TUNNEL_Z + 135, Math.PI),
  ];
}
