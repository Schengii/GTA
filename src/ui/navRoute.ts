/**
 * Navi: Weg entlang der Straßen von der Figur zur Markierung (rein, ohne DOM). In der Stadt über das Straßennetz
 * (`traffic/netRoute.ts`), mit Start oder Ziel im Umland als Luftlinie (dort gibt es kein Raster).
 */
import { netRoute, dirIndexOfHeading } from '../traffic/netRoute';
import { isWild } from '../traffic/wildAccess';
import { exitClosed, roadClosure } from '../traffic/trafficAI';

export interface NavPoint { x: number; z: number }
/** So oft wird der Weg neu berechnet (s). */
export const NAV_REFRESH = 0.5;

const dist = (a: NavPoint, b: NavPoint) => Math.hypot(a.x - b.x, a.z - b.z);

export const pathLength = (path: readonly NavPoint[]) => path.reduce((s, p, i) => (i ? s + dist(path[i - 1], p) : 0), 0);

/** `heading`: Blickrichtung beim Fahren (dann kein sofortiges Wenden), `null` zu Fuß. */
export function navPath(px: number, pz: number, tx: number, tz: number, heading: number | null): NavPoint[] {
  const from = { x: px, z: pz }, to = { x: tx, z: tz };
  if (isWild(px, pz) || isWild(tx, tz)) return [from, to];
  const dir = heading === null ? -1 : dirIndexOfHeading(heading), shut = roadClosure.at;
  let nodes = shut && !shut(tx, tz) ? netRoute(px, pz, tx, tz, dir, (i, j, dx, dz) => exitClosed(i, j, { dx, dz }, shut)) : [];
  if (!nodes.length) nodes = netRoute(px, pz, tx, tz, dir); // keine Sperre, Ziel darin oder nur durch sie erreichbar
  // Erste und letzte Kreuzung weglassen, wenn Figur bzw. Ziel schon auf dem Abschnitt dahinter liegen (sonst Haken zurück)
  const between = (p: NavPoint, a: NavPoint, b: NavPoint) => dist(p, b) < dist(a, b);
  if (nodes.length > 1 && between(from, nodes[0], nodes[1])) nodes.shift();
  if (nodes.length > 1 && between(to, nodes[nodes.length - 1], nodes[nodes.length - 2])) nodes.pop();
  return [from, ...nodes, to];
}

/** Merkt sich den Weg und berechnet ihn nur in Abständen oder bei neuem Ziel neu. */
export function createNav() {
  let path: NavPoint[] = [], age = 0, key = '';
  return (dt: number, px: number, pz: number, target: NavPoint | null, heading: number | null): NavPoint[] | null => {
    if (!target) { path = []; key = ''; return null; }
    const k = `${target.x},${target.z}`;
    age += dt;
    if (k !== key || age >= NAV_REFRESH) { path = navPath(px, pz, target.x, target.z, heading); key = k; age = 0; }
    else path[0] = { x: px, z: pz }; // Anfang folgt der Figur
    return path;
  };
}
