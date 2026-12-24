import { PROPERTIES, propertyPos } from '../gameplay/home';
import { PIER_X, PIER_Z, PLANT, REST, ROAD_OFFSET, SEA_LEVEL, TUNNEL_X, TUNNEL_Z, WILD_ROAD_SPACING, bridgeNear, riverCenter, terrainHeight } from './terrain';
import { generateChunk } from './city';
import { BLOCK, CELL, ROAD } from './dims';
import { HUB, RAIL_Z, STATIONS, stationX } from './rail';
import { ringLine } from './ringLine';
import { AIRPORT_DOOR } from './airport';
import { FIELD_DOOR } from './airfield';
import { BASE_GATES } from './military';
import { ZOB_CENTER, ZOB_Z0 } from './busStation';
import { FERRIS, LIGHTHOUSE, TV_TOWER } from './landmarkSpots';
import { GATE } from './powerPlant';
import { RIVER_I } from './river';
import { rockSpots } from './umlandSpots';

/** `heading` = Blickrichtung (0 = +z); die Kamera steht rund 5 m dahinter, dort darf keine Wand sein. */
export interface TravelSpot { name: string; group: string; x: number; z: number; heading: number }

/** Abstand vor der Tür; muss unter der Türreichweite (1,6 m in main.ts) liegen, damit „E: betreten“ sofort erscheint. */
const DOOR_DIST = 1.2;

/** Gebäude in der Innenstadt: jeweils der Eingang, der der Stadtmitte am nächsten liegt. */
const SHOP_SPOTS = [
  ['station', 'Hauptbahnhof', 'Verkehr'],
  ['hospital', 'Krankenhaus', 'Ämter und Wachen'], ['police', 'Polizeiwache', 'Ämter und Wachen'], ['fire', 'Feuerwache', 'Ämter und Wachen'],
  ['rescue', 'Rettungswache', 'Ämter und Wachen'], ['fbi', 'FBI-Hauptquartier', 'Ämter und Wachen'], ['prison', 'Gefängnis', 'Ämter und Wachen'],
  ['gun', 'Waffenladen', 'Läden und Freizeit'], ['dealer', 'Autohaus', 'Läden und Freizeit'], ['garage', 'Werkstatt', 'Läden und Freizeit'], ['bank', 'Bank', 'Läden und Freizeit'],
  ['jewelry', 'Juwelier', 'Läden und Freizeit'], ['realtor', 'Makler', 'Läden und Freizeit'], ['hotel', 'Hotel', 'Läden und Freizeit'], ['cafe', 'Café', 'Läden und Freizeit'],
  ['gym', 'Fitnessstudio', 'Läden und Freizeit'], ['library', 'Bibliothek', 'Läden und Freizeit'], ['church', 'Kirche', 'Läden und Freizeit'],
] as const;
let cityCache: TravelSpot[] | null = null;
function citySpots(): TravelSpot[] {
  if (cityCache) return cityCache;
  const chunks: ReturnType<typeof generateChunk>[] = [];
  for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) chunks.push(generateChunk(cx, cz));
  const nearest = <T extends { x: number; z: number }>(list: T[]): T | undefined => list.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  const out: TravelSpot[] = [];
  const gate = nearest(chunks.flatMap((d) => (d.furniture ?? []).filter((f) => f.model === 'Marktportal')));
  if (gate) out.push({ name: 'Marktplatz', group: 'Stadt', x: gate.x + Math.sin(gate.ry) * 0.4, z: gate.z + Math.cos(gate.ry) * 0.4, heading: gate.ry + Math.PI });
  for (const [kind, name, group] of SHOP_SPOTS) {
    const s = nearest(chunks.flatMap((d) => d.shops.filter((o) => o.kind === kind)));
    const dist = kind === 'station' ? 0.5 : DOOR_DIST; // die Bahnhofshalle grenzt an die Fahrbahn
    if (s) out.push({ name, group, x: s.x + s.nx * dist, z: s.z + s.nz * dist, heading: Math.atan2(-s.nx, -s.nz) });
  }
  return (cityCache = out);
}

/** Schnellreise-Ziele (Pausenmenü), nach Gruppen am Stück; die Reihenfolge ist die im Menü. */
export function travelSpots(properties: readonly (keyof typeof PROPERTIES)[], startX: number, startZ: number): TravelSpot[] {
  const beachX = PIER_X - 60;
  let beachZ = PIER_Z; // letzter trockener Sand: 14 m vor der Stelle, an der das Gelände unter den Meeresspiegel fällt
  for (let z = PIER_Z - 80; z < PIER_Z + 200; z += 2) if (terrainHeight(beachX, z) < SEA_LEVEL) { beachZ = z - 14; break; }
  const zr = ROAD_OFFSET - 8 * WILD_ROAD_SPACING, br = bridgeNear(zr, 0.1);
  const at = (group: string, name: string, x: number, z: number, heading: number): TravelSpot => ({ name, group, x, z, heading });
  const to = (group: string, name: string, x: number, z: number, tx: number, tz: number) => at(group, name, x, z, Math.atan2(tx - x, tz - z)); // Blick auf (tx, tz)
  const city = citySpots(), of = (group: string) => city.filter((s) => s.group === group);
  const ring = ringLine().stations[0]; // Aufgang des Ringbahnhofs Ost, dahinter zweigt der Abstecher zum Hauptbahnhof ab
  const in3 = Math.hypot(ring.ex, ring.ez) / 3;
  const arch = rockSpots().filter((r) => r.kind === 'bogen').sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  return [
    to('Stadt', 'Stadtmitte', startX - ROAD - 3.4, startZ - 8, TV_TOWER.x, TV_TOWER.z), // Ecke gegenüber dem Startpunkt: am Start stehen Baum und Markise im Bild
    at('Stadt', 'Fernsehturm', TV_TOWER.x, TV_TOWER.z + 18, Math.PI),
    ...of('Stadt'),
    at('Stadt', 'Stadtfluss', RIVER_I * CELL + 2, BLOCK / 2, Math.PI / 2),
    ...of('Verkehr'),
    at('Verkehr', 'Hauptbahnhof Gleis 2', stationX(STATIONS[HUB]) + 8, RAIL_Z + 4.5, 0), // Mittelbahnsteig, hier endet der Abstecher
    at('Verkehr', 'Busbahnhof', ZOB_CENTER.x - 2, ZOB_Z0 + 1, 0),
    to('Verkehr', 'Ringbahn Ost', ring.ex - ring.ex / in3, ring.ez - ring.ez / in3, ring.ex, ring.ez), // 3 m zur Stadt hin
    at('Verkehr', 'Flughafen', AIRPORT_DOOR.x, AIRPORT_DOOR.z - 6, Math.PI),
    at('Verkehr', 'Stadtflughafen', FIELD_DOOR.x, FIELD_DOOR.z - 6.2, Math.PI - 0.5), // schräg: vor der Tür steht eine Stütze
    ...of('Ämter und Wachen'),
    at('Ämter und Wachen', 'Militärbasis (Tor)', BASE_GATES[0].x, BASE_GATES[0].z, Math.PI / 2),
    at('Ämter und Wachen', 'Kraftwerk (Tor)', (GATE.x0 + GATE.x1) / 2, PLANT.z1 + 7, Math.PI),
    ...of('Läden und Freizeit'),
    ...properties.map((id) => { const d = propertyPos(id).door; return at('Zuhause', PROPERTIES[id].name, d.x + d.side * DOOR_DIST, d.z, -d.side * Math.PI / 2); }),
    at('Ausflug', 'Strand', beachX, beachZ, 0),
    at('Ausflug', 'Pier', PIER_X, PIER_Z - 14, 0),
    at('Ausflug', 'Riesenrad', FERRIS.x, FERRIS.z - 18, 0),
    to('Ausflug', 'Leuchtturm', LIGHTHOUSE.x - 8, LIGHTHOUSE.z - 24, LIGHTHOUSE.x, LIGHTHOUSE.z),
    to('Ausflug', 'Raststätte', REST.x0 + 34, REST.z0 + 30, 1990, 280),
    at('Ausflug', 'Wüste', 2700, ROAD_OFFSET + 6, Math.PI / 2),
    ...(arch ? [to('Ausflug', 'Felsbogen', arch.x + Math.sin(arch.ry) * 34, arch.z + Math.cos(arch.ry) * 34, arch.x, arch.z)] : []),
    at('Ausflug', 'Hügelland', -2400, ROAD_OFFSET + 6, -Math.PI / 2),
    at('Ausflug', 'Brücke über den Fluss', (br ? br.xc : riverCenter(zr)) - 60, zr + 6, Math.PI / 2),
    at('Ausflug', 'Tunnel', TUNNEL_X + 6, TUNNEL_Z + 135, Math.PI),
  ];
}
