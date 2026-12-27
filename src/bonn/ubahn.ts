/**
 * Zugänge der U-Bahn (`scripts/blender/bonn_ubahn.py` → `ubahn.bin`): Treppen und Rolltreppen von Universität/Markt bis Bad Godesberg Stadthalle, dazu die Aufzüge.
 * Lage, Zahl der Läufe und Stufen aus der Karte, Dächer aus dem amtlichen Luftbild, Formen nach Straßenansichten. Der Kachelbau schneidet je Zugang einen Schacht
 * ins Gelände (`SCHAECHTE`), das Modell bringt Wände, Stufen, Rolltreppen, Brüstung und Dach. Am Fuß beginnt der Gang der begehbaren Station (`stationsplan.ts`).
 * Maß: x von der obersten Stufe hinunter, z quer (rechts der Laufrichtung), y = 0 auf dem Gehweg vor der Treppe.
 */
import type { Landmark } from './landmarks.ts';
import { type Solid, box, frei } from './aue.ts';
import { TREPPEN, ZUR_UBAHN } from './unterwege.ts';

export interface Abgang {
  model: string; /** Haltestelle auf den Schildern */ name: string; art: 'dunkel' | 'offen' | 'glas' | 'traeger' | 'pavillon' | 'bogen' | 'stein' | 'platz' | 'steig' | 'rot' | 'ziegel' | 'schlicht' | 'halle' | 'huette' | 'rampe';
  /** Unterführung: Der Gang am Fuß ist offen (`unterwege.ts`) */ durch?: boolean;
  /** Oberste Stufe und Richtung hinunter. */ o: readonly [number, number]; u: readonly [number, number]; y: number;
  /** Lichte Weite des Schachts quer, Ende der Treppe, Ende der Öffnung, Tiefe. */ innen: readonly [number, number]; l: number; ende: number; t: number;
  /** Podest auf halber Höhe */ podest?: boolean; /** Ebener Vorplatz vor der ersten Stufe (m): wird mit eingeschnitten, unter dem Bahndamm steht dort nur die Mauer */ vor?: number;
  /** Läufe: Mitte quer, Breite, 0 Treppe, 1 Rolltreppe. */ laufe: readonly (readonly [number, number, 0 | 1])[];
  /** Dach: x von … bis, z von … bis. */ dach?: readonly [number, number, number, number]; /** Farbe der Brüstung */ brust?: number;
  /** Punkte in den Häusern der amtlichen Daten, die das Modell ersetzt. */ haus?: readonly (readonly [number, number])[];
  /** Mast mit dem blauen U (Mitte), leer: ohne. */ zeichen?: readonly [number, number]; /** Höhe des Geländes neben dem Schacht über y = 0 [x, h], sonst eben */ rand?: readonly (readonly [number, number])[];
}
export const ABGAENGE: readonly Abgang[] = [
  { model: 'U-Universitaet', name: 'Universität/Markt', art: 'pavillon', o: [-9905.67, -95.12], u: [0.68065, -0.73261], y: 13.23, innen: [-2.3, 2.3], l: 10.6, ende: 11.3, t: 5.2, laufe: [[-1.15, 2.1, 0], [1.15, 2.1, 0]], haus: [[5, 0]], zeichen: [-4.5, 4.6] },
  { model: 'U-Weberstrasse', name: 'Juridicum', art: 'offen', o: [-9484.62, 241.44], u: [-0.40359, -0.91494], y: 13.93, innen: [-1.15, 1.75], l: 7.9, ende: 8.5, t: 3.7, podest: true, laufe: [[0.3, 2.9, 0]], zeichen: [-1.4, 2.6] },
  { model: 'U-Faehrgasse-Sued', name: 'Juridicum', art: 'offen', o: [-9464.65, 233.91], u: [-0.38001, -0.92498], y: 13.73, innen: [-1.05, 0.85], l: 7.9, ende: 8.4, t: 3.7, podest: true, laufe: [[-0.1, 1.9, 0]], zeichen: [-1.2, -1.5] },
  { model: 'U-Faehrgasse-Nord', name: 'Juridicum', art: 'offen', o: [-9475.71, 207.29], u: [0.39136, 0.92024], y: 13.78, innen: [-1.05, 0.85], l: 8.1, ende: 8.6, t: 3.75, podest: true, laufe: [[-0.1, 1.9, 0]], zeichen: [-1.2, 1.5] },
  { model: 'U-Hofgarten', name: 'Juridicum', art: 'offen', o: [-9492.76, 213.16], u: [0.35399, 0.93525], y: 14, innen: [-0.95, 2.2], l: 10.8, ende: 11.4, t: 4.8, laufe: [[-0.1, 1, 1], [1.45, 1.4, 0]], zeichen: [-1.3, -1.6] },
  { model: 'U-Arndtstrasse', name: 'Bundesrechnungshof', art: 'dunkel', o: [-9302.3, 668.25], u: [0.37281, 0.92791], y: 13.92, innen: [-3.25, 1.15], l: 11, ende: 11.6, t: 4.7, laufe: [[-0.1, 2.4, 0], [-2.45, 1, 1]], dach: [-1.3, 11.9, -3.6, 1.45], brust: 0xa5a39b, zeichen: [-3.4, -4.1] },
  { model: 'U-Tempelstrasse', name: 'Bundesrechnungshof', art: 'dunkel', o: [-9277.36, 659.19], u: [0.37905, 0.92538], y: 13.99, innen: [-1.15, 3.25], l: 11, ende: 11.6, t: 4.7, laufe: [[0.1, 2.4, 0], [2.43, 1, 1]], dach: [-1.3, 11.9, -1.45, 3.6], brust: 0xa5a39b, zeichen: [-3.4, 4.1] },
  { model: 'U-Kaiser-Friedrich', name: 'Museum Koenig', art: 'traeger', o: [-9086.52, 1090.59], u: [0.47246, 0.88135], y: 15.06, innen: [-0.95, 3.7], l: 11.2, ende: 11.9, t: 4.8, laufe: [[0, 1, 1], [2.35, 2.6, 0]], dach: [-5.3, 11.9, -1.3, 4], brust: 0xb4b1a8, haus: [[3, 1], [-3.8, -0.6], [-3, 1]], zeichen: [-6.4, 4] },
  { model: 'U-Simrockstrasse', name: 'Museum Koenig', art: 'traeger', o: [-9087.03, 1146.36], u: [-0.4358, -0.90004], y: 15.06, innen: [-0.95, 3.9], l: 11.4, ende: 12.1, t: 4.8, laufe: [[0, 1, 1], [2.45, 2.8, 0]], dach: [-4.6, 12.2, -1.3, 4.3], brust: 0xb4b1a8, haus: [[4, 1], [-2.6, 2]], zeichen: [-5.6, -1.6] },
  { model: 'U-Genscherallee-Nord', name: 'Heussallee', art: 'dunkel', o: [-8673.13, 1731.25], u: [0.59437, 0.80419], y: 15.14, innen: [-3.25, 1.2], l: 10.6, ende: 11.2, t: 4.6, laufe: [[0, 2.3, 0], [-2.4, 1, 1]], dach: [-1.3, 11.5, -3.6, 1.55], brust: 0x3a3e42, zeichen: [-2.8, 2.4] },
  { model: 'U-Heussallee', name: 'Heussallee', art: 'dunkel', o: [-8614.2, 1717.94], u: [-0.90474, 0.42597], y: 15, innen: [-0.95, 2.55], l: 10.4, ende: 11, t: 4.6, laufe: [[0, 1, 1], [1.6, 1, 1]], dach: [-1.3, 11.3, -1.25, 2.85], brust: 0xc9c5ba, zeichen: [-2.6, -2.2] },
  { model: 'U-Welckerstrasse', name: 'Heussallee', art: 'glas', o: [-8701.17, 1585.52], u: [-0.81669, 0.57708], y: 15.14, innen: [-5.2, 1.5], l: 14.6, ende: 15.4, t: 4.6, podest: true, laufe: [[-0.6, 4, 0], [-4.4, 1, 1]], dach: [-1.5, 16.2, -6, 2.3], zeichen: [-4.6, 3] },
  { model: 'U-Rheinweg', name: 'Heussallee', art: 'dunkel', o: [-8726.95, 1657.13], u: [-0.60813, -0.79384], y: 14.98, innen: [-1.15, 3.1], l: 10.3, ende: 10.9, t: 4.6, laufe: [[0, 2.2, 0], [2.3, 1, 1]], dach: [-1.3, 11.2, -1.45, 3.4], brust: 0x3a3e42, zeichen: [-2.8, -2.3] },
  { model: 'U-Museumsmeile', name: 'Heussallee', art: 'dunkel', o: [-8592.09, 1740.42], u: [-0.85411, 0.5201], y: 14.95, innen: [-0.85, 3.1], l: 9.6, ende: 10.2, t: 4.5, laufe: [[0, 1, 1], [2.25, 1, 1]], dach: [-1.8, 10.5, -1.15, 3.4], brust: 0xc9c5ba, zeichen: [-3, -2] },
  { model: 'U-Genscherallee-Sued', name: 'Heussallee', art: 'dunkel', o: [-8632.15, 1785.02], u: [-0.54928, -0.83564], y: 15.15, innen: [-4.75, 0.85], l: 10.8, ende: 11.4, t: 4.6, laufe: [[0, 1, 1], [-1.93, 1.9, 0], [-3.9, 1, 1]], dach: [-1.3, 11.7, -5.1, 1.2], brust: 0x3a3e42, zeichen: [-2.8, 2.6] },
  { model: 'U-Heussallee-Treppe', name: 'Heussallee', art: 'offen', o: [-8637.84, 1711.48], u: [0.59294, 0.80525], y: 14.9, innen: [-1.45, 1.5], l: 9.8, ende: 10.5, t: 4.5, podest: true, laufe: [[0.02, 2.95, 0]], zeichen: [-1.4, 2.4] },
  { model: 'U-Helmut-Kohl-Allee', name: 'Heussallee', art: 'offen', o: [-8596.02, 1763.12], u: [-0.60525, -0.79604], y: 14.91, innen: [-1.65, 1.5], l: 7.9, ende: 8.4, t: 3.7, podest: true, laufe: [[-0.07, 3.15, 0]], zeichen: [-1.6, 2.4] },
  { model: 'U-Schuman-Platz', name: 'Robert-Schuman-Platz', art: 'glas', o: [-7487.95, 2845.34], u: [-0.61782, -0.78632], y: 14.56, innen: [-1.7, 4.15], l: 12.6, ende: 13.3, t: 5, podest: true, laufe: [[0.2, 3.6, 0], [3.3, 1, 1]], dach: [-1.5, 14, -5, 4.6], zeichen: [-3.4, 5.6] },
  { model: 'U-Wurzerstrasse', name: 'Wurzerstraße', art: 'dunkel', o: [-6793.24, 4531.87], u: [-0.69668, -0.71738], y: 12.55, innen: [-1.5, 2.6], l: 10.6, ende: 11.2, t: 4.6, laufe: [[-0.35, 2.2, 0], [1.8, 1, 1]], dach: [-4, 11.5, -1.8, 2.9], brust: 0x9a8a74, zeichen: [-5, -1.3] },
  { model: 'U-Elsaesser', name: 'Wurzerstraße', art: 'stein', o: [-6811.6, 4549.74], u: [-0.6855, -0.72807], y: 12.4, vor: 5, innen: [-3.3, 1.1], l: 13.4, ende: 14.2, t: 4.8, laufe: [[-0.2, 2.4, 0], [-2.5, 1, 1]], dach: [-1.4, 14.6, -3.75, 1.45], haus: [[4, -1]], zeichen: [-6.5, 3.2] },
  { model: 'U-Aennchenplatz', name: 'Plittersdorfer Straße', art: 'dunkel', o: [-6411.82, 5009.9], u: [0.37629, -0.9265], y: 17.82, innen: [-3.6, 0.85], l: 10.4, ende: 10.9, t: 4.6, laufe: [[0, 1, 1], [-2.15, 2.6, 0]], dach: [-1.3, 11.2, -3.95, 1.2], brust: 0x3a3e42, haus: [[5, -1]], zeichen: [-2.8, -4.6] },
  { model: 'U-Roonstrasse', name: 'Plittersdorfer Straße', art: 'dunkel', o: [-6394.37, 4967.63], u: [-0.38539, 0.92275], y: 17.42, innen: [-0.95, 3.1], l: 11, ende: 11.6, t: 4.7, laufe: [[0.15, 2.1, 0], [2.35, 1, 1]], dach: [-1.3, 11.9, -1.25, 3.4], brust: 0xa5a39b, haus: [[5, 1], [4.6, -3.5]], zeichen: [-1.6, 4.4] },
  { model: 'U-Rheinallee', name: 'Bad Godesberg Bahnhof', art: 'platz', o: [-6174.15, 5273.95], u: [-0.83222, 0.55445], y: 15.42, vor: 2.4, innen: [-4.6, 0.85], l: 8.6, ende: 9.4, t: 2.5, laufe: [[0, 1, 1], [-1.85, 1.9, 0], [-3.75, 1, 1]], rand: [[0, 0.55], [3, 1], [6, 1.7], [9.4, 1.85]], zeichen: [-0.8, 1.7] },
  { model: 'U-Moltkestrasse', name: 'Bad Godesberg Bahnhof', art: 'dunkel', o: [-6210.27, 5300.39], u: [0.85802, -0.51362], y: 17.85, innen: [-2.9, 2.75], l: 12.2, ende: 12.8, t: 4.8, laufe: [[-0.05, 2.1, 0], [1.9, 1, 1], [-2.05, 1, 1]], dach: [-1.3, 13.1, -3.2, 3.1], brust: 0x3a3e42, haus: [[5, 0]] },
  { model: 'U-Loebestrasse', name: 'Bad Godesberg Bahnhof', art: 'dunkel', o: [-6089.17, 5435.56], u: [0.79365, -0.60837], y: 17.74, innen: [-3.3, 1.15], l: 11.5, ende: 12.1, t: 4.7, laufe: [[-0.05, 2.3, 0], [-2.45, 1, 1]], dach: [-1.3, 12.4, -3.65, 1.5], brust: 0xc9c5ba, zeichen: [-2.6, 2.4] },
  { model: 'U-Deutsche-Bahn', name: 'Bad Godesberg Bahnhof', art: 'dunkel', o: [-6050.5, 5425.4], u: [-0.67513, -0.7377], y: 17.9, innen: [-1.2, 3.35], l: 11.5, ende: 12.1, t: 4.7, laufe: [[0.05, 2.3, 0], [2.45, 1, 1]], dach: [-1.3, 12.4, -1.55, 3.7], brust: 0xc9c5ba, zeichen: [-2.6, -2.4] },
  { model: 'U-Heydt-Strasse', name: 'Bad Godesberg Stadthalle', art: 'bogen', o: [-6124.37, 5803.54], u: [0.53584, -0.84432], y: 15.82, innen: [-0.95, 2.75], l: 12.4, ende: 13, t: 4.8, laufe: [[0, 1, 1], [1.8, 1, 1]], dach: [-5.4, 8.2, -1.35, 3.15], zeichen: [-6.4, 4] },
  { model: 'U-Stadthalle', name: 'Bad Godesberg Stadthalle', art: 'bogen', o: [-6101.05, 5771.6], u: [-0.585, 0.81103], y: 16.12, innen: [-1.7, 1.7], l: 11.6, ende: 12.2, t: 4.8, laufe: [[0, 3.4, 0]], dach: [-0.8, 12.4, -2.15, 2.15], zeichen: [-2.6, -2.6] },
];
/** Überdachte Bushaltestelle vor der Stadthalle: grüne Bögen entlang der Straße, Anfang und Ende im Maß von „U-Stadthalle“, halbe Breite. */
export const BUSDACH = { an: 'U-Stadthalle', von: [-0.6, -5.8], bis: [46, -5.8], halb: 1.35 } as const;

/** Aufzüge: Bauart, Mitte, Richtung der Tür, Höhe des Gehwegs, Punkte in ersetzten Häusern. */
export const AUFZUEGE: readonly { art: 'Stein' | 'Glas' | 'Rot' | 'Gruen'; at: readonly [number, number]; u: readonly [number, number]; y: number; haus?: readonly (readonly [number, number])[] }[] = [
  { art: 'Glas', at: [-9088.54, 1087.8], u: [-0.47246, -0.88135], y: 14.9 }, { art: 'Glas', at: [-9084.06, 1147.8], u: [0.4358, 0.90004], y: 14.94 },
  { art: 'Stein', at: [-8696.6, 1694.5], u: [-0.59437, -0.80419], y: 14.86 }, { art: 'Stein', at: [-8669, 1669.5], u: [0.59437, 0.80419], y: 14.9 }, { art: 'Stein', at: [-8738.8, 1651.1], u: [0.60813, 0.79384], y: 15.02 }, { art: 'Stein', at: [-8709, 1600.4], u: [0.81669, -0.57708], y: 14.98 },
  { art: 'Glas', at: [-7509.2, 2848.2], u: [0.78632, -0.61782], y: 14.55 }, { art: 'Glas', at: [-7490.6, 2846.3], u: [0.61782, 0.78632], y: 14.55 }, { art: 'Rot', at: [-6828.3, 4531.3], u: [0.72807, -0.6855], y: 12.72 }, { art: 'Rot', at: [-6809.2, 4513.9], u: [0.69668, 0.71738], y: 12.85 },
  { art: 'Glas', at: [-6392.96, 4973.26], u: [0.38539, -0.92275], y: 17.55 }, { art: 'Glas', at: [-6173.8, 5321.9], u: [-0.85802, 0.51362], y: 17.92, haus: [[-6174.2, 5322]] }, { art: 'Gruen', at: [-6103.2, 5760.4], u: [0.585, -0.81103], y: 16.22 }, { art: 'Gruen', at: [-6078.6, 5744.1], u: [-0.585, 0.81103], y: 16.22 },
];

/** Tiefe des Bodens unter y = 0 an der Stelle x; mit Podest läuft er in der Mitte 1,4 m eben. */
export function tiefe(a: Abgang, x: number): number { return -profil(a).reduce((y, [px, py], i, p) => (i && x > p[i - 1][0] ? p[i - 1][1] + (py - p[i - 1][1]) * Math.min(1, (x - p[i - 1][0]) / (px - p[i - 1][0])) : y), 0); }
/** Bodenprofil des Schachts [x, y]. */
export const profil = (a: Abgang): [number, number][] => [[-(a.vor ?? 0.01), 0], [0, 0], ...(a.podest ? [[a.l / 2 - 0.7, -a.t / 2], [a.l / 2 + 0.7, -a.t / 2]] as [number, number][] : []), [a.l, -a.t], [a.ende, -a.t]];
const welt = (a: Abgang, x: number, z: number): [number, number] => [a.o[0] + a.u[0] * x - a.u[1] * z, a.o[1] + a.u[1] * x + a.u[0] * z];
/** Zugänge der U-Bahn und Treppen der Unterführungen. */
export const SCHACHTE_ALLE: readonly Abgang[] = [...ABGAENGE, ...TREPPEN];
/** Treppen, an denen man in die U-Bahn steigt. */
export const EINSTIEGE: readonly Abgang[] = [...ABGAENGE, ...TREPPEN.filter((t) => ZUR_UBAHN.includes(t.model))];
/** Schächte für den Kachelbau: Umriss und Bodenprofil in der Welt. */
export const SCHAECHTE = SCHACHTE_ALLE.map((a) => { const [z0, z1] = a.innen, x0 = a.art === 'stein' ? 0 : -(a.vor ?? 0), m = (z0 + z1) / 2; return { ring: ([[x0, z0], [a.ende, z0], [a.ende, z1], [x0, z1]] as const).map(([x, z]) => welt(a, x, z)), line: profil(a).map(([x, y]) => { const [e, n] = welt(a, x, m); return [e, a.y + y, n] as [number, number, number]; }) }; });
/** Weg hinunter (m ab der obersten Stufe), wenn (x, z) in einem Treppenschacht liegt, sonst −1; `rand` weitet ihn. */
export const imSchacht = (x: number, z: number, rand = 0) => { for (const a of SCHACHTE_ALLE) { const dx = x - a.o[0], dz = z - a.o[1], s = dx * a.u[0] + dz * a.u[1], q = dz * a.u[0] - dx * a.u[1]; if (s >= -rand && s <= a.ende + rand && q >= a.innen[0] - rand && q <= a.innen[1] + rand) return Math.max(0, s); } return -1; };
/** Mündung am Fuß einer Treppe: Dort öffnet sich die Wand des Schachts zum Gang, das Modell zeichnet den Sturz darüber. */
export const muendung = (x: number, z: number) => SCHACHTE_ALLE.some((a) => { const dx = x - a.o[0], dz = z - a.o[1], s = dx * a.u[0] + dz * a.u[1], q = dz * a.u[0] - dx * a.u[1]; return Math.abs(s - a.ende) < 0.06 && q > a.innen[0] - 0.05 && q < a.innen[1] + 0.05; });

const DICK = 0.24, stufen = (a: Abgang, x: number) => (a.rand ?? [[0, 0]]).reduce((h, [px, ph], i, p) => (i && x > p[i - 1][0] ? p[i - 1][1] + (ph - p[i - 1][1]) * Math.min(1, (x - p[i - 1][0]) / (px - p[i - 1][0])) : i ? h : ph), 0);
function abgang(a: Abgang): Landmark {
  const [z0, z1] = a.innen, unten = -a.t - 1, hoch = a.art === 'dunkel' || a.art === 'glas' || a.art === 'traeger' || a.art === 'pavillon' || a.art === 'stein' || a.art === 'halle' || a.art === 'huette' ? 2.6 : 1.1, solids: Solid[] = [], w = (p: number, q: number, r: number, s: number, top: number) => solids.push(box(p, q, r, s, top, unten));
  for (let x = 0; x < a.ende - 0.1; x += 3) { const e = Math.min(a.ende, x + 3), top = hoch + stufen(a, e); w(x, e, z0 - DICK, z0, top); w(x, e, z1, z1 + DICK, top); } solids.push({ ...box(a.ende, a.ende + DICK, z0 - DICK, z1 + DICK, hoch + stufen(a, a.ende), 2.4 - a.t), unten: 2.4 - a.t }); // nur der Sturz, darunter geht es in den Gang
  if (a.vor && a.dach) { w(-a.vor, 0, z0 - DICK, z0, 2.6); }
  const quer = [...a.laufe].sort((p, q) => p[0] - q[0]); // Wangen der Rolltreppen
  for (const [z, b, roll] of quer) if (roll) for (const s of [-1, 1]) { const q = z + s * (b / 2 + 0.12); if (q > z0 + 0.1 && q < z1 - 0.1) for (let x = 0; x < a.l; x += 1.2) solids.push(box(x, x + 1.2, q - 0.08, q + 0.08, 0.95 - tiefe(a, x), unten)); }
  if (a.art === 'pavillon') for (const [x, z] of PAVILLON) solids.push(box(x - 0.15, x + 0.15, z - 0.15, z + 0.15, 3));
  if (a.zeichen) solids.push(box(a.zeichen[0] - 0.08, a.zeichen[0] + 0.08, a.zeichen[1] - 0.08, a.zeichen[1] + 0.08, 4));
  const m = (z0 + z1) / 2, breit = z1 - z0; return { model: a.model, file: a.durch ? 'unterwege' : 'ubahn', a: welt(a, -1, 0), b: welt(a, 1, 0), y: a.y, over: (a.haus ?? []).map(([x, z]) => welt(a, x, z)), reach: 230, open: true, solids,
    decks: a.laufe.map(([z, b]) => ({ w: b + 0.1, pts: profil(a).filter(([x]) => x >= 0).flatMap(([x, y], i) => [x, y + (i ? 0.08 : 0), z]) })), clear: frei(breit / 2 + 0.35, [a.art === 'offen' ? -2.4 : a.art === 'rot' ? -1.4 : 0.3, m], [a.ende, m]).map(([x, z, r]) => [x, z, r, 2] as const).concat(a.durch && a.art !== 'steig' ? [[-1.6, m, breit / 2 + 1.1, 1], [-3.6, m, breit / 2 + 1.1, 1]] as never[] : []) }; // davor stehen in der Karte noch die Mauern des längeren Schachts
}
/** Ecken des Pavillons am Hofgarten. */
export const PAVILLON: readonly (readonly [number, number])[] = [[-1.4, -3.7], [5, -7.7], [11.7, -4.3], [12, 3.2], [5.7, 7.2], [-1, 3.8]];
export const UBAHN: readonly Landmark[] = [...SCHACHTE_ALLE.map(abgang), ...AUFZUEGE.map((l): Landmark => ({ model: `U-Aufzug-${l.art}`, file: 'ubahn', a: [l.at[0] - l.u[0], l.at[1] - l.u[1]], b: [l.at[0] + l.u[0], l.at[1] + l.u[1]], y: l.y, over: l.haus ?? [], reach: 200, open: true, solids: [box(-1.15, 1.15, -1.1, 1.1, 3.4)], clear: [[0, 0, 1.4, 2]] }))];
