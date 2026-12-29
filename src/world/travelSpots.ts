import { PROPERTIES, propertyPos } from '../gameplay/home';
import { PIER_X, PIER_Z, PLANT, REST, ROAD_OFFSET, SEA_LEVEL, TUNNEL_X, TUNNEL_Z, WILD_ROAD_SPACING, bridgeNear, riverCenter, terrainHeight } from './terrain';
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
import { bonnSpots } from '../bonn/sights';

/** `heading` = Blickrichtung (0 = +z); die Kamera steht rund 5 m dahinter, dort darf keine Wand sein. */
export interface TravelSpot { name: string; group: string; x: number; z: number; heading: number }

/** Abstand vor der Tür (die Bahnhofshalle grenzt an die Fahrbahn: 0,5); muss unter der Türreichweite (1,6 m in main.ts) liegen, damit „E: betreten“ sofort erscheint. */
export const DOOR_DIST = 1.2;

/**
 * Gebäude in der Innenstadt: jeweils der Eingang, der der Stadtmitte am nächsten liegt, mit Abstand `DOOR_DIST`. Fest eingetragen, weil die
 * Suche halbe Stadtteile erzeugt (das Menü hing beim ersten Öffnen über eine Sekunde); `travelSpots.test.ts` vergleicht mit der Stadt.
 */
const CITY: readonly (readonly [group: string, name: string, x: number, z: number, heading: number])[] = [
  ['Stadt', 'Marktplatz', -150, -16.2, Math.PI],
  ['Verkehr', 'Hauptbahnhof', -24, 247.25, 0],
  ['Ämter und Wachen', 'Krankenhaus', -154, -83.6, Math.PI],
  ['Ämter und Wachen', 'Polizeiwache', 160, -85, Math.PI],
  ['Ämter und Wachen', 'Feuerwache', -76.2, 208, -Math.PI / 2],
  ['Ämter und Wachen', 'Rettungswache', 47.8, 208, -Math.PI / 2],
  ['Ämter und Wachen', 'FBI-Hauptquartier', -100, -163.8, Math.PI],
  ['Ämter und Wachen', 'Gefängnis', 272, -279.6, Math.PI],
  ['Läden und Freizeit', 'Waffenladen', -50, -246.99, 0],
  ['Läden und Freizeit', 'Autohaus', 169.05, -174, -Math.PI / 2],
  ['Läden und Freizeit', 'Werkstatt', 106.93, 322, -Math.PI / 2],
  ['Läden und Freizeit', 'Bank', -123.1, -26, Math.PI / 2],
  ['Läden und Freizeit', 'Juwelier', 47.5, 71, -Math.PI / 2],
  ['Läden und Freizeit', 'Makler', 125.1, 71.4, Math.PI / 2],
  ['Läden und Freizeit', 'Hotel', -14.9, -150, -Math.PI / 2],
  ['Läden und Freizeit', 'Café', -171.5, 100.1, Math.PI],
  ['Läden und Freizeit', 'Fitnessstudio', 164.5, -144.4, Math.PI],
  ['Läden und Freizeit', 'Bibliothek', -174, 539.1, Math.PI],
  ['Läden und Freizeit', 'Kirche', -50, -140.7, Math.PI],
];

/** Alle Ziele des Menüs: die Spielwelt und die Hauptstadt Bonn. */
export const allSpots = (...a: Parameters<typeof travelSpots>): TravelSpot[] => [...travelSpots(...a), ...bonnSpots()];

/** Schnellreise-Ziele (Pausenmenü), nach Gruppen am Stück; die Reihenfolge ist die im Menü. */
export function travelSpots(properties: readonly (keyof typeof PROPERTIES)[], startX: number, startZ: number): TravelSpot[] {
  const beachX = PIER_X - 60;
  let beachZ = PIER_Z; // letzter trockener Sand: 14 m vor der Stelle, an der das Gelände unter den Meeresspiegel fällt
  for (let z = PIER_Z - 80; z < PIER_Z + 200; z += 2) if (terrainHeight(beachX, z) < SEA_LEVEL) { beachZ = z - 14; break; }
  const zr = ROAD_OFFSET - 8 * WILD_ROAD_SPACING, br = bridgeNear(zr, 0.1);
  const at = (group: string, name: string, x: number, z: number, heading: number): TravelSpot => ({ name, group, x, z, heading });
  const to = (group: string, name: string, x: number, z: number, tx: number, tz: number) => at(group, name, x, z, Math.atan2(tx - x, tz - z)); // Blick auf (tx, tz)
  const of = (group: string) => CITY.filter((s) => s[0] === group).map((s) => at(...s));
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
    ...properties.map((id) => { const d = propertyPos(id).door; return at('Zuhause', PROPERTIES[id].name, d.x + d.nx * DOOR_DIST, d.z + d.nz * DOOR_DIST, Math.atan2(-d.nx, -d.nz)); }),
    at('Ausflug', 'Strand', beachX, beachZ, 0),
    at('Ausflug', 'Pier', PIER_X, PIER_Z - 14, 0),
    at('Ausflug', 'Riesenrad', FERRIS.x, FERRIS.z - 18, 0),
    to('Ausflug', 'Leuchtturm', LIGHTHOUSE.x - 8, LIGHTHOUSE.z - 24, LIGHTHOUSE.x, LIGHTHOUSE.z),
    to('Ausflug', 'Raststätte', REST.x0 + 34, REST.z0 + 30, 1990, 280),
    at('Ausflug', 'Wüste', 2700, ROAD_OFFSET + 6, Math.PI / 2),
    ...(arch ? [to('Ausflug', 'Felsbogen', arch.x + Math.sin(arch.ry) * 34, arch.z + Math.cos(arch.ry) * 34, arch.x, arch.z)] : []),
    at('Ausflug', 'Hügelland', -1750, ROAD_OFFSET + 6, -Math.PI / 2),
    at('Ausflug', 'Brücke über den Fluss', (br ? br.xc : riverCenter(zr)) - 60, zr + 6, Math.PI / 2),
    at('Ausflug', 'Tunnel', TUNNEL_X + 6, TUNNEL_Z + 135, Math.PI),
  ];
}
