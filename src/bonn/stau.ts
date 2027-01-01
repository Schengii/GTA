/**
 * Staus und Rettungsgasse in Bonn (rein, nachgeladen mit dem Verkehr). Ab und zu stockt der Verkehr auf einer großen Straße oder Autobahn für ein
 * paar Minuten, im Berufsverkehr öfter und an bis zu drei Stellen zugleich: Die Wagen fahren dort in Wellen, die gegen die Fahrtrichtung laufen, und stehen dichter. Die Rettungsgasse liegt immer zwischen dem
 * linken Streifen und dem rechts daneben: links fährt nach links, alle anderen nach rechts.
 */
import type { Lane } from './crossings';
import { type MapWay, Way, WayFlag } from './mapFormat';
import { type TrafficNet, laneOffsets } from './trafficNet';

/** Länge (m), Dauer (s) und Pause bis zum nächsten Stau (s), jeweils von/bis. */
const LANG = [220, 380], DAUER = [150, 320], PAUSE = [180, 480];
/** In den letzten Sekunden löst er sich auf. */
const AUFLOESEN = 25;
/** Wagen je Kilometer und Fahrstreifen im Stau. */
export const STAU_DICHTE = 85;
/** So weit (m) liegen die Köpfe zweier Staus mindestens auseinander. */
const ABSTAND = 220;
const zwischen = (r: number[], z: number) => r[0] + (r[1] - r[0]) * z;

/** Versatz (m, rechts positiv), mit dem ein Wagen der Breite `breite` auf dem Streifen `off` die Rettungsgasse freihält; `rechts` = Platz bis zum Fahrbahnrand. Bei nur einem Streifen fährt er rechts ran. */
export function gassenSeite(w: MapWay, back: boolean, off: number, breite: number, rechts: number): number {
  const o = laneOffsets(w, back); if (o.length < 2) return Math.max(0, Math.min(1.9, rechts));
  const luft = Math.max(0, (o[1] - o[0]) / 2 - breite / 2);
  return Math.abs(off - o[0]) < 0.3 ? -(luft + 0.25) : Math.max(0, Math.min(luft + 0.35, rechts));
}
/** Versatz eines Einsatzwagens vom linken Streifen in die Mitte der Gasse; 0 bei nur einem Streifen. */
export function gassenMitte(w: MapWay, back: boolean): number { const o = laneOffsets(w, back); return o.length < 2 ? 0 : (o[1] - o[0]) / 2; }
/** Hier hält man die Gasse schon frei, sobald es stockt, auch ohne Blaulicht: Autobahn und Schnellstraße mit mindestens zwei Streifen. */
export const gasseImmer = (w: MapWay, back: boolean) => w.cls <= Way.schnell && !(w.flags & WayFlag.rampe) && laneOffsets(w, back).length > 1;

export interface Stau { /** Stücke in Fahrtrichtung mit der Wegstrecke (m) ihres Anfangs */ stuecke: Map<Lane, number>; laenge: number; t: number; dauer: number; name: string; /** Kopf des Staus */ x: number; z: number }

/** Tempo (m/s) an der Stelle `s` eines Staus: Wellen von null bis Schritttempo, am Ende immer flüssiger. */
export function wellenTempo(t: number, s: number, dauer: number): number {
  const w = Math.sin(t * 0.32 + s * 0.045) + 0.35 * Math.sin(t * 0.13 + s * 0.017), frei = Math.max(0, 1 - (dauer - t) / AUFLOESEN);
  return Math.max(0, 1.1 + 2.6 * w) + frei * 14;
}

export class Staus {
  readonly liste: Stau[] = [];
  private pause: number;
  /** Neuer Stau (für den Verkehrsfunk). */
  onNeu: ((s: Stau) => void) | null = null;
  constructor(private net: TrafficNet, private rnd: () => number = Math.random) { this.pause = 60 + 120 * rnd(); }

  /** Tempo auf einem Stück oder `null` ohne Stau. */
  tempo(lane: Lane, s: number): number | null { for (const q of this.liste) { const s0 = q.stuecke.get(lane); if (s0 !== undefined) return wellenTempo(q.t, s0 + s, q.dauer); } return null; }

  private belegt(l: Lane) { return this.liste.some((q) => q.stuecke.has(l)); }
  /** So viele Staus dürfen gleichzeitig sein. */
  static zugleich(andrang: number) { return 2 + Math.round(andrang); }
  /** Stau mit dem Kopf am Ende von `kopf`, entgegen der Fahrtrichtung bis zur gewünschten Länge; `null`, wenn die Straße dafür zu kurz ist. */
  bilde(kopf: Lane, lang = zwischen(LANG, this.rnd()), dauer = zwischen(DAUER, this.rnd())): Stau | null {
    const { net } = this, weg: Lane[] = [], w0 = net.way(kopf); let l: Lane | undefined = kopf, m = 0;
    while (l !== undefined && m < lang && weg.length < 40) {
      weg.push(l); m += net.graph.edges[l >> 1].len;
      l = net.before(l).filter((q) => !weg.includes(q) && !this.belegt(q) && net.good[q] && net.way(q).cls <= Math.max(w0.cls, Way.haupt) && !(net.way(q).flags & (WayFlag.rampe | WayFlag.tunnel))).sort((a, b) => +(net.way(b).name === w0.name) - +(net.way(a).name === w0.name))[0];
    }
    if (m < 120) return null; const stuecke = new Map<Lane, number>(); let s = 0; for (const q of weg.reverse()) { stuecke.set(q, s); s += net.graph.edges[q >> 1].len; }
    const p = net.at(kopf, net.graph.edges[kopf >> 1].len), neu: Stau = { stuecke, laenge: m, t: 0, dauer, name: w0.name, x: p.x, z: p.z }; this.liste.push(neu); this.onNeu?.(neu); return neu;
  }

  /** @param andrang Berufsverkehr 0..1 @param weit Umkreis (m), außerhalb dessen ein Stau vergessen wird */
  update(dt: number, px: number, pz: number, andrang = 0, weit = 900) {
    for (let i = this.liste.length - 1; i >= 0; i--) { const q = this.liste[i]; q.t += dt; if (q.t > q.dauer || Math.hypot(q.x - px, q.z - pz) > weit) this.liste.splice(i, 1); }
    if (this.liste.length >= Staus.zugleich(andrang) || (this.pause -= dt * (1 + 3 * andrang)) > 0) return; this.pause = 15;
    const { net } = this, g = net.graph, orte: Lane[] = []; for (const e of g.near(px, pz, 300)) { const w = g.ways[g.edges[e].way]; if (w.cls > Way.haupt || w.flags & (WayFlag.tunnel | WayFlag.kreisel | WayFlag.rampe)) continue; for (const l of [e * 2, e * 2 + 1]) if (net.good[l]) { const p = net.at(l, g.edges[e].len), d = Math.hypot(p.x - px, p.z - pz); if (d > 90 && d < 300 && !this.belegt(l) && !this.liste.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < ABSTAND)) orte.push(l); } }
    if (orte.length && this.bilde(orte[Math.floor(this.rnd() * orte.length)])) this.pause = zwischen(PAUSE, this.rnd());
  }
}
