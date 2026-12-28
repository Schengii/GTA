/** Einsatzfahrten des Spielers in Bonn (`gameplay/dutyWiring.ts`): Stellen am Straßenrand, Krankenhaus und Betriebshof. Rein, testbar. */
import { KLINIKEN, naechsterOrt } from './aufwachen';
import { tangent } from './crossings';
import { DIENST_ARTEN, DIENST_ORTE } from './dienstOrte';
import { type MapWay, Way, WayFlag } from './mapFormat';
import type { BonnTown } from './town';
import { laneOffsets } from './trafficNet';

/** Stelle auf dem rechten Fahrstreifen: (tx, tz) = Fahrtrichtung, `bord` = Abstand vom Fahrstreifen zum rechten Bordstein (m). */
export interface Randstelle { x: number; z: number; tx: number; tz: number; heading: number; bord: number }
const befahrbar = (w: MapWay) => w.cls >= Way.bundes && w.cls <= Way.spiel && !(w.flags & (WayFlag.bruecke | WayFlag.tunnel | WayFlag.kreisel | WayFlag.bus));

/** Nächste Stelle auf einer gewöhnlichen Straße (keine Brücke, kein Tunnel, kein Kreisel), mindestens `luft` m vor und hinter der nächsten Kreuzung; sonst null. */
export function randstelle(t: BonnTown, x: number, z: number, max = 60, luft = 14): Randstelle | null {
  const g = t.drive, q = g.snap(x, z, max, (w, e) => befahrbar(w) && g.edges[e].len > luft * 2 + 2); if (!q) return null;
  const e = g.edges[q.edge], w = g.ways[e.way], s = Math.max(luft, Math.min(e.len - luft, q.s)), d = tangent(e.pts, s), m = g.cut(e, s, s + 0.5)[0] ?? q, o = laneOffsets(w, false), off = o[o.length - 1];
  return { x: m.x - d.z * off, z: m.z + d.x * off, tx: d.x, tz: d.z, heading: Math.atan2(d.x, d.z), bord: Math.max(1, w.w / 20 - off) };
}
/** Punkt `vor` m in Fahrtrichtung und `rechts` m daneben. */
export const versetzt = (r: Randstelle, vor: number, rechts: number) => ({ x: r.x + r.tx * vor - r.tz * rechts, z: r.z + r.tz * vor + r.tx * rechts });

const HOF = [DIENST_ARTEN.indexOf('Müllsammelfahrzeug'), DIENST_ARTEN.indexOf('Kehrmaschine')], HOEFE: [number, number][] = [];
for (let i = 0; i < DIENST_ORTE.length; i += 4) if (HOF.includes(DIENST_ORTE[i])) HOEFE.push([DIENST_ORTE[i + 1], DIENST_ORTE[i + 2]]);
const strasse = (t: BonnTown, p: { x: number; z: number }) => t.drive.snap(p.x, p.z, 250, (w) => w.cls >= Way.bundes && w.cls <= Way.spiel) ?? p;
/** Straße vor dem nächsten Krankenhaus und vor dem Betriebshof der Stadtreinigung (Müll und Wracks). */
export function klinikNah(t: BonnTown, x: number, z: number) { const s = strasse(t, naechsterOrt(KLINIKEN, x, z)); return { x: s.x, z: s.z }; }
export function hofNah(t: BonnTown, x: number, z: number) { const s = strasse(t, naechsterOrt(HOEFE, x, z)); return { x: s.x, z: s.z }; }
