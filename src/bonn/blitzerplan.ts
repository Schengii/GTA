/**
 * Plan der Messstellen in Bonn (rein, testbar). Fest: die fünf Standorte, die die Stadt nennt (bonn.de/blitzer); die Seite nennt weder Bauart noch genaue Meter, beides ist angenommen.
 * Mobil: drei Messwagen (werktags 6.30 bis 20.30 Uhr) und fünf Anhänger, jeden Spieltag woanders, an Straßen aus der Liste der mobilen Messstellen der Stadt.
 * Das erlaubte Tempo kommt aus der Karte.
 */
import { makeRng } from '../world/rng';
import { SONNTAG, kalender } from '../world/wochentag';
import type { Lane } from './crossings';
import { Way, WayFlag } from './mapFormat';
import type { TrafficNet } from './trafficNet';

export type BlitzArt = 'saeule' | 'tunnel' | 'wagen' | 'anhaenger';
export interface Messstelle {
  key: string; art: BlitzArt; name: string; lane: Lane; /** Messlinie auf der Straßenmitte und Fahrtrichtung */ x: number; z: number; tx: number; tz: number; heading: number;
  /** Bordstein rechts der Straßenmitte (m) */ rand: number; erlaubt: number; innerorts: boolean;
}
/** Feste Anlagen: Name, Bauart, Punkt und Fahrtrichtung. */
export const FEST: readonly (readonly [name: string, art: BlitzArt, x: number, z: number, dx: number, dz: number])[] = [
  ['Bad Godesberger Tunnel', 'tunnel', -6567, 4945, 0.6, 0.8], ['Bad Godesberger Tunnel', 'tunnel', -5988, 5401, 0.7, 0.7], ['Bad Godesberger Tunnel', 'tunnel', -6558, 4862, -0.5, -0.9], ['Bad Godesberger Tunnel', 'tunnel', -5984, 5379, -0.7, -0.7],
  ['Konrad-Adenauer-Damm', 'saeule', -13688, 2900, -0.9, -0.4], ['Ludwig-Erhard-Allee', 'saeule', -7015, 2830, 0.8, 0.7], ['Ludwig-Erhard-Allee', 'saeule', -7008, 2823, -0.8, -0.6],
  ['Mainzer Straße', 'saeule', -4940, 6498, 0.6, 0.8], ['Mainzer Straße', 'saeule', -4938, 6484, -0.6, -0.8], ['Reichsstraße', 'saeule', -12242, 5810, 0.5, -0.9], ['Reichsstraße', 'saeule', -12242, 5810, -0.5, 0.9],
];
/** Straßen aus der städtischen Liste der mobilen Messstellen. */
export const MOBIL = ['Adenauerallee', 'Alter Heerweg', 'Argelanderstraße', 'Clemens-August-Straße', 'Endenicher Allee', 'Friedrich-Breuer-Straße', 'Friesenweg', 'Goetheallee', 'Hochstadenring', 'Kaiserstraße', 'Königsplatz', 'Kölnstraße',
  'Kronprinzenstraße', 'Meckenheimer Allee', 'Mittelstraße', 'Oberaustraße', 'Ollenhauerstraße', 'Paracelsusstraße', 'Pützchens Chaussee', 'Rheinallee', 'Robert-Koch-Straße', 'Röttgener Straße', 'Saarstraße', 'Sebastianstraße', 'Siebengebirgsstraße', 'Siegburger Straße',
  'Sternenburgstraße', 'Theodor-Heuss-Straße', 'Ubierstraße', 'Viktoriastraße', 'Waldstraße', 'Wittelsbacherring', 'Wurzerstraße', 'Zanderstraße'] as const;
export const WAGEN = 3, ANHAENGER = 5;
/** Messwagen stehen nur von 6.30 bis 20.30 Uhr. */
export const steht = (art: BlitzArt, stunde: number, tag = kalender.tag) => art !== 'wagen' || (tag !== SONNTAG && stunde >= 6.5 && stunde < 20.5);

function stelle(net: TrafficNet, key: string, art: BlitzArt, name: string, lane: Lane, s: number): Messstelle {
  const w = net.way(lane), back = (lane & 1) === 1, m = net.at(lane, s), rand = w.w / 20 - (back ? w.pl : w.pr) / 10; return { key, art, name, lane, ...m, heading: Math.atan2(m.tx, m.tz), rand: art === 'tunnel' || art === 'saeule' ? w.w / 20 : rand, erlaubt: w.speed, innerorts: w.cls > Way.schnell };
}
/** Feste Messstellen auf dem Straßennetz (jeweils das nächste Stück mit diesem Namen in dieser Richtung). */
export function festeStellen(net: TrafficNet): Messstelle[] {
  const out: Messstelle[] = [], g = net.graph;
  FEST.forEach(([name, art, x, z, dx, dz], nr) => {
    let best: { lane: Lane; s: number; d: number } | null = null;
    for (const e of g.near(x, z, 60)) { if (g.ways[g.edges[e].way].name !== name) continue; for (const lane of [e * 2, e * 2 + 1]) { if (!net.good[lane]) continue; const { len } = g.edges[e]; for (let s = Math.min(6, len / 2); s < len; s += 4) { const p = net.at(lane, s), d = Math.hypot(p.x - x, p.z - z); if (p.tx * dx + p.tz * dz > 0.7 && d < 60 && (!best || d < best.d)) best = { lane, s, d }; } } }
    if (best) out.push(stelle(net, `fest:${nr}`, art, name, best.lane, best.s));
  }); return out;
}
/** Gerade Stücke der genannten Straßen, an denen am rechten Rand Platz zum Messen ist. */
export function mobilePlaetze(net: TrafficNet): { lane: Lane; name: string }[] {
  const namen = new Set<string>(MOBIL), g = net.graph, out: { lane: Lane; name: string }[] = [];
  g.edges.forEach((e, i) => { const w = g.ways[e.way]; if (!namen.has(w.name) || e.len < 60 || w.cls < Way.bundes || w.cls > Way.wohn || w.speed < 30 || w.flags & (WayFlag.bruecke | WayFlag.tunnel | WayFlag.kreisel | WayFlag.rampe)) return; for (const lane of [i * 2, i * 2 + 1]) { if (!net.good[lane]) continue; const m = net.at(lane, e.len / 2), a = net.at(lane, e.len / 2 - 22), b = net.at(lane, e.len / 2 + 14); if (a.tx * m.tx + a.tz * m.tz > 0.995 && b.tx * m.tx + b.tz * m.tz > 0.995) out.push({ lane, name: w.name }); } }); return out;
}
/** Mobile Messstellen eines Spieltags; `frei`: Ist der Platz am Straßenrand unbebaut? Weit auseinander, je Straße höchstens eine. */
export function mobileStellen(net: TrafficNet, plaetze: readonly { lane: Lane; name: string }[], tag: number): Messstelle[] {
  const rnd = makeRng((tag * 2654435761) ^ 0x31b7), out: Messstelle[] = [], namen = new Set<string>();
  for (let k = 0; k < 400 && out.length < WAGEN + ANHAENGER && plaetze.length; k++) { const p = plaetze[Math.floor(rnd() * plaetze.length)]; if (namen.has(p.name)) continue; const nr = out.length, q = stelle(net, `mobil:${tag}:${nr}`, nr < WAGEN ? 'wagen' : 'anhaenger', p.name, p.lane, net.graph.edges[p.lane >> 1].len / 2); if (out.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 500)) continue; namen.add(p.name); out.push(q); } return out;
}
/** Fährt ein Wagen in diesem Schritt über die Messlinie? `r` = rechts der Straßenmitte; gemessen wird nur in Fahrtrichtung der Stelle. */
export function ueberLinie(m: Messstelle, x: number, z: number, vx: number, vz: number, dt: number): boolean {
  const dx = x - m.x, dz = z - m.z, v = dx * m.tx + dz * m.tz, vv = vx * m.tx + vz * m.tz, r = -dx * m.tz + dz * m.tx; return vv > 1 && v >= 0 && v - vv * dt < 0 && r > -m.rand && r < m.rand + 1;
}
