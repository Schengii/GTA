/**
 * Navi: Weg entlang der Straßen von der Figur zur Markierung (rein, ohne DOM). In der Stadt über das Straßennetz
 * (`traffic/netRoute.ts`), im Umland entlang der Landstraßen (`ui/wildNav.ts`, meidet Vollsperrungen); Start oder Ziel im Umland
 * und das andere in der Stadt: Stadtweg bis zum Stadtrand, dort Umlandweg.
 */
import { netRoute, dirIndexOfHeading } from '../traffic/netRoute';
import { isWild } from '../traffic/wildAccess';
import { exitClosed, roadClosure } from '../traffic/trafficAI';
import { wildClosure } from '../traffic/wildClosure';
import { wildRoute } from './wildNav';

export interface NavPoint { x: number; z: number }
/** So oft wird der Weg neu berechnet (s). */
export const NAV_REFRESH = 0.5;

const dist = (a: NavPoint, b: NavPoint) => Math.hypot(a.x - b.x, a.z - b.z);

export const pathLength = (path: readonly NavPoint[]) => path.reduce((s, p, i) => (i ? s + dist(path[i - 1], p) : 0), 0);

/** Himmelsrichtung zum nächsten Routenpunkt, für einen knappen HUD-Hinweis. */
export function routeDirection(path: readonly NavPoint[]): string | null {
  if (path.length < 2) return null;
  const a = path[0], b = path[1];
  const angle = (Math.atan2(b.x - a.x, b.z - a.z) + Math.PI * 2) % (Math.PI * 2);
  return ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][Math.round(angle / (Math.PI / 4)) % 8];
}

/** `heading`: Blickrichtung beim Fahren (dann kein sofortiges Wenden), `null` zu Fuß. */
/** Schrittweite (m), mit der der Stadtrand auf der Luftlinie gesucht wird. */
const EDGE_STEP = 25;
/** Erster Punkt auf der Strecke a→b im Umland und der Punkt davor (Stadtrand); null, wenn sie nie ins Umland kommt. */
function cityEdge(a: NavPoint, b: NavPoint): { city: NavPoint; wild: NavPoint } | null {
  const n = Math.max(1, Math.ceil(dist(a, b) / EDGE_STEP));
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n };
    if (isWild(p.x, p.z)) return { city: prev, wild: p };
    prev = p;
  }
  return null;
}

export function navPath(px: number, pz: number, tx: number, tz: number, heading: number | null): NavPoint[] {
  const from = { x: px, z: pz }, to = { x: tx, z: tz };
  const wildFrom = isWild(px, pz), wildTo = isWild(tx, tz);
  if (wildFrom && wildTo) return wildRoute(from, to, wildClosure.stretches);
  if (wildFrom || wildTo) {
    const e = wildFrom ? cityEdge(to, from) : cityEdge(from, to);
    if (!e) return [from, to];
    if (wildTo) return [...navPath(px, pz, e.city.x, e.city.z, heading), ...wildRoute(e.wild, to, wildClosure.stretches)];
    return [...wildRoute(from, e.wild, wildClosure.stretches), ...navPath(e.city.x, e.city.z, tx, tz, null)];
  }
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
