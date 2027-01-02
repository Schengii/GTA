/** Klettern über Mauern, Zäune und stehende Autos (rein, ohne DOM): prüft, ob es geht, und gibt den Bewegungsablauf vor. */
import type { Ray } from '../combat/hitbox';

/** Feste Umgebung, wie Klettern und Deckung sie abtasten. */
export interface Umwelt {
  /** Abstand zum ersten Hindernis (Haus, Mauer, Zaun, Fahrzeug) oder null */
  strahl(r: Ray, max: number): number | null;
  /** Ragt an dieser Stelle etwas Festes in die Kugel? */
  fest(x: number, y: number, z: number, r: number): boolean;
  boden(x: number, z: number, y: number): number;
}

/** Griffweite (m), höchste Kante, größte Dicke und größter Höhenunterschied hinunter. */
export const GRIFF = 1.15, HOCH = 2.35, DICK = 2.9, TIEF = 4;
export interface Kletterweg { /** Oberkante über den Füßen */ kante: number; von: [number, number, number]; /** Stand vor der Wand */ wand: [number, number]; /** Landeplatz; `y` liegt knapp über der Kante, von dort fällt man */ nach: [number, number, number]; dauer: number }

/** Plan für das Hindernis in Richtung (fx, fz), oder null: nichts da, zu hoch, zu dick, kein Platz oder zu tief dahinter. */
export function kletterweg(u: Umwelt, x: number, y: number, z: number, fx: number, fz: number): Kletterweg | null {
  const vor = (h: number, max: number, ox = x, oz = z) => u.strahl({ ox, oy: y + h, oz, dx: fx, dy: 0, dz: fz }, max);
  const t = vor(0.55, GRIFF); if (t === null) return null;
  for (const s of [-0.25, 0.25]) { const q = vor(0.55, t + 0.5, x - fz * s, z + fx * s); if (q === null) return null; } // Pfosten, Masten und dünne Stämme sind keine Mauer
  let kante = 0;
  for (let h = 0.65; h <= HOCH + 0.01; h += 0.1) if (vor(h, t + 0.4) === null) { kante = h; break; }
  if (!kante) return null;
  for (let d = t + 0.5; d <= t + DICK; d += 0.15) {
    const lx = x + fx * d, lz = z + fz * d, b = u.boden(lx, lz, y + kante);
    if (b > y + kante + 0.2) return null; // dahinter steigt es weiter
    if (u.fest(lx, b + 0.6, lz, 0.4) || u.fest(lx, b + 1.4, lz, 0.4)) continue;
    if (y + kante - b > TIEF) return null;
    if (vor(kante + 0.25, d + 0.4) !== null || vor(kante + 1, d + 0.4) !== null) return null; // über der Kante ist kein Platz
    return { kante, von: [x, y, z], wand: [x + fx * Math.max(0, t - 0.4), z + fz * Math.max(0, t - 0.4)], nach: [lx, y + kante + 0.05, lz], dauer: 0.4 + 0.3 * kante };
  }
  return null;
}

const weich = (k: number) => { const q = Math.max(0, Math.min(1, k)); return q * q * (3 - 2 * q); };
/** Lage und Haltung nach dem Anteil k (0..1): hoch greifen und hochziehen, dann geduckt hinüber. */
export function kletterlage(w: Kletterweg, k: number) {
  const a = w.kante > 1.1 ? 0.6 : 0.4, auf = weich(k / a), rueber = weich((k - a) / (1 - a));
  return {
    x: w.von[0] + (w.wand[0] - w.von[0]) * weich(k / (a * 0.4)) + (w.nach[0] - w.wand[0]) * rueber,
    z: w.von[2] + (w.wand[1] - w.von[2]) * weich(k / (a * 0.4)) + (w.nach[2] - w.wand[1]) * rueber,
    y: w.von[1] + w.kante * auf + 0.05,
    /** Arme nach oben (nur an hohen Mauern), Hocke */
    arme: w.kante > 1.1 ? 1 - weich((k - a * 0.55) / (a * 0.45)) : 0, hocke: 0.25 + 0.65 * auf * (1 - weich((rueber - 0.7) / 0.3)),
  };
}
