/**
 * Gesamtfortschritt in Prozent aus festen Zielen (rein): Story, Päckchen, Stunts, Unternehmen, Immobilien, Tierfotos.
 * Gewichte ergeben 100; ein Teil ohne bekannte Gesamtzahl (Story vor dem Nachladen) zählt nicht mit.
 */
import { foundCount, COLLECTIBLE_COUNT } from '../world/collectibles';
import { stuntCount } from './stunts';
import { RAMP_COUNT } from '../world/ramps';
import { PHOTO_KINDS, photoCount } from './photo';
import { BIZ_ZIEL } from './bizPerks';
import { CITY_PROPERTIES } from './home';
import type { ProgressData } from './progress';

export interface CompletionPart { key: string; label: string; done: number; total: number; weight: number }

export const COMPLETION_WEIGHTS = { story: 40, packages: 15, stunts: 15, business: 12, property: 10, photos: 8 } as const;

/** Kaufbare Immobilien (das Zuhause gehört von Anfang an und zählt nicht). */
export const BUYABLE_PROPERTIES = CITY_PROPERTIES.filter((k) => k !== 'home');

export interface CompletionInput {
  story: number;
  /** Anzahl der Kapitel, 0 solange sie nicht geladen sind. */
  storyTotal: number;
  progress: ProgressData;
  /** Besessene Unternehmensarten (je Art zählt eins). */
  businessKinds: number;
  /** Besessene Immobilien-Schlüssel (inkl. „home“). */
  properties: readonly string[];
}

export function completionParts(c: CompletionInput): CompletionPart[] {
  const w = COMPLETION_WEIGHTS;
  return [
    { key: 'story', label: 'Story-Kapitel', done: Math.min(c.story, c.storyTotal), total: c.storyTotal, weight: w.story },
    { key: 'packages', label: 'Päckchen', done: foundCount(c.progress.pkgA, c.progress.pkgB), total: COLLECTIBLE_COUNT, weight: w.packages },
    { key: 'stunts', label: 'Stunt-Sprünge', done: Math.min(stuntCount(c.progress.stuntMask), RAMP_COUNT), total: RAMP_COUNT, weight: w.stunts },
    { key: 'business', label: 'Unternehmen', done: Math.min(c.businessKinds, BIZ_ZIEL), total: BIZ_ZIEL, weight: w.business },
    { key: 'property', label: 'Immobilien', done: c.properties.filter((p) => BUYABLE_PROPERTIES.includes(p)).length, total: BUYABLE_PROPERTIES.length, weight: w.property },
    { key: 'photos', label: 'Tierfotos', done: photoCount(c.progress.photoMask), total: PHOTO_KINDS.length, weight: w.photos },
  ];
}

const complete = (p: CompletionPart) => p.total > 0 && p.done >= p.total;

/** Prozent, abgerundet: 100 erst, wenn alles geschafft ist. */
export function completionPercent(parts: readonly CompletionPart[]): number {
  const known = parts.filter((p) => p.total > 0);
  const sum = known.reduce((a, p) => a + p.weight, 0);
  if (!sum) return 0;
  const got = known.reduce((a, p) => a + p.weight * Math.min(1, p.done / p.total), 0);
  return known.every(complete) ? 100 : Math.min(99, Math.floor((got / sum) * 100));
}

/** Meldungen für Teile, die seit `prev` fertig geworden sind (nur bei bekannter Gesamtzahl in beiden Ständen), und für 100 %. */
export function completionNews(prev: readonly CompletionPart[], next: readonly CompletionPart[]): string[] {
  const out: string[] = [];
  for (const n of next) {
    const p = prev.find((x) => x.key === n.key);
    if (p && p.total > 0 && complete(n) && !complete(p)) out.push(`${n.label.toUpperCase()}: ALLES GESCHAFFT`);
  }
  if (out.length && completionPercent(next) === 100 && next.every((n) => n.total > 0)) out.push('100 % – DIE STADT GEHÖRT DIR');
  return out;
}
