/**
 * Buslinien von Bonn (rein, testbar): Verläufe aus `bus.bin` (`scripts/bonn/busse.mjs`) auf den Fahrstreifen des Verkehrsnetzes und ihr Fahrplan. Jede Linie fährt in festem
 * Takt, auch wo niemand hinsieht; aus dem Fahrplan ergeben sich die Abfahrten an den Haltestellen und die Stellen, an denen `busse.ts` einen Bus einsetzt.
 */
import type { Lane } from './crossings';
import { Reader } from './format';
import { type TrafficNet, cruiseOf } from './trafficNet';

export interface BusHalt { /** Stelle in der Streifenfolge */ i: number; /** Meter auf diesem Streifen */ s: number; /** Meter ab Linienanfang */ at: number; name: string; /** Mast der Haltestelle */ x: number; z: number; /** Abfahrt nach Fahrplan (s ab Linienanfang) */ ab: number }
export interface BusLinie { nr: number; linie: string; von: string; nach: string; farbe: number; lanes: Lane[]; /** Meter ab Linienanfang am Beginn jedes Streifens */ m: Float64Array; lang: number; halte: BusHalt[]; /** Fahrplan: Zeiten (s) und Meter an den Knickpunkten */ t: number[]; w: number[]; dauer: number; /** Nur nachts */ nacht: boolean; versatz: number }

/** Takt je Linie (s, Spielzeit in Echtzeit), nachts doppelt so lang; Haltezeit und Zuschlag fürs Bremsen und Anfahren (s); Anteil des erlaubten Tempos, den der Fahrplan annimmt. */
export const TAKT = 300, HALT = 9, SCHNITT = 0.62; const ANFAHRT = 5;

export function readBus(b: Uint8Array, net: TrafficNet): BusLinie[] {
  const r = new Reader(b), E = net.graph.edges; if (r.u8() !== 1) throw new Error('bus.bin: unbekanntes Format'); if (r.u() !== E.length) throw new Error('bus.bin passt nicht zur Karte: scripts/bonn/busse.mjs laufen lassen');
  return Array.from({ length: r.u() }, (_, nr): BusLinie => {
    const linie = r.text(), von = r.text(), nach = r.text(), farbe = r.u(), lanes: Lane[] = []; for (let n = r.u(), v = 0; n > 0; n--) lanes.push((v += r.i()));
    const m = new Float64Array(lanes.length + 1); lanes.forEach((l, i) => { m[i + 1] = m[i] + E[l >> 1].len; }); let i = 0; const halte = Array.from({ length: r.u() }, (): BusHalt => { i += r.u(); const s = r.u() / 10, name = r.text(); return { i, s, at: m[i] + s, name, x: r.i() / 10, z: r.i() / 10, ab: 0 }; });
    const t = [0], w = [0]; let h = 0, zeit = 0; const punkt = (at: number) => { t.push(zeit); w.push(at); };
    lanes.forEach((l, k) => { const v = Math.max(3, cruiseOf(net.way(l)) * SCHNITT); let at = m[k]; while (h < halte.length && halte[h].i === k) { zeit += Math.max(0, halte[h].at - at) / v + ANFAHRT; at = Math.max(at, halte[h].at); punkt(at); zeit += HALT; punkt(at); halte[h++].ab = zeit; } zeit += (m[k + 1] - at) / v; punkt(m[k + 1]); });
    return { nr, linie, von, nach, farbe, lanes, m, lang: m[lanes.length], halte, t, w, dauer: halte[halte.length - 1].ab, nacht: /^N/.test(linie), versatz: (nr * 97) % TAKT };
  });
}
/** Fährt die Linie zu dieser Tageszeit (`nacht`: Dunkelheit 0..1), und in welchem Takt? 0 = nein. */
export const takt = (l: BusLinie, nacht: number) => (l.nacht ? (nacht > 0.6 ? TAKT * 1.5 : 0) : nacht > 0.6 ? TAKT * 2 : TAKT);
/** Meter ab Linienanfang, `zeit` Sekunden nach der Abfahrt. */
export function stand(l: BusLinie, zeit: number): number {
  let a = 1, b = l.t.length - 1; while (a < b) { const k = (a + b) >> 1; if (l.t[k] < zeit) a = k + 1; else b = k; }
  const d = l.t[a] - l.t[a - 1]; return l.w[a - 1] + (l.w[a] - l.w[a - 1]) * (d > 0 ? Math.max(0, Math.min(1, (zeit - l.t[a - 1]) / d)) : 1);
}
/** Streifen und Meter darauf für eine Stelle der Linie. */
export function streifen(l: BusLinie, at: number): { i: number; s: number } { let a = 0, b = l.lanes.length - 1; while (a < b) { const k = (a + b + 1) >> 1; if (l.m[k] <= at) a = k; else b = k - 1; } return { i: a, s: Math.max(0, at - l.m[a]) }; }
/** Busse, die jetzt nach Fahrplan unterwegs sind: Nummer der Fahrt und Meter ab Linienanfang. */
export function unterwegs(l: BusLinie, uhr: number, nacht: number): { fahrt: number; at: number }[] {
  const T = takt(l, nacht), out: { fahrt: number; at: number }[] = []; if (!T) return out;
  for (let k = Math.floor((uhr - l.versatz) / T); k * T + l.versatz > uhr - l.dauer; k--) out.push({ fahrt: Math.round((k * T) / (TAKT / 2)), at: stand(l, uhr - k * T - l.versatz) }); return out;
}
/** Sekunden bis zur nächsten Abfahrt am Halt `h` nach Fahrplan, unendlich = keine. */
export function abfahrt(l: BusLinie, h: number, uhr: number, nacht: number): number { const T = takt(l, nacht); if (!T || h >= l.halte.length - 1) return Infinity; const x = (l.versatz + l.halte[h].ab - uhr) % T; return x < 0 ? x + T : x; }
