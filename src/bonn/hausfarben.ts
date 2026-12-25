/** Farben von Wänden und Dächern, wo die Karte keine nennt. Ohne Abhängigkeiten außer dem Format, weil auch `scripts/bonn/fern.mjs` sie liest. */
import { type House, Style } from './format.ts';

/** Dacharten: Kies, Tonziegel, Schiefer, Blech, Glas. */
export const Roofing = { flach: 0, ziegel: 1, schiefer: 2, blech: 3, glas: 4 } as const;
export const pick = <T>(l: readonly T[], seed: number, k = 1) => l[Math.floor(((seed * 0.6180339 * k + k * 0.37) % 1) * l.length) % l.length];
/** Putz- und Steinfarben: Häufigkeit nach den Messungen an Denkmalfotos (`scripts/bonn/wandfarben.mjs`): überwiegend Cremeweiß und helles Beige, kräftige Farben und Klinker selten; Büros hell bis grau. */
const WALLS: Record<number, readonly number[]> = {
  [Style.schuppen]: [0xcfcac0, 0xb9b2a4, 0xd8d3c6, 0xa9a59b], [Style.gruenderzeit]: [0xede8e3, 0xe9e0d1, 0xe1dcd0, 0xe7ded2, 0xf0ebe2, 0xdbd0bc, 0xefe6d6, 0xe3d9c6, 0xe9e4dd, 0xd9cdb6, 0xf3d7a2, 0xddc89d, 0xe6d2ba, 0xcbac7b, 0xad6b59, 0x99604d, 0xdfb49f, 0xc9d1c6, 0xc7cfd4, 0xe4cfc6],
  [Style.altbau]: [0xefece4, 0xe9e5dd, 0xe9e1d4, 0xe2ddd3, 0xf4ede2, 0xe6d8c2, 0xdfd4c0, 0xf1dcb0, 0xd9b3a6, 0x96594a, 0xe8d6ce, 0xd8dad2], [Style.nachkrieg]: [0xf2eee9, 0xe6e0d4, 0xeae6de, 0x9a5a48, 0xded9d1, 0xeedfca, 0xf4f2ec, 0xdcdcd6, 0x8a5342, 0xe1d6c5, 0xf3ebdc, 0xefdca6, 0xd2d6d6, 0xe8e2d6, 0xa56a54, 0xd9c9b2],
  [Style.modern]: [0xf3f2ee, 0xe4e3de, 0xc9c6be, 0xd9cbb4, 0x9b6a52, 0xf6f5f2, 0xb8b4ac], [Style.buero]: [0xd9d6cd, 0xc4c2bb, 0xe6e4de, 0xb1a998, 0xcfc8b6, 0x9d9a92, 0xb98d6b], [Style.halle]: [0xc8ccce, 0xb3b8ba, 0xd6d3ca, 0x9fa9b0],
  [Style.kirche]: [0xc9b48d, 0xb8a27c, 0xd4c5a4, 0x8c5645], [Style.prunk]: [0xf2dfa6, 0xf5efe0, 0xead9b4, 0xe9c9a4], [Style.glas]: [0xc6cdd0, 0xaab4ba, 0xd5d5cf], [Style.einfamilien]: [0xf3f0e8, 0xebe3d0, 0xe5d2ad, 0xf6f4ee, 0xdccbb8, 0x935d4c, 0xd3d9d6],
  [Style.fachwerk]: [0xefebe2, 0xf2efe8, 0xe9e4d8, 0xefebe2, 0xe8dcc0], [Style.dach]: [0xb9bdbf], [Style.treibhaus]: [0xd8e2e0],
};
const TILES = [0x6e4133, 0x7c4a3b, 0x5f3a31, 0x82523f, 0x4d4a49, 0x3f4145, 0x574039], SLATE = [0x3a3f46, 0x33383e, 0x454a52, 0x3d3b40];
type Haus = Pick<House, 'style' | 'seed' | 'color' | 'roofColor'>;
export const wandfarbe = (h: Haus) => h.color || pick(WALLS[h.style], h.seed);
/** Dachart nach Neigung (`slope` = waagerechter Anteil der Normalen) und Bauweise. */
export function dachart(h: Haus, slope: number): number {
  const dark = h.style === Style.gruenderzeit || h.style === Style.prunk || h.style === Style.kirche || h.style === Style.altbau;
  return h.style === Style.treibhaus ? Roofing.glas : slope < 0.12 ? Roofing.flach : h.style === Style.halle || (slope < 0.2 && !dark) ? Roofing.blech : dark && h.seed % 5 !== 0 ? Roofing.schiefer : Roofing.ziegel;
}
export function dachfarbe(h: Haus, slope: number): number {
  const sort = dachart(h, slope); if (h.roofColor && slope >= 0.12) return h.roofColor;
  return sort === Roofing.schiefer ? pick(SLATE, h.seed, 3) : sort === Roofing.ziegel ? pick(TILES, h.seed, 3) : sort === Roofing.blech ? pick([0x8d9296, 0x7a7f83, 0x9aa09f], h.seed, 3) : sort === Roofing.glas ? 0xbfd4d6 : pick([0x8a8781, 0x77746f, 0x9b978f, 0x66645f], h.seed, 3);
}
