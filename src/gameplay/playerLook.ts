import type { HumanOpts } from '../npc/human';
import { OUTFITS, type HomeState } from './home';

const SKIN = 0xf0c8a0, NATURAL = 0x2a1c12;
export type PlayerLook = HumanOpts & { shirt: number; pants: number; skin: number; hair: number };

/**
 * Aussehen der Spielerfigur aus Kleidung und Friseurwahl; `inmate` = Anstaltskleidung (Haft, nach einem Ausbruch). Unter einer Mütze
 * zählt nur der Bart; `hair` ist dann deren Farbe.
 */
export function playerLook(h: Pick<HomeState, 'outfit' | 'hair'>, inmate = false): PlayerLook {
  const o = OUTFITS[h.outfit] ?? OUTFITS[0], c = h.hair ?? {}, cap = o.hairStyle === 3 && !inmate;
  const head = { skin: SKIN, scale: 1.1, hairStyle: cap ? 3 : c.cut ?? (o.hairStyle === 3 ? 1 : o.hairStyle), hair: cap ? o.hair ?? NATURAL : c.tint ?? (o.hairStyle === 3 ? NATURAL : o.hair ?? NATURAL),
    ...(c.beard ? { beard: true, seed: c.beard === 2 ? 0.47 : 0.3 } : {}) } as const; // Stoppeln oder Vollbart entscheidet `seed` (humanBody.ts)
  if (inmate) return { ...head, shirt: 0xe0691a, pants: 0xd9611a, shoes: 0xe8e4d8, accent: 0xf2f2f2, shortSleeves: true };
  return { ...head, shirt: o.shirt, pants: o.pants, top: o.top, accent: o.accent, shortSleeves: o.shortSleeves, shorts: o.shorts };
}
