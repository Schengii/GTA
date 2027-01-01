/**
 * Plan einer Verkehrskontrolle (rein, testbar): wo auf der rechten Spur die Haltebucht liegt, was darin steht und wie eine Kontrolle abläuft.
 * Koordinaten wie bei den Baustellen: `v` in Fahrtrichtung, `r` rechts der Straßenmitte (m). Angehalten wird nach § 36 Abs. 5 StVO mit der Kelle; Ort und Zeit sind frei gewählt.
 */
import type { Tat } from './beamter';
import type { Lane } from './crossings';
import { Way } from './mapFormat';
import type { TrafficNet } from './trafficNet';
import { type Baustelle, baustelleAuf } from './werktagplan';

/** Bucht: Mitte des angehaltenen Wagens, erster Kegel, Streifenwagen, Faltschild, Laserposten. */
export const HALT = 1.5, KEGEL_AB = -5, STREIFE = 13.2, SCHILD = -17, POSTEN = -12;
export interface Kontrollstelle extends Baustelle { /** Wegmeter der Mitte auf der Spur */ s: number; /** Halteplatz rechts der Straßenmitte */ haltR: number }
/** Kontrollstelle mit der Mitte bei `s`, null = Straße ungeeignet. */
export function kontrolleAuf(net: TrafficNet, lane: Lane, s: number): Kontrollstelle | null {
  const b = baustelleAuf(net, lane, s, 'graben'); if (!b || net.way(lane).speed < 30 || net.way(lane).cls > Way.wohn) return null; return { ...b, s, haltR: b.r1 - 1.08 };
}
/** Leitkegel zur Fahrbahn; davor bleibt die Einfahrt offen. */
export function kegel(k: Kontrollstelle): { r: number; v: number }[] { const out: { r: number; v: number }[] = []; for (let v = KEGEL_AB; v <= 9; v += 2.8) out.push({ r: k.r0 + 0.12, v }); return out; }
/** Sucht `n`-mal zufällig (zuerst an Hauptstraßen) nach einem Platz zwischen `von` und `bis` m Entfernung, an dem `frei` nichts dagegen hat. */
export function sucheKontrolle(net: TrafficNet, x: number, z: number, von: number, bis: number, rnd: () => number, frei: (k: Kontrollstelle) => boolean = () => true, n = 60): Kontrollstelle | null {
  const g = net.graph, kanten = [...g.near(x, z, bis)].filter((e) => g.edges[e].len > 52); if (!kanten.length) return null;
  for (let i = 0; i < n; i++) { const e = kanten[Math.floor(rnd() * kanten.length)], len = g.edges[e].len, k = kontrolleAuf(net, e * 2 + (rnd() < 0.5 ? 0 : 1), 26 + rnd() * (len - 52)); if (!k || (i < n * 0.7 && net.way(k.lane).cls >= Way.wohn)) continue; const d = Math.hypot(k.x - x, k.z - z); if (d >= von && d <= bis && frei(k)) return k; }
  return null;
}
export interface Schritt { tat: Tat; dauer: number; sagt?: string }
/** Was der prüfende Beamte am Fenster nacheinander tut. */
export function schritte(nacht: boolean, pusten: boolean, schnell: number | null): Schritt[] {
  return [
    { tat: 'ansprechen', dauer: 3.6, sagt: schnell ? `GUTEN TAG, VERKEHRSKONTROLLE. SIE WAREN ${schnell} KM/H ZU SCHNELL` : 'GUTEN TAG, ALLGEMEINE VERKEHRSKONTROLLE' },
    { tat: 'reichen', dauer: 2, sagt: 'FÜHRERSCHEIN UND FAHRZEUGSCHEIN, BITTE' }, { tat: 'pruefen', dauer: 5 },
    ...(nacht ? [{ tat: 'leuchten', dauer: 3.4 } as Schritt] : []), ...(pusten ? [{ tat: 'pusten', dauer: 6, sagt: 'EIN FREIWILLIGER ATEMALKOHOLTEST, BITTE' } as Schritt] : []), { tat: 'ansprechen', dauer: 2 },
  ];
}
/** Ergebnis für den Spieler. */
export type Befund = 'frei' | 'schnell' | 'ohneSchein' | 'gestohlen' | 'gesucht';
export const befund = (l: { gesucht: boolean; eigener: boolean; schnell: boolean; schein?: boolean }): Befund => (l.gesucht ? 'gesucht' : !l.eigener ? 'gestohlen' : l.schein === false ? 'ohneSchein' : l.schnell ? 'schnell' : 'frei');
