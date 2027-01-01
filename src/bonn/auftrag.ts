/** Fahrende Ziele der Missionen auf Bonner Straßen (rein, nachgeladen mit `gameplay/storyActors.ts`): Startplatz, Fluchtziel, Verfolger und Fahrweise statt des Straßenrasters der alten Stadt. */
import type { ChunkManager } from '../world/chunkManager';
import { driveRoute, type RouteState } from '../traffic/autodrive';
import type { Vehicle } from '../vehicles/vehicle';
import { bonnTown, inBonn } from './region';

interface P2 { x: number; z: number }
export const aufBonn = (x: number, z: number) => bonnTown.map !== null && !!bonnTown.drive && inBonn(x, z);

/** Platz auf der rechten Spur am Anfang des Wegs nach `to`, in Fahrtrichtung; `frei` prüft Haus und Wagen, notfalls geht es ein Stück weiter vor. */
export function startplatz(x: number, z: number, to: P2, frei: (x: number, z: number) => boolean): P2 & { h: number } {
  const l = bonnTown.drive!(bonnTown.map!, { x, z }, to, null); let weg = 0;
  for (let i = 0; i + 1 < l.length && weg < 40; i++) { const a = l[i], b = l[i + 1], d = Math.hypot(b.x - a.x, b.z - a.z); if (d > 0.5 && frei(a.x, a.z)) return { x: a.x, z: a.z, h: Math.atan2(b.x - a.x, b.z - a.z) }; weg += d; }
  const a = l[0], b = l[1] ?? to; return { x: a.x, z: a.z, h: Math.atan2(b.x - a.x, b.z - a.z) };
}
/** Fluchtziel 300 bis 650 m entfernt, möglichst vom Spieler weg. */
export function fluchtziel(x: number, z: number, p: P2, rnd: () => number): P2 {
  let best: P2 | null = null, score = -Infinity;
  for (let i = 0; i < 6; i++) { const q = bonnTown.spot!(bonnTown.map!, x, z, 300, 650, rnd); if (!q) continue; const s = Math.hypot(q.x - p.x, q.z - p.z) + rnd() * 80; if (s > score) { score = s; best = q; } }
  return best ?? { x, z };
}
/** Startplatz eines Verfolgers: auf einer Straße in der Nähe, nicht vor den Augen des Spielers. */
export const verfolger = (v: P2, p: P2, frei: (x: number, z: number) => boolean, rnd: () => number) => bonnTown.spawn!(bonnTown.map!, v.x, v.z, [90, 190], (x, z) => Math.hypot(x - p.x, z - p.z) > 60 && frei(x, z), rnd);
/** Nächste Stelle auf dem Weg, an der ein festgefahrener Wagen ungesehen weiterfährt. */
export const weiter = (v: P2, to: P2): P2 => { const l = bonnTown.drive!(bonnTown.map!, v, to, null); return l.find((q) => Math.hypot(q.x - v.x, q.z - v.z) > 12) ?? to; };

/** Fahren wie ein Einsatzwagen auf der Fahrspur (Ampeln zählen nicht, andere machen Platz); ohne Bonner Verkehr nach Wegpunkten. */
export function fahre(v: Vehicle, st: RouteState, x: number, z: number, stop: number, dt: number, world: ChunkManager | null, others: Vehicle[] | undefined, jagd: boolean): number {
  if (bonnTown.einsatz && inBonn(v.x, v.z)) { const d = bonnTown.einsatz(v, st, x, z, stop, dt, world, jagd); if (d !== null) return d; }
  return driveRoute(v, st, x, z, stop, dt, world, others);
}
