/**
 * Aufgemalte Zeichen auf Bonner Fahrbahnen (`ThingKind.bodenzeichen`): Abbiegepfeile, Fahrrad, BUS, 30. Reine Formen im eigenen Bauraum: x nach rechts, y in
 * Fahrtrichtung (m), Mitte bei 0. Gesetzt von `scripts/bonn/bodenzeichen.mjs`, auf das Gelände gelegt in `buildGround.ts`.
 */
/** Striche (Breite und Punkte [x, y, …]) und Flächen (Vielecke, gewölbt nach außen). */
export interface BodenForm { striche: { w: number; p: number[] }[]; flaechen: number[][] }

/** Pfeil nach RMS, 5 m lang: gemeinsamer Schaft, je Richtung ein Ast mit Spitze. */
function pfeil(arten: string): BodenForm {
  const f: BodenForm = { striche: [], flaechen: [] }, W = 0.16, s = arten.includes('s'), seiten = [...arten].filter((a) => a !== 's');
  f.striche.push({ w: W, p: [0, -2.5, 0, s ? 0.95 : 0.25] }); if (s) f.flaechen.push([-0.32, 0.9, 0, 2.5, 0.32, 0.9]);
  for (const a of seiten) { // l, r = abbiegen; h, v = halb links, halb rechts
    const k = a === 'l' || a === 'h' ? -1 : 1, y0 = s ? -1.1 : 0.2;
    if (a === 'l' || a === 'r') { f.striche.push({ w: W, p: [0, y0, k * 0.1, y0 + 0.45, k * 0.42, y0 + 0.78] }); f.flaechen.push([k * 0.36, y0 + 0.28, k * 1.05, y0 + 1.02, k * 0.36, y0 + 1.34]); }
    else { f.striche.push({ w: W, p: [0, y0, k * 0.22, y0 + 0.75, k * 0.5, y0 + 1.25] }); f.flaechen.push([k * 0.2, y0 + 1.35, k * 0.78, y0 + 2.2, k * 0.84, y0 + 0.98]); }
  }
  return f;
}
const kreis = (x: number, y: number, rx: number, ry: number, n = 12) => Array.from({ length: n + 1 }, (_, k) => [x + Math.sin((k / n) * Math.PI * 2) * rx, y + Math.cos((k / n) * Math.PI * 2) * ry]).flat();
/** Fahrrad in Seitenansicht, 1,1 m breit und zur Fahrt hin gestreckt. */
const RAD: BodenForm = { flaechen: [], striche: [
  { w: 0.055, p: kreis(-0.32, -0.32, 0.2, 0.36) }, { w: 0.055, p: kreis(0.32, -0.32, 0.2, 0.36) }, { w: 0.055, p: [-0.32, -0.32, -0.17, 0.26, 0.18, 0.26, -0.03, -0.32, -0.32, -0.32] }, { w: 0.055, p: [-0.03, -0.32, -0.2, 0.44] }, { w: 0.055, p: [-0.3, 0.44, -0.1, 0.44] }, { w: 0.055, p: [0.32, -0.32, 0.16, 0.5, 0.3, 0.56] },
] };
/** Buchstaben und Ziffern, 1 × 1; auf der Straße 0,55 m breit und in Fahrtrichtung gestreckt. */
const SCHRIFT: Record<string, number[][]> = {
  B: [[0, 0, 0, 1, 0.65, 1, 0.9, 0.88, 0.9, 0.64, 0.65, 0.52, 0, 0.52], [0.65, 0.52, 1, 0.38, 1, 0.13, 0.7, 0, 0, 0]], U: [[0, 1, 0, 0.18, 0.22, 0, 0.78, 0, 1, 0.18, 1, 1]], S: [[1, 0.86, 0.78, 1, 0.22, 1, 0, 0.86, 0, 0.64, 0.2, 0.53, 0.8, 0.47, 1, 0.36, 1, 0.14, 0.78, 0, 0.22, 0, 0, 0.14]],
  3: [[0, 0.88, 0.22, 1, 0.76, 1, 0.96, 0.88, 0.96, 0.64, 0.74, 0.52, 0.35, 0.52], [0.74, 0.52, 1, 0.38, 1, 0.13, 0.78, 0, 0.22, 0, 0, 0.12]], 0: [[0.25, 0, 0, 0.16, 0, 0.84, 0.25, 1, 0.75, 1, 1, 0.84, 1, 0.16, 0.75, 0, 0.25, 0]],
};
function wort(text: string, b: number, h: number, w = 0.13): BodenForm {
  const f: BodenForm = { striche: [], flaechen: [] }, l = [...text], ges = l.length * b + (l.length - 1) * b * 0.42;
  l.forEach((c, i) => { const x0 = -ges / 2 + i * b * 1.42; for (const s of SCHRIFT[c] ?? []) f.striche.push({ w, p: s.map((v, k) => (k % 2 ? (v - 0.5) * h : x0 + v * b)) }); }); return f;
}
/** Zickzack an Haltestellen (Zeichen 299), 12 m lang, 1,6 m breit. */
const ZICKZACK: BodenForm = { flaechen: [], striche: [{ w: 0.12, p: Array.from({ length: 9 }, (_, k) => [k % 2 ? 0.75 : -0.75, -6 + k * 1.5]).flat() }] };

/** Bodenleitelemente für Blinde (DIN 32984), y zeigt zur Fahrbahn: Rippen alle 7 cm, Noppen im Raster von 10 cm. */
const rippen = (b: number, t: number, quer = false, x0 = 0, y0 = 0): BodenForm['striche'] => { const [l, n] = quer ? [b, t] : [t, b], k = Math.floor(n / 0.07); return Array.from({ length: k }, (_, i) => { const v = (i - (k - 1) / 2) * 0.07; return { w: 0.032, p: quer ? [x0 - l / 2, y0 + v, x0 + l / 2, y0 + v] : [x0 + v, y0 - l / 2, x0 + v, y0 + l / 2] }; }); };
const noppen = (b: number, t: number, x0 = 0, y0 = 0): number[][] => { const n = Math.round(b / 0.1), m = Math.round(t / 0.1), o: number[][] = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = x0 + (i - (n - 1) / 2) * 0.1, y = y0 + (j - (m - 1) / 2) * 0.1; o.push([x - 0.034, y, x, y + 0.034, x + 0.034, y, x, y - 0.034]); } return o; };
/** Übergang: Richtungsfeld an der Bordkante (y = 0), dahinter der Auffindestreifen quer über den Gehweg (Länge in dm). */
const uebergang = (lang: number): BodenForm => ({ striche: rippen(1.8, 0.6, false, 0, -0.6), flaechen: noppen(0.6, lang / 10, 0, -0.95 - lang / 20) });
/** Haltestelle: Einstiegsfeld mit Rippen längs der Bordkante, Auffindestreifen und Leitstreifen von 6 m. */
const einstieg = (lang: number): BodenForm => ({ striche: [...rippen(1.2, 0.9, true, 0, -0.95), ...rippen(5, 0.3, true, -3.1, -0.65)], flaechen: noppen(0.9, lang / 10, 0, -1.45 - lang / 20) });

/** Zeichen in fester Reihenfolge; die Stelle steht in den Kacheln (`n`), Neues nur hinten anfügen. */
export const BODEN: readonly (readonly [string, BodenForm])[] = [
  ...['s', 'l', 'r', 'sl', 'sr', 'lr', 'slr', 'h', 'v', 'sh', 'sv'].map((a) => [a, pfeil(a)] as const),
  ['rad', RAD], ['BUS', wort('BUS', 0.5, 2.6)], ['30', wort('30', 0.62, 2.4)], ['zickzack', ZICKZACK],
  ['taktil-8', uebergang(8)], ['taktil-16', uebergang(16)], ['taktil-24', uebergang(24)], ['einstieg-8', einstieg(8)], ['einstieg-16', einstieg(16)], ['richtungsfeld', { striche: rippen(1.8, 0.6, false, 0, -0.6), flaechen: [] }],
];
export const bodenNummer = (name: string) => BODEN.findIndex((b) => b[0] === name);
