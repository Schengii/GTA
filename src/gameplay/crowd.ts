/**
 * Wie voll die Stadt ist (rein): Zielzahl der Passanten und KI-Autos aus Tageszeit, Regen und Nähe zum Zentrum.
 * Nachts leer, Spitzen im Berufsverkehr (8 und 17:30 Uhr), Regen vertreibt Fußgänger (Autos bleiben), das Zentrum ist voller.
 * Obergrenzen wie die früheren festen Zahlen (40 Passanten, 14 Autos): mehr Verkehr behindert Einsatzwagen beim Rangieren
 * (`e2e/rettung.e2e.ts`), mehr Passanten stauen sie am Unfallort (`e2e/unfallort.e2e.ts`). Die Menge schwankt daher nur nach unten.
 */
import { kalender, werktags } from '../world/wochentag';

export const PEDS_MIN = 14, PEDS_MAX = 40, CARS_MIN = 8, CARS_MAX = 14;

/** Aktivität über den Tag (t: 0 Mitternacht, 0.5 Mittag): rund 0.3 nachts, 1 tagsüber, bis 1.25 im Berufsverkehr. */
export function activityAt(t: number, tag = kalender.tag): number {
  const h = (((t % 1) + 1) % 1) * 24;
  const wake = Math.min(1, Math.max(0, (h - 5) / 3)) * Math.min(1, Math.max(0, (23.5 - h) / 3.5));
  const peak = (c: number) => Math.exp(-(((h - c) / 1.2) ** 2));
  return 0.3 + 0.7 * wake + (werktags(tag) ? 0.25 * (peak(8) + peak(17.5)) : 0);
}

/** Belebte Orte in Bonn: Markt, Theaterplatz in Bad Godesberg, Konrad-Adenauer-Platz bis Obere Wilhelmstraße in Beuel, Rochusstraße in Duisdorf. */
export const ZENTREN_BONN = [[-9900, -390], [-6440, 5430], [-8560, -850], [-13950, 1840]] as const;
/** Abstand zum nächsten Bonner Zentrum (m). */
export const zentrumBonn = (x: number, z: number) => Math.min(...ZENTREN_BONN.map(([a, b]) => Math.hypot(x - a, z - b)));

export function crowdTargets(t: number, rain: number, distCenter: number): { peds: number; cars: number } {
  const act = activityAt(t);
  const center = 1 - Math.min(1, Math.max(0, (distCenter - 500) / 700));
  const peds = Math.round(40 * act * (1 - 0.45 * rain) * (0.8 + 0.3 * center));
  const cars = Math.round(14 * (0.5 + 0.5 * act));
  return {
    peds: Math.min(PEDS_MAX, Math.max(PEDS_MIN, peds)),
    cars: Math.min(CARS_MAX, Math.max(CARS_MIN, cars)),
  };
}
