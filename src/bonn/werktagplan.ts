/**
 * Plan der Tagesbaustellen und der Straßenreinigung in Bonn (rein, testbar): welche Straßen heute aufgerissen sind und wo was steht. Je Feld von `FELD` m liegt
 * höchstens eine Baustelle, immer dieselbe, auf einem geraden Straßenstück ohne Brücke, Gleis und Kreisel; daneben bleibt genug Fahrbahn zum Vorbeifahren.
 * Die Orte sind frei gewählt. Koordinaten einer Baustelle: `v` in Fahrtrichtung der gesperrten Spur, `r` rechts der Straßenmitte (m).
 */
import { makeRng } from '../world/rng';
import { kalender, werktags } from '../world/wochentag';
import type { Lane } from './crossings';
import { Way, WayFlag } from './mapFormat';
import { type TrafficNet, laneOffsets } from './trafficNet';

export const FELD = 430;
/** `graben` Bagger hebt aus, `decke` frischer Asphalt mit Walze, `leitung` schmaler Streifen am Bordstein, `spur` rechte Spur einer Schnellstraße, `kehren` Handreinigung auf dem Gehweg. */
export type BauArt = 'graben' | 'decke' | 'leitung' | 'spur' | 'kehren';
export interface Baustelle {
  art: BauArt; name: string; lane: Lane; x: number; z: number; tx: number; tz: number; heading: number;
  /** Gesperrter Streifen: linke und rechte Kante, `rand` = Bordstein */ r0: number; r1: number; rand: number;
  /** Länge vor und hinter der Mitte bis zur ersten und letzten Bake */ vor: number; nach: number;
}
/** Punkt einer Baustelle in der Welt. */
export const punkt = (b: Pick<Baustelle, 'x' | 'z' | 'tx' | 'tz'>, r: number, v: number) => ({ x: b.x + b.tx * v - b.tz * r, z: b.z + b.tz * v + b.tx * r });

const NIE = WayFlag.bruecke | WayFlag.tunnel | WayFlag.kreisel | WayFlag.rampe | WayFlag.bus | WayFlag.busgegen | WayFlag.privat;
const LANG: Record<BauArt, [number, number]> = { graben: [17, 16], decke: [17, 17], leitung: [14, 13], spur: [34, 34], kehren: [24, 24] };
/** Mindestbreite, die neben der Baustelle frei bleibt (m): Ein Löschfahrzeug (2,5 m) muss mit Spiel zu Baken und Bordstein hindurchpassen. */
export const FREI = 3.4;

/** Baustelle auf diesem Fahrstreifen mit der Mitte bei `s`, oder null, wenn die Straße dafür nicht taugt. */
export function baustelleAuf(net: TrafficNet, lane: Lane, s: number, art: BauArt): Baustelle | null {
  const e = net.graph.edges[lane >> 1], w = net.way(lane), back = (lane & 1) === 1, [vor, nach] = LANG[art], luft = art === 'spur' ? 12 : 9;
  if (!net.good[lane] || w.flags & NIE || s < vor + luft || s > e.len - nach - luft) return null; const m = net.at(lane, s);
  for (const d of [-vor - 4, -vor / 2, nach / 2, nach + 4]) { const p = net.at(lane, s + d); if (p.tx * m.tx + p.tz * m.tz < 0.9985 || Math.abs((p.x - m.x) * -m.tz + (p.z - m.z) * m.tx) > 0.35) return null; }
  const o = laneOffsets(w, back), ein = (w.flags & WayFlag.einbahn) !== 0, rand = w.w / 20 - (back ? w.pl : w.pr) / 10, links = -(w.w / 20) + (back ? w.pr : w.pl) / 10; let r1 = rand - 0.1, r0: number;
  if (art === 'spur') { if (w.cls > Way.schnell || o.length < 2) return null; const b = o[1] - o[0]; r0 = o[o.length - 1] - b / 2 + 0.1; r1 = r0 + b - 0.2; }
  else if (w.cls < Way.bundes || w.cls > Way.wohn) return null;
  else if (art === 'kehren') return { art, name: w.name, lane, ...m, heading: Math.atan2(m.tx, m.tz), r0: rand, r1: rand, rand, vor, nach };
  else if (art === 'leitung') r0 = r1 - 2;
  else r0 = o.length > 1 || !ein ? (o.length > 1 ? (o[o.length - 1] + o[o.length - 2]) / 2 + 0.1 : r1 - Math.min(3.3, r1 - links - FREI)) : r1 - 3;
  if (r1 - r0 < (art === 'leitung' ? 1.9 : 2.7) || r0 - links < FREI) return null;
  return { art, name: w.name, lane, ...m, heading: Math.atan2(m.tx, m.tz), r0, r1: Math.min(r1, r0 + 3.4), rand, vor, nach };
}

/** Baustelle und Kehrtrupp eines Felds (Feldnummern), immer dieselben. `gleise`: Punkte der Schienen, von denen Abstand bleibt. */
export function feldPlan(net: TrafficNet, fx: number, fz: number, gleise: (x: number, z: number, r: number) => boolean = () => false): Baustelle[] {
  const rnd = makeRng((fx * 73856093) ^ (fz * 19349663) ^ 0x5b0a), g = net.graph, mx = (fx + 0.5) * FELD, mz = (fz + 0.5) * FELD, out: Baustelle[] = [], anteil = rnd(), kanten = [...g.near(mx, mz, FELD * 0.72)].filter((e) => { const p = net.at(e * 2, g.edges[e].len / 2); return Math.floor(p.x / FELD) === fx && Math.floor(p.z / FELD) === fz && g.edges[e].len > 46; }).sort((a, b) => a - b);
  const suche = (arten: BauArt[], tries: number) => { for (let k = 0; k < tries && kanten.length; k++) { const e = kanten[Math.floor(rnd() * kanten.length)], len = g.edges[e].len, lane = e * 2 + (rnd() < 0.5 ? 0 : 1), art = arten[Math.floor(rnd() * arten.length)], b = baustelleAuf(net, lane, 26 + rnd() * Math.max(0, len - 52), art); if (b && !gleise(b.x, b.z, art === 'kehren' ? 7 : 24) && !out.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 90)) { out.push(b); return; } } };
  if (anteil < 0.72) suche(['graben', 'graben', 'decke', 'leitung', 'leitung', 'spur'], 26); if (rnd() < 0.6) suche(['kehren'], 14); return out;
}

/** Baken und Schranken: Trichter vor der Baustelle, Reihe zur Fahrbahn, Schranken an beiden Enden. `r`, `v` wie oben. */
export function absperrung(b: Baustelle): { baken: { r: number; v: number }[]; schranken: { r: number; v: number }[] } {
  if (b.art === 'kehren') return { baken: [], schranken: [] };
  const baken: { r: number; v: number }[] = [], n = b.art === 'spur' ? 8 : b.art === 'leitung' ? 4 : 5, a = b.r0 + 0.16, spitze = -b.vor, innen = spitze + (b.art === 'spur' ? 21 : b.art === 'leitung' ? 5 : 7.5), schritt = b.art === 'spur' ? 7 : 4.6;
  for (let k = 0; k < n; k++) { const t = k / (n - 1); baken.push({ r: b.r1 - 0.25 + (a - b.r1 + 0.25) * t, v: spitze + (innen - spitze) * t }); }
  for (let v = innen + schritt; v < b.nach - 1; v += schritt) baken.push({ r: a, v }); baken.push({ r: a, v: b.nach });
  const mitte = b.r1 - b.r0 > 2.6 ? (b.r0 + b.r1) / 2 + 0.15 : b.r1 - 1.15; return { baken, schranken: [{ r: mitte, v: innen + 1.6 }, { r: mitte, v: b.nach - 0.4 }] };
}
/** Arbeitszeit der Trupps, am Wochenende ruht die Arbeit. */
export const arbeitet = (stunde: number, art: BauArt, tag = kalender.tag) => werktags(tag) && (art === 'kehren' ? stunde >= 6 && stunde < 15 : stunde >= 7 && stunde < 17.5);
