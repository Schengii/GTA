/** Straßenrennen in Bonn (nachgeladen mit dem Verkehr): Rundkurse über echte Straßen, Startplätze der Gegner und ihr Fahrer. Aufgerufen über `bonnTown.rennen` aus `gameplay/missions.ts` und `gameplay/race.ts`. */
import type { ChunkManager } from '../world/chunkManager';
import type { Vehicle } from '../vehicles/vehicle';
import { Way, WayFlag } from './mapFormat';
import { bonnTown } from './region';
import type { P2 } from './roadGraph';
import { type BonnTown, strassenHoehe } from './town';

/** Rundkurse: Straßennamen mit einer Stelle darauf, in Fahrtrichtung. Das Ziel ist wieder der erste Punkt; den Weg dazwischen wählt jeder selbst. */
export const KURSE: readonly { name: string; punkte: readonly [string, number, number][] }[] = [
  { name: 'Regierungsviertel', punkte: [['Willy-Brandt-Allee', -8769, 1594], ['Friedrich-Ebert-Allee', -8151, 2511], ['Petra-Kelly-Allee', -7610, 2198], ['Franz-Josef-Strauß-Allee', -7832, 1980]] },
  { name: 'Zwei Rheinbrücken', punkte: [['Belderberg', -9743, -516], ['Sankt Augustiner Straße', -8292, -1663], ['Graurheindorfer Straße', -10511, -1902], ['Welschnonnenstraße', -9931, -938]] },
  { name: 'Südstadt und Kessenich', punkte: [['Reuterstraße', -9772, 1184], ['Hausdorffstraße', -9518, 2240], ['Lotharstraße', -10119, 1500], ['Bonner Talweg', -9864, 863]] },
  { name: 'Venusberg', punkte: [['Trierer Straße', -11089, 1647], ['Haager Weg', -10615, 3501], ['Robert-Koch-Straße', -10813, 1717], ['Clemens-August-Straße', -10956, 1112]] },
  { name: 'Hardtberg', punkte: [['Rochusstraße', -13166, 1298], ['Provinzialstraße', -12422, 1792], ['Villemombler Straße', -13115, 2067], ['Derlestraße', -14108, 2021]] },
  { name: 'Bad Godesberg', punkte: [['Burgstraße', -6665, 5418], ['Koblenzer Straße', -5516, 6039], ['Rheinallee', -5211, 4678], ['Friesdorfer Straße', -6543, 5154]] },
  { name: 'Nordstadt', punkte: [['Kaiser-Karl-Ring', -10762, -1364], ['Bornheimer Straße', -11478, -785], ['Lievelingsweg', -11861, -1283], ['Kölnstraße', -11313, -1835]] },
  { name: 'Beuel', punkte: [['Konrad-Adenauer-Platz', -8915, -807], ['Siegburger Straße', -7204, -1412], ['Sankt Augustiner Straße', -8292, -1663]] },
];
/** Bis zu diesem Abstand (m) vom Startmarker beginnt ein Rundkurs; näher als `ZU_NAH` liegt kein erster Checkpoint. */
const NAH = 1100, ZU_NAH = 150;
export interface Strecke { name: string; punkte: P2[]; /** Straßenmeter vom Start bis ins Ziel */ lang: number }

/** Stelle eines Kurspunkts mitten auf der genannten Straße; null, wenn es sie dort nicht gibt. */
export const kurspunkt = (t: BonnTown, [name, x, z]: readonly [string, number, number]): P2 | null => { const s = t.drive.snap(x, z, 60, (w) => w.name === name && !(w.flags & (WayFlag.tunnel | WayFlag.bruecke))); return s && { x: s.x, z: s.z }; };
/** Straßenmeter zwischen zwei Stellen, unendlich ohne Weg. */
export function strassenmeter(t: BonnTown, a: P2, b: P2): number { const r = t.drive.route(a, b, null); let l = 0; for (let i = 1; i < r.length; i++) l += Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z); return r.length > 1 ? l : Infinity; }

export function rennen(t: BonnTown) {
  return {
    /** Rennstrecke ab einer Stelle: der nächste Rundkurs, sonst fünf Punkte auf größeren Straßen ringsum. */
    strecke(x: number, z: number, rand: () => number): Strecke | null {
      const start = { x, z }; let name = '', punkte: P2[] = [], best = NAH;
      for (const k of KURSE) {
        const p = k.punkte.map((q) => kurspunkt(t, q)); if (p.includes(null)) continue; const l = p as P2[];
        l.forEach((q, i) => { const d = Math.hypot(q.x - x, q.z - z); if (d > ZU_NAH && d < best) { best = d; name = k.name; punkte = [...l.slice(i), ...l.slice(0, i), q]; } });
      }
      if (!name) {
        name = 'Straßenrennen'; let c = start; const w0 = rand() * 6.28, dreh = rand() < 0.5 ? 1 : -1; // Fünfeck um den Start, damit niemand quer durch die Stadt muss
        for (let i = 0; i < 5; i++) { const w = w0 + dreh * i * 1.0, s = t.drive.snap(x + Math.sin(w) * 650, z + Math.cos(w) * 650, 300, (q) => q.cls >= Way.bundes && q.cls <= Way.sammel && !(q.flags & (WayFlag.tunnel | WayFlag.bruecke))); if (s && Math.hypot(s.x - c.x, s.z - c.z) > ZU_NAH) punkte.push(c = { x: s.x, z: s.z }); }
        if (punkte.length < 3) return null;
      }
      let lang = 0, a: P2 = start; for (const p of punkte) { lang += strassenmeter(t, a, p); a = p; } return lang < Infinity ? { name, punkte, lang } : null;
    },
    /** Zwei Startplätze auf der rechten Spur in Fahrtrichtung zum ersten Checkpoint: hinter dem Start, sonst davor. */
    plaetze(start: P2, ziel: P2, free: (x: number, z: number) => boolean): { x: number; z: number; heading: number; y: number }[] {
      const weg = t.drive.spur(start, ziel, null), out: { x: number; z: number; heading: number; y: number }[] = []; if (!weg) return out;
      const stelle = (m: number) => { // m Meter ab dem Start in Fahrtrichtung
        for (const [i, l] of weg.lanes.entries()) {
          const e = t.drive.edges[l >> 1], w = t.data.ways[e.way], ab = i ? 0 : l & 1 ? e.len - weg.from : weg.from, s = ab + m; if (s < 1) return null; if (s > e.len - 1) { m -= e.len - ab; continue; }
          if (w.flags & (WayFlag.tunnel | WayFlag.bruecke)) return null; const am = (q: number) => t.drive.cut(e, l & 1 ? e.len - q : q, l & 1 ? e.len - q : q)[0], p = am(s), a = am(Math.max(0, s - 1)), b = am(Math.min(e.len, s + 1)), n = Math.hypot(b.x - a.x, b.z - a.z) || 1, tx = (b.x - a.x) / n, tz = (b.z - a.z) / n, k = w.flags & WayFlag.einbahn ? 0 : Math.min(1.9, w.w / 40);
          const x = p.x - tz * k, z = p.z + tx * k; return { x, z, heading: Math.atan2(tx, tz), y: strassenHoehe(w, x, z) };
        } return null;
      };
      for (const m of [-12, -22, -32, 9, 19, 29, 39, 49, 59, 69, 79]) { const p = stelle(m); if (p && free(p.x, p.z) && out.push(p) === 2) break; } return out;
    },
    /** Ein Fahrschritt auf der Fahrspur, zügig, ohne auf Ampeln zu achten, und an langsameren Autos vorbei; null = kein Weg. */
    fahre: (v: Vehicle, st: { aligned?: boolean }, x: number, z: number, stop: number, dt: number, world: ChunkManager | null) => bonnTown.einsatz?.(v, st, x, z, stop, dt, world, true, true) ?? null,
  };
}
export type BonnRennen = ReturnType<typeof rennen>;
