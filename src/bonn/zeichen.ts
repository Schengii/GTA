/**
 * Verkehrszeichen am Mast (`ThingKind.zeichen`): Der Text nennt die Tafeln von oben nach unten, `art` oder `art:Aufschrift`, getrennt durch `|`. Gesetzt von
 * `scripts/bonn/zeichen.mjs`, gezeichnet in `src/render/tafelArt.ts`. Rein und ohne Abhängigkeiten.
 */
/** Breite und Höhe der Tafeln (m), in der Größe für Straßen bis 80 km/h; nicht genannte sind 0,6 × 0,6. */
const MASS: Record<string, readonly [number, number]> = {
  yield: [0.86, 0.86], stop: [0.8, 0.8], children: [0.86, 0.86], warn: [0.86, 0.86], living: [0.96, 0.64], livingend: [0.96, 0.64], oneway: [0.8, 0.3], town: [1.0, 0.66], townend: [1.0, 0.66],
  plus: [0.46, 0.24], bake: [0.25, 1], keepright: [0.6, 0.6], halt: [0.54, 0.74], andreas: [0.9, 0.9],
  gruenpfeil: [0.3, 0.3], pfeiltafel: [1.5, 0.5], autobahn: [0.9, 0.9], autobahnende: [0.9, 0.9], ausfahrt: [2.2, 0.9], entfernung: [0.6, 1.6],
};
export const tafelMass = (art: string): readonly [number, number] => MASS[art] ?? [0.6, 0.6];
/**
 * Wegweisertafel `weis:<Grund>;<Block>;…[;@<seitlich dm>,<Maßstab %>]` (gesetzt von `scripts/bonn/vorwegweiser.mjs`): Grund und Farben g = gelb, b = blau, w = weiß; ein Block
 * ist `<Pfeil>~<Zeile>~…` mit Pfeil s, l, r, L, R (geradeaus, links, rechts, halb links, halb rechts), eine Zeile `<Farbe oder ->< Nummer>^<Ziel>`. An einer Schilderbrücke
 * (`portal:<Breite dm>|weis:…`) sagt `@`, wo die Tafel links vom rechten Pfosten hängt. Maße in Metern.
 */
export interface Weiser { grund: string; bloecke: { pfeil: string; h: number; zeilen: { farbe: string; nr: string; ziel: string }[] }[]; w: number; h: number; seitlich: number }
export const ZEILE = 0.3, NR = (nr: string) => nr.replace(/^[ABL] /, '').length * 0.115 + 0.2;
export function weiserMass(text: string): Weiser {
  const teile = text.split(';'), at = teile.at(-1)!.startsWith('@') ? teile.pop()!.slice(1).split(',').map(Number) : [0, 100], [grund, ...l] = teile;
  const bloecke = l.map((b) => { const [pfeil, ...z] = b.split('~'); return { pfeil, h: Math.max(0.62, z.length * ZEILE + 0.18), zeilen: z.map((q) => { const [kopf, ziel = ''] = q.split('^'); return { farbe: kopf[0], nr: kopf.slice(1), ziel }; }) }; });
  const breit = Math.max(...bloecke.flatMap((b) => b.zeilen.map((z) => (z.nr ? NR(z.nr) + 0.06 : 0) + z.ziel.length * 0.118))), k = at[1] / 100;
  return { grund, bloecke, w: Math.min(3.4, Math.max(1, breit + 0.86)) * k, h: (bloecke.reduce((s, b) => s + b.h, 0) + 0.06) * k, seitlich: at[0] / 10 };
}
/** Unterkante der untersten Tafel über dem Gehweg und Luft zwischen zwei Tafeln (m). */
const UNTEN = 2.15, LUFT = 0.025, /** Leitbake auf der Verkehrsinsel */ BAKE = 0.25, /** Tafeln, die tiefer stehen als über einem Gehweg */ TIEF: Record<string, number> = { bake: BAKE, pfeiltafel: 0.55, ausfahrt: 1.5, entfernung: 0.6, /** neben dem Rotlicht am Ampelmast */ gruenpfeil: 3.95 };
/** Tafeln eines Masts: Beschriftung, Mitte über dem Boden, Maße; dazu die Höhe des Masts. */
export function tafeln(text: string): { tafeln: { art: string; text: string; y: number; w: number; h: number }[]; mast: number } {
  const l = text.split('|').filter((t, i, a) => a.indexOf(t) === i).map((t) => { const art = t.split(':')[0], m = art === 'weis' ? weiserMass(t.slice(5)) : null, [w, h] = m ? [m.w, m.h] : tafelMass(art); return { art, text: t, y: 0, w, h }; }); let y = TIEF[l.at(-1)!.art] ?? UNTEN;
  for (const t of [...l].reverse()) { t.y = y + t.h / 2; y += t.h + LUFT; }
  return { tafeln: l, mast: y + 0.03 };
}
