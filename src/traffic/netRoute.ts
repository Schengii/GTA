import { CELL } from '../world/city';
import { segmentFrom } from '../world/network';
import { overpassAxis } from '../world/overpass';
import { ROAD_CENTER, intersectionCenter } from './trafficAI';

/**
 * Routenplanung für Einsatzwagen über das Straßennetz (`world/network.ts`): kürzester Weg über Kreuzungen, der gesperrte Abschnitte
 * (Absperrungen) und Sackgassen umfährt. Einsatzwagen dürfen Einbahnstraßen auch gegen die Richtung nutzen.
 * Rein und ohne DOM; die Suche läuft nur beim Berechnen einer Route (Dijkstra über Kreuzung und Fahrtrichtung).
 */
type Pt = { x: number; z: number };

const DIRS: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Zusatzkosten (in Abschnitten) für eine Kurve bzw. ein Wenden: gerade Wege sind schneller zu fahren. */
const TURN_COST = 0.4, UTURN_COST = 6;
/** Ränder um das Rechteck von Start und Ziel (in Kreuzungen), in dem Umwege gesucht werden. */
const MARGIN = 5;

/** Darf ein Einsatzwagen vom Knoten (i, j) in Richtung (dx, dz) bis zur nächsten Kreuzung fahren? */
export function passableForEmergency(i: number, j: number, dx: number, dz: number): boolean {
  const t = segmentFrom(i, j, dx, dz).type;
  return t === 'main' || t === 'side' || t === 'oneway';
}

export const nodeIndex = (x: number, z: number): [number, number] => [Math.round((x - ROAD_CENTER) / CELL), Math.round((z - ROAD_CENTER) / CELL)];

/** Richtungsindex (0 bis 3) zu einem Blickwinkel (heading 0 = +z). */
export function dirIndexOfHeading(heading: number): number {
  const dx = Math.sin(heading), dz = Math.cos(heading);
  let best = 0, bestDot = -2;
  DIRS.forEach(([ex, ez], k) => { const d = ex * dx + ez * dz; if (d > bestDot) { bestDot = d; best = k; } });
  return best;
}

/** Kleiner Binär-Heap für die Suche (Priorität = Kosten). */
class Heap {
  private a: { k: number; c: number }[] = [];
  get size() { return this.a.length; }
  push(k: number, c: number) {
    const a = this.a; a.push({ k, c });
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].c <= a[i].c) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop(): { k: number; c: number } {
    const a = this.a, top = a[0], last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l].c < a[m].c) m = l;
        if (r < a.length && a[r].c < a[m].c) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

/**
 * Kürzester Weg von der Kreuzung nahe (ax, az) zur Kreuzung nahe (bx, bz). `startDir` (Richtungsindex) verbietet am Start das sofortige
 * Wenden. Liefert die Kreuzungsmitten einschließlich Start und Ziel; leer, wenn das Ziel nicht erreichbar ist (kommt im
 * zusammenhängenden Netz nicht vor). `avoid` schließt zusätzliche Abschnitte aus (Navi: Vollsperrung; Einsatzwagen fahren durch).
 */
export function netRoute(ax: number, az: number, bx: number, bz: number, startDir = -1, avoid?: (i: number, j: number, dx: number, dz: number) => boolean): Pt[] {
  const [i0, j0] = nodeIndex(ax, az), [i1, j1] = nodeIndex(bx, bz);
  if (i0 === i1 && j0 === j1) return [intersectionCenter(i0, j0)];
  const lo = { i: Math.min(i0, i1) - MARGIN, j: Math.min(j0, j1) - MARGIN };
  const W = Math.abs(i1 - i0) + 2 * MARGIN + 1, H = Math.abs(j1 - j0) + 2 * MARGIN + 1;
  const key = (i: number, j: number, d: number) => (((i - lo.i) * H + (j - lo.j)) * 4) + d;
  const dist = new Float64Array(W * H * 4).fill(Infinity), prev = new Int32Array(W * H * 4).fill(-1);
  const heap = new Heap();
  // Start: in jede Richtung losfahren, außer zurück
  const startBlock = startDir >= 0 ? startDir ^ 1 : -1; // DIRS ist paarweise gegenläufig (0/1, 2/3)
  for (let d = 0; d < 4; d++) {
    if (d === startBlock || !passableForEmergency(i0, j0, DIRS[d][0], DIRS[d][1]) || avoid?.(i0, j0, DIRS[d][0], DIRS[d][1])) continue;
    const ni = i0 + DIRS[d][0], nj = j0 + DIRS[d][1];
    if (ni < lo.i || ni >= lo.i + W || nj < lo.j || nj >= lo.j + H) continue;
    const c = 1 + (startDir >= 0 && d !== startDir ? TURN_COST : 0);
    const k = key(ni, nj, d);
    if (c < dist[k]) { dist[k] = c; prev[k] = -2; heap.push(k, c); }
  }
  let goal = -1;
  while (heap.size) {
    const { k, c } = heap.pop();
    if (c > dist[k]) continue;
    const d = k & 3, cell = k >> 2, i = lo.i + Math.floor(cell / H), j = lo.j + (cell % H);
    if (i === i1 && j === j1) { goal = k; break; }
    const bridge = overpassAxis(i, j) !== null; // auf und unter einer Überführung geht es nur geradeaus
    for (let e = 0; e < 4; e++) {
      if (bridge && e !== d) continue;
      if (!passableForEmergency(i, j, DIRS[e][0], DIRS[e][1]) || avoid?.(i, j, DIRS[e][0], DIRS[e][1])) continue;
      const ni = i + DIRS[e][0], nj = j + DIRS[e][1];
      if (ni < lo.i || ni >= lo.i + W || nj < lo.j || nj >= lo.j + H) continue;
      const nc = c + 1 + (e === d ? 0 : e === (d ^ 1) ? UTURN_COST : TURN_COST);
      const nk = key(ni, nj, e);
      if (nc < dist[nk]) { dist[nk] = nc; prev[nk] = k; heap.push(nk, nc); }
    }
  }
  if (goal < 0) return [];
  const out: Pt[] = [];
  for (let k = goal; k !== -2 && k !== -1; k = prev[k]) {
    const cell = k >> 2;
    out.push(intersectionCenter(lo.i + Math.floor(cell / H), lo.j + (cell % H)));
  }
  out.push(intersectionCenter(i0, j0));
  return out.reverse();
}
