/**
 * Beläge der Bonner Fußgängerzonen, wie sie auf Fotos und in der Straßenansicht zu sehen sind: In der Innenstadt liegen dunkelgraue Betonplatten, in Sternstraße,
 * Wenzelgasse und Bonngasse mit einer roten Mittelbahn zwischen Rinnen aus Kleinpflaster, auf Münsterplatz und Martinsplatz Segmentbogenpflaster mit rötlichen
 * Bogenreihen. Bad Godesberg und Duisdorf sind mit rotem Klinker gepflastert, in der Rochusstraße läuft in der Mitte Segmentbogenpflaster.
 */
import { Ground as G } from '../../src/bonn/format.ts';
import { INNENSTADT, drin } from './leuchtenwahl.mjs';

/** Ortskerne mit rotem Klinker [x, z, Halbmesser]: Duisdorf, Bad Godesberg; in Beuel nur ein Band am Bordstein. */
const KLINKER = [[-13880, 1810, 300], [-6440, 5340, 330]];
const BEUEL = [-8640, -830, 330];
const BOEGEN = /^(Münsterplatz|Martinsplatz|Gerhard-von-Are-Straße)$/;
/** Bahnen in der Mitte einer Gasse, von außen nach innen: Belag und Breite (m). */
const BAHNEN = {
  Sternstraße: [['kleinpflaster', 4.8], ['rotplatten', 4]], Wenzelgasse: [['kleinpflaster', 5.4], ['rotplatten', 4.8]], Bonngasse: [['kleinpflaster', 5.4], ['rotplatten', 4.4]],
  Remigiusstraße: [['rotplatten', 0.5]], Dreieck: [['kleinpflaster', 3.6], ['grauplatten', 2.4]], Rochusstraße: [['bogen', 5.5]],
};
const klinker = (x, z) => KLINKER.some(([a, b, r]) => Math.hypot(a - x, b - z) < r);

/** Belag einer Fußgängerfläche an (x, z) statt des allgemeinen `k`; `t` = Angaben der Karte. */
export function zonenBelag(k, x, z, t = {}) {
  if (k !== G.naturstein && k !== G.platten && k !== G.kleinpflaster) return k; const rot = klinker(x, z); if (!rot && !drin(INNENSTADT, x, z)) return k;
  if (k === G.kleinpflaster) return BOEGEN.test(t.name ?? '') ? G.bogenrot : rot ? G.bogen : k;
  return rot ? G.klinker : G.grauplatten;
}
/** Bahnen einer Gasse als [Belag, Breite], von innen nach außen; leer, wo sie keine hat. */
export const bahnen = (t) => (t.highway === 'pedestrian' && t.area !== 'yes' ? (BAHNEN[t.name] ?? []).map(([k, b]) => [G[k], b]).reverse() : []);
/** Ortskern Beuel als Fläche; `P` = Umrechnung in die Kachel. */
export const beuel = (P) => [P(Array.from({ length: 32 }, (_, i) => [BEUEL[0] + BEUEL[2] * Math.cos((i * Math.PI) / 16), BEUEL[1] + BEUEL[2] * Math.sin((i * Math.PI) / 16)]))];
