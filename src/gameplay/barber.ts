import type { HairStyle } from '../npc/humanBody';
import type { ShopItem } from './shops';

/**
 * Friseur (rein): Frisuren, Bärte und Haarfarben der Spielerfigur. Die Reihenfolge der Posten im Laden ist Frisuren, Bärte, Farben;
 * die Wahl steht im Spielstand bei der Kleidung (`HomeState.hair`) und gilt für jedes Outfit ohne Kopfbedeckung.
 */
export type BeardStyle = 0 | 1 | 2;
export interface HairChoice { cut?: HairStyle; /** Farbe; fehlt sie, gilt der Naturton (bzw. die Farbe des Outfits) */ tint?: number; beard?: BeardStyle }

export const CUTS: readonly { name: string; price: number; cut: HairStyle }[] = [
  { name: 'Kurzhaarschnitt', price: 35, cut: 1 }, { name: 'Seitenscheitel', price: 45, cut: 8 }, { name: 'kurz geschoren', price: 25, cut: 13 }, { name: 'Locken', price: 70, cut: 6 },
  { name: 'lang und offen', price: 90, cut: 2 }, { name: 'Pferdeschwanz', price: 80, cut: 4 }, { name: 'Dutt', price: 80, cut: 5 }, { name: 'Rastazöpfe', price: 150, cut: 14 }, { name: 'Glatze', price: 20, cut: 0 },
];
export const BEARDS: readonly { name: string; price: number; beard: BeardStyle }[] = [
  { name: 'glatt rasiert', price: 15, beard: 0 }, { name: 'Dreitagebart', price: 20, beard: 1 }, { name: 'Vollbart', price: 35, beard: 2 },
];
export const TINTS: readonly { name: string; price: number; tint?: number }[] = [
  { name: 'Naturton', price: 40 }, { name: 'Schwarz', price: 60, tint: 0x15100c }, { name: 'Blond', price: 60, tint: 0xd2a860 }, { name: 'Kupferrot', price: 60, tint: 0x8a3c1a },
  { name: 'Silbergrau', price: 75, tint: 0xb4b6b8 }, { name: 'Blau', price: 95, tint: 0x2456a8 }, { name: 'Pink', price: 95, tint: 0xc2447e },
];
export const BARBER_ITEMS: ShopItem[] = [
  ...CUTS.map((c) => ({ label: `Frisur: ${c.name}`, price: c.price })), ...BEARDS.map((b) => ({ label: `Bart: ${b.name}`, price: b.price })), ...TINTS.map((t) => ({ label: `Farbe: ${t.name}`, price: t.price })),
];

/** So lange (s) nach einem Friseurbesuch passt die Beschreibung älterer Zeugen nicht mehr. */
export const NEW_LOOK_TIME = 240;

/** Wahl nach dem Kauf von Posten `index`; `null`, wenn man es schon so trägt. */
export function restyled(now: HairChoice | undefined, index: number): HairChoice | null {
  const h = { cut: 1 as HairStyle, beard: 0 as BeardStyle, ...now }, at = index - CUTS.length, ti = at - BEARDS.length;
  if (at < 0) return h.cut === CUTS[index].cut ? null : { ...now, cut: CUTS[index].cut };
  if (ti < 0) return h.beard === BEARDS[at].beard ? null : { ...now, beard: BEARDS[at].beard };
  const { tint } = TINTS[ti];
  if (h.tint === tint) return null;
  const { tint: _, ...rest } = now ?? {};
  return tint === undefined ? rest : { ...rest, tint };
}

/** Wahl aus einem Spielstand (Unbekanntes entfällt); `undefined`, wenn nichts übrig bleibt. */
export function parseHair(raw: unknown): HairChoice | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>, out: HairChoice = {};
  const cut = CUTS.find((c) => c.cut === o.cut), beard = BEARDS.find((b) => b.beard === o.beard), tint = TINTS.find((t) => t.tint !== undefined && t.tint === o.tint);
  if (cut) out.cut = cut.cut;
  if (beard) out.beard = beard.beard;
  if (tint) out.tint = tint.tint;
  return Object.keys(out).length ? out : undefined;
}
