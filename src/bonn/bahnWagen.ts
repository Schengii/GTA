/**
 * Bauarten der Bahnen in Bonn (rein): Wagen, Türen, Drehpunkte und Fahrwerte. Die Maße gehören zu den Modellen aus `scripts/blender/bonn_bahn.py`
 * (Straßen- und Stadtbahn, `bahn.bin`) und `scripts/blender/bonn_zuege.py` (Regionalzüge, `zuege.bin`); `scripts/bonn/linien.mjs` nennt je Linie die Bauart.
 */
export interface Wagen {
  /** Modell, davor gehängter Faltenbalg und gemeinsames Drehgestell, Türflügel */ model: string; balg: string | null; gestell: string | null; tuer: string;
  /** Läuft mit dem Führerstand nach hinten */ dreh: boolean; lang: number; breit: number; boden: number;
  /** Mitte des Wagens hinter der Zugspitze (m) */ ab: number;
  /** Drehpunkte vor und hinter der Wagenmitte (m) */ vorn: number; hinten: number;
  /** Mitten der Türen (m, in Fahrtrichtung positiv), halbe Breite */ tueren: readonly number[]; halb: number;
  /** Führerstand an der Spitze (1), am Schluss (-1), innen (0, Leuchten aus) */ licht: -1 | 0 | 1;
  /** Zielanzeige an der Front: Höhe, Abstand von der Wagenmitte, Höhe des Felds, Neigung; null = keine */ schild: readonly [y: number, z: number, h: number, neig: number] | null;
  /** Platz des Fahrers: Höhe und Abstand von der Wagenmitte; null = kein Führerstand vorn */ fahrer: readonly [y: number, z: number] | null; /** Oberkante der Fenster */ fenster: number;
  /** Sitzreihen: Beginn, Schritt, Ende (m), Abstand der Mitte von der Wand, Sitzhöhe */ sitze: readonly [z0: number, dz: number, z1: number, rand: number, y: number];
}
export interface Bauart {
  name: string; wagen: readonly Wagen[]; lang: number; /** Eisenbahn (sonst Bahn der Stadt) */ zug: boolean;
  /** Anfahren, Bremsen (m/s²), Halt mit offenen Türen (s) */ an: number; brems: number; halt: number;
}

type Schild = Wagen['schild'];
interface Stueck { model: string; lang: number; tueren: readonly number[]; /** eigenes Drehgestell vorn (Drehpunkt), sonst am Wagenübergang */ vorn?: number; hinten?: number; kopf?: boolean; schild?: Schild; fahrer?: readonly [number, number] }
interface Kit { breit: number; boden: number; fenster: number; halb: number; luecke: number; tuer: string; balg: string; gestell: string | null; sitz: readonly [vorn: number, dz: number, ende: number, rand: number, y: number]; kabine: number }

/** Setzt einen Zug zusammen: `l` = Wagen von vorn nach hinten, `null` = Kupplung zwischen zwei Einheiten. Der letzte Wagen vor einer Kupplung und am Schluss ist gedreht. */
function baue(name: string, k: Kit, l: readonly (Stueck | null)[], werte: Omit<Bauart, 'name' | 'wagen' | 'lang'>): Bauart {
  const wagen: Wagen[] = []; let ab = 0;
  l.forEach((q, i) => {
    if (!q) { ab += 0.9; return; } const vor = l[i - 1], dreh = !!q.kopf && !!vor, frei = q.lang / 2 + k.luecke / 2, a = q.vorn ?? frei, b = q.hinten ?? frei; if (vor) ab += k.luecke;
    const z1 = q.lang / 2 - (q.kopf ? k.kabine : 0.35);
    wagen.push({ model: q.model, tuer: k.tuer, balg: vor ? k.balg : null, gestell: vor ? k.gestell : null, dreh, lang: q.lang, breit: k.breit, boden: k.boden, fenster: k.fenster, halb: k.halb, ab: ab + q.lang / 2, vorn: dreh ? b : a, hinten: dreh ? a : b,
      tueren: q.tueren.map((t) => (dreh ? -t : t)), licht: !q.kopf || (i > 0 && !vor) || (dreh && l[i + 1] === null) ? 0 : dreh ? -1 : 1, schild: q.schild ?? null, fahrer: q.fahrer && !vor && i === 0 ? q.fahrer : null, sitze: [-q.lang / 2 + k.sitz[0], k.sitz[1], z1 - k.sitz[2], k.sitz[3], k.sitz[4]] });
    ab += q.lang;
  });
  return { name, wagen, lang: ab, ...werte };
}
const zug = (tuer: string, gestell: string | null, kabine: number): Kit => ({ breit: 2.82, boden: 0.8, fenster: 2.72, halb: 0.65, luecke: 0.8, tuer: `Zug-${tuer}-tuer`, balg: 'Zug-balg', gestell, sitz: [0.84, 0.9, 0.5, 0.56, 1.31], kabine });
const NF: Kit = { breit: 2.4, boden: 0.4, fenster: 2.48, halb: 0.66, luecke: 0.7, tuer: 'Bonn-nf-tuer', balg: 'Bonn-nf-balg', gestell: null, sitz: [0.75, 0.86, 0.55, 0.52, 0.89], kabine: 1.95 }, SB: Kit = { ...NF, breit: 2.65, boden: 1, fenster: 2.92, tuer: 'Bonn-sb-tuer', balg: 'Bonn-sb-balg', sitz: [0.75, 0.86, 0.55, 0.52, 1.49], kabine: 1.7 };
const nfK: Stueck = { model: 'Bonn-nf-kopf', lang: 10.6, tueren: [2.35, -2.9], vorn: 3.35, kopf: true, schild: [3.02, 4.472, 0.2, 0.53], fahrer: [1.1, 3.7] }, nfM: Stueck = { model: 'Bonn-nf-mitte', lang: 5.4, tueren: [0] };
const sbK: Stueck = { model: 'Bonn-sb-kopf', lang: 13.2, tueren: [2.3, -3.3], vorn: 3.4, kopf: true, schild: [2.92, 6.28, 0.25, 0.285], fahrer: [1.54, 5.35] };
const kopf = (t: string, lang: number, tueren: number[], vorn: number, schild: Schild, fahrer: [number, number], hinten?: number): Stueck => ({ model: `Zug-${t}-kopf`, lang, tueren, vorn, hinten, kopf: true, schild, fahrer }), mitte = (t: string, lang: number, tueren: number[], dreh?: number): Stueck => ({ model: `Zug-${t}-mitte`, lang, tueren, vorn: dreh, hinten: dreh });
const rx = kopf('rrx', 26, [5.4, -7.6], 8.6, [3.2, 12.042, 0.26, 0.804], [1.66, 10.9], 9.6), rxM = mitte('rrx', 25.2, [8.6, -8.6], 9.9), ml = kopf('ml', 25.2, [5.4, -5.6], 9, [3.15, 11.462, 0.26, 0.817], [1.64, 10.4]), tal = kopf('tal', 19.5, [-2.6], 5.6, [3.06, 8.445, 0.26, 0.921], [1.6, 7.5]), talM = mitte('tal', 15.6, [2.6]);
const ice = kopf('ice', 28.6, [5.4, -12.4], 8.8, [2.71, 11.77, 0.2, 1.13], [1.7, 9.6], 9.9), iceM = mitte('ice', 27.9, [12.2, -12.2], 9.9), iceS: Stueck = { ...iceM, model: 'Zug-ice-strom' };
const ic = kopf('ic', 26.4, [6.6, -11.4], 9, [3.14, 12.27, 0.22, 0.75], [1.6, 11.1], 9.2), icM = mitte('ic', 26.4, [11.4, -11.4], 9.2), lok: Stueck = { model: 'Zug-ic-lok', lang: 19.1, tueren: [], vorn: 4.2, hinten: 4.2, kopf: true, schild: null, fahrer: [1.68, 8.1] };
const lint = kopf('lint', 27, [4.2, -3.6], 9.6, [1.835, 13.401, 0.24, 0.368], [1.7, 11.4]), et = kopf('et', 17.4, [3.4, -4.4], 5.6, [2.835, 8.013, 0.22, 0.599], [1.48, 6.6]), etM = mitte('et', 15.6, [3.9, -3.9]);

/** Bauarten in der Reihenfolge von `WAGEN` in `linien.mjs`. */
const ZR: Kit = { breit: 2.36, boden: 0.8, fenster: 2.62, halb: 0.52, luecke: 0.8, tuer: 'Zug-zahn-tuer', balg: 'Zug-zahn-balg', gestell: null, sitz: [1.7, 0.9, 0.3, 0.56, 1.31], kabine: 1.5 }, zahn: Stueck = { model: 'Zug-zahn-kopf', lang: 11.6, tueren: [3.25, -3.25], vorn: 3.3, hinten: 3.3, kopf: true, schild: null, fahrer: [1.5, 4.7] };
export const BAUARTEN: readonly Bauart[] = [
  baue('Straßenbahn', NF, [nfK, nfM, nfK], { zug: false, an: 1.1, brems: 1.1, halt: 13 }),
  baue('Stadtbahn', SB, [sbK, sbK, null, sbK, sbK], { zug: false, an: 1, brems: 1.1, halt: 15 }),
  baue('Regionalexpress', zug('rrx', null, 3.4), [rx, rxM, rxM, rx], { zug: true, an: 0.8, brems: 0.75, halt: 26 }),
  baue('Mittelrheinbahn', zug('ml', 'Zug-jakob', 3.2), [ml, mitte('ml', 19, [4.6, -4.6]), ml], { zug: true, an: 0.8, brems: 0.75, halt: 24 }),
  baue('Regionalbahn', zug('tal', 'Zug-jakob', 3.6), [tal, talM, talM, tal], { zug: true, an: 0.8, brems: 0.75, halt: 24 }),
  baue('Regionalbahn', zug('lint', 'Zug-jakob', 2.9), [lint, mitte('lint', 25.6, [6.2, -6.2]), lint], { zug: true, an: 0.55, brems: 0.7, halt: 24 }),
  baue('Regionalbahn', zug('et', 'Zug-jakob', 2.5), [et, etM, etM, et], { zug: true, an: 0.8, brems: 0.75, halt: 24 }),
  baue('Hochgeschwindigkeitszug', zug('ice', null, 5.8), [ice, iceS, iceM, iceM, iceM, iceS, ice], { zug: true, an: 0.5, brems: 0.7, halt: 34 }),
  baue('Intercity', zug('ic', null, 2.9), [lok, icM, icM, icM, icM, icM, ic], { zug: true, an: 0.45, brems: 0.7, halt: 34 }),
  baue('Drachenfelsbahn', ZR, [zahn, zahn], { zug: true, an: 0.4, brems: 0.5, halt: 30 }),
];
/** Plätze eines Wagens (Doppelsitze): Seite, Lage und Blickrichtung wie in den Blender-Skripten. */
export function plaetze(w: Wagen): [sx: number, z: number, face: number][] {
  const out: [number, number, number][] = [], t = w.dreh ? w.tueren.map((d) => -d) : w.tueren, [z0, dz, z1] = w.sitze; let n = 0;
  if (w.model === 'Zug-rrx-mitte' || w.model === 'Zug-ic-lok') return out; // Doppelstock: die Sitze liegen auf zwei Ebenen, dort bleibt es bei leeren Reihen
  for (let z = z0; z < z1; z += dz) { if (t.some((d) => Math.abs(z - d) <= w.halb + (w.model.startsWith('Zug') ? 0.55 : 0.52))) continue; for (const sx of [-1, 1]) out.push([sx, z, n % 2 ? -1 : 1]); n++; }
  return w.dreh ? out.map(([a, z, f]) => [-a, -z, -f]) : out;
}
