/**
 * Fitnessstudio, Bibliothek und Kirche: je eine Aktion (rein, ohne DOM). Der Stand liegt in der Statistik
 * (`ProgressData`), damit das Spielstandformat gleich bleibt. Sperrfristen zählen in Spielzeit (ein Spieltag = 600 s).
 */
import type { ProgressData } from './progress';
import type { ShopKind } from './shops';
import type { PlayerStats } from './health';

export const VISIT_COOLDOWN = 600;
export const FITNESS_STEP = 8;
export const FITNESS_MAX = 5;
export const READ_XP = 40;
/** Mit Segen kostet Tod oder Festnahme nur diesen Anteil. */
export const BLESSING_FACTOR = 0.5;

export const fitnessBonus = (p: Pick<ProgressData, 'fitness'>) => Math.min(FITNESS_MAX, p.fitness) * FITNESS_STEP;

/** Anteil und Obergrenze des Geldverlusts bei Tod oder Festnahme, mit Segen halbiert. */
export function blessedTerms(p: Pick<ProgressData, 'blessed'>, penalty: number, cap: number) {
  const f = p.blessed ? BLESSING_FACTOR : 1;
  return { penalty: penalty * f, cap: cap * f };
}

export interface VisitCtx { progress: ProgressData; stats: PlayerStats; gainXp: (n: number) => void; save: () => void }

const wait = (until: number, now: number) => `Heute nicht mehr. Wieder in ${Math.ceil((until - now) / 60)} Min.`;

/** Aktion im Gebäude; zahlt selbst und nur, wenn sie etwas bewirkt. */
export function visit(kind: ShopKind, price: number, c: VisitCtx): { ok: boolean; msg: string } {
  const p = c.progress, now = p.playSeconds;
  const no = (msg: string) => ({ ok: false, msg });
  const done = (msg: string) => { c.stats.money -= price; c.save(); return { ok: true, msg }; };
  if (kind === 'gym') {
    if (p.fitness >= FITNESS_MAX) return no('Du bist in Bestform.');
    if (now < p.gymAt) return no(wait(p.gymAt, now));
    if (c.stats.money < price) return no('Nicht genug Geld.');
    p.fitness++; p.gymAt = now + VISIT_COOLDOWN;
    c.stats.maxHealth += FITNESS_STEP; c.stats.heal(FITNESS_STEP);
    return done(`Gut trainiert: +${FITNESS_STEP} Höchstleben (${p.fitness}/${FITNESS_MAX}).`);
  }
  if (kind === 'library') {
    if (now < p.readAt) return no(wait(p.readAt, now));
    p.readAt = now + VISIT_COOLDOWN;
    c.gainXp(READ_XP);
    return done(`Wieder etwas gelernt: +${READ_XP} XP.`);
  }
  if (kind === 'church') {
    if (p.blessed) return no('Der Segen gilt noch.');
    if (c.stats.money < price) return no('Nicht genug Geld.');
    p.blessed = 1;
    return done('Gesegnet: Der nächste Tod oder die nächste Festnahme kostet nur die Hälfte.');
  }
  return no('Hier gibt es nichts zu tun.');
}
