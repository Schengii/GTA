/**
 * Ausgebaute Orte im Umland (rein, im Start-Bundle): Rechtecke, die das Gelände (`terrain.ts`) auf die Höhe der Landstraße am
 * Punkt (`ax`, `az`) einebnet. Jede Fläche liegt in einem einzigen Chunk. Aufbau: `restStop.ts`, `rural.ts`, `quarry.ts`.
 */
export type SiteId = 'rast' | 'dorf' | 'hof' | 'camp' | 'saege' | 'kies';
export interface Site { id: SiteId; name: string; x0: number; x1: number; z0: number; z1: number; ax: number; az: number }

export const SITES: readonly Site[] = [
  { id: 'rast', name: 'Raststätte', x0: 1931, x1: 2003, z0: 272, z1: 332, ax: 1919, az: 297 },
  { id: 'dorf', name: 'Oberbach', x0: 79, x1: 179, z0: -1422, z1: -1350, ax: 129, az: -1433 },
  { id: 'hof', name: 'Lindenhof', x0: -400, x1: -328, z0: -1409, z1: -1309, ax: -317, az: -1359 },
  { id: 'camp', name: 'Campingplatz Flussblick', x0: 637, x1: 737, z0: -1422, z1: -1350, ax: 687, az: -1433 },
  { id: 'saege', name: 'Sägewerk Tann', x0: -1422, x1: -1350, z0: 544, z1: 644, ax: -1433, az: 594 },
  { id: 'kies', name: 'Kieswerk Ost', x0: 1584, x1: 1722, z0: 811, z1: 891, ax: 1648, az: 799 },
];
type Pad = { id: SiteId; x0: number; x1: number; z0: number; z1: number; kind: 'asphalt' | 'gravel' };
const pad = (id: SiteId, kind: Pad['kind'], x0: number, x1: number, z0: number, z1: number): Pad => ({ id, kind, x0, x1, z0, z1 });
/** Befestigte Teile der Orte samt Zufahrt von der Landstraße: dort wächst kein Gras und die Reifen greifen besser. */
export const SITE_PADS: readonly Pad[] = [
  pad('rast', 'asphalt', 1918, 1932, 290.5, 303.5), pad('rast', 'asphalt', 1931, 2003, 272, 332),
  pad('dorf', 'asphalt', 126, 132, -1429, -1402), pad('dorf', 'asphalt', 112, 146, -1404, -1398), pad('dorf', 'asphalt', 112, 118, -1398, -1376), pad('dorf', 'asphalt', 140, 146, -1398, -1376), pad('dorf', 'asphalt', 112, 146, -1376, -1370),
  pad('hof', 'gravel', -336, -321, -1363, -1355), pad('hof', 'gravel', -374, -336, -1379, -1339),
  pad('camp', 'gravel', 684, 690, -1429, -1404), pad('camp', 'gravel', 650, 724, -1404, -1399), pad('camp', 'gravel', 650, 655, -1399, -1366), pad('camp', 'gravel', 719, 724, -1399, -1366), pad('camp', 'gravel', 650, 724, -1366, -1361),
  pad('saege', 'gravel', -1429, -1420, 589, 599), pad('saege', 'gravel', -1420, -1352, 546, 642),
  pad('kies', 'gravel', 1711, 1721, 803, 834), pad('kies', 'gravel', 1586, 1721, 834, 889),
];
export const sitePadAt = (x: number, z: number, m = 0): Pad | null => SITE_PADS.find((p) => x >= p.x0 - m && x <= p.x1 + m && z >= p.z0 - m && z <= p.z1 + m) ?? null;
export const siteById = (id: SiteId) => SITES.find((s) => s.id === id)!;
const boxDist = (b: Site, x: number, z: number) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
/** Abstand zum nächsten Ort (0 auf seiner Fläche). */
export function siteDist(x: number, z: number): number {
  let d = Infinity;
  for (const s of SITES) d = Math.min(d, boxDist(s, x, z));
  return d;
}
/** Ort, auf dessen Fläche (mit `m` Metern Rand) der Punkt liegt. */
export const siteAt = (x: number, z: number, m = 0): Site | null => SITES.find((s) => x >= s.x0 - m && x <= s.x1 + m && z >= s.z0 - m && z <= s.z1 + m) ?? null;
export const distToSite = boxDist;
/** Tafel mit den Aufträgen des Ortes (Marker der Umland-Aufträge, `gameplay/landJobs.ts`). */
export const SITE_BOARDS: Record<SiteId, { x: number; z: number; ry: number }> = {
  rast: { x: 1968.5, z: 287.4, ry: 0 },
  dorf: { x: 121.5, z: -1405.6, ry: Math.PI },
  hof: { x: -339, z: -1365.4, ry: 0 },
  camp: { x: 694.5, z: -1405.6, ry: Math.PI },
  saege: { x: -1414, z: 602.5, ry: -Math.PI / 2 },
  kies: { x: 1706.5, z: 846, ry: Math.PI / 2 },
};
/** Auftragstafel am Hafen vor der Hafenmeisterei; Leuchtmast der Raststätte. */
export const HARBOR_BOARD = { x: 224.6, z: 835.5, ry: Math.PI / 2 }, REST_PYLON = { x: 1936, z: 277 };
/** Orte im Ackerland: Mitte und halbe Maße samt Rand. Dort endet der Acker (`fields.ts` und Geländeshader rechnen gleich). */
export const FIELD_GAPS = (['hof', 'camp', 'saege'] as const).map((id) => { const s = siteById(id); return { x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2, hx: (s.x1 - s.x0) / 2 + 4, hz: (s.z1 - s.z0) / 2 + 4 }; });
