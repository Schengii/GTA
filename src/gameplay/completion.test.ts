import { describe, expect, it } from 'vitest';
import { BUYABLE_PROPERTIES, COMPLETION_WEIGHTS, completionNews, completionParts, completionPercent, type CompletionInput } from './completion';
import { emptyProgress } from './progress';
import { RAMP_COUNT } from '../world/ramps';
import { BIZ_KINDS } from './business';

const ALL25 = 2 ** 25 - 1;
const none = (): CompletionInput => ({ story: 0, storyTotal: 12, progress: emptyProgress(), businessKinds: 0, properties: ['home'] });
const all = (): CompletionInput => ({ story: 12, storyTotal: 12, progress: { ...emptyProgress(), pkgA: ALL25, pkgB: ALL25, stuntMask: 2 ** RAMP_COUNT - 1, photoMask: 7 }, businessKinds: BIZ_KINDS.length, properties: ['home', ...BUYABLE_PROPERTIES] });

describe('Gesamtfortschritt', () => {
  it('Gewichte ergeben 100', () => {
    expect(Object.values(COMPLETION_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('0 % am Anfang, 100 % nur bei allem', () => {
    expect(completionPercent(completionParts(none()))).toBe(0);
    const full = completionParts(all());
    expect(full.every((p) => p.done === p.total)).toBe(true);
    expect(completionPercent(full)).toBe(100);
  });
  it('fast alles bleibt unter 100 %', () => {
    const c = all(); c.progress = { ...c.progress, photoMask: 3 }; // 2 von 3 Fotos: ein Drittel von 8 % fehlt
    expect(completionPercent(completionParts(c))).toBe(97);
    const d = all(); d.progress = { ...d.progress, pkgB: ALL25 - 1 }; // ein Päckchen fehlt: 0,3 % fehlen, trotzdem nicht 100
    expect(completionPercent(completionParts(d))).toBe(99);
  });
  it('Story halb fertig zählt 20 %', () => {
    expect(completionPercent(completionParts({ ...none(), story: 6 }))).toBe(20);
  });
  it('ungeladene Story zählt nicht und verfälscht nichts', () => {
    const c = { ...none(), storyTotal: 0, businessKinds: BIZ_KINDS.length };
    expect(completionPercent(completionParts(c))).toBe(Math.floor(COMPLETION_WEIGHTS.business / 60 * 100));
  });
  it('das Zuhause zählt nicht als gekaufte Immobilie', () => {
    expect(completionParts(none()).find((p) => p.key === 'property')!.done).toBe(0);
  });
});

describe('Meldungen', () => {
  it('meldet einen fertigen Bereich einmal', () => {
    const a = none(), b = { ...none(), progress: { ...emptyProgress(), photoMask: 7 } };
    expect(completionNews(completionParts(a), completionParts(b))).toEqual(['TIERFOTOS: ALLES GESCHAFFT']);
    expect(completionNews(completionParts(b), completionParts(b))).toEqual([]);
  });
  it('kein Fehlalarm, wenn die Story erst nachgeladen wird', () => {
    const before = { ...all(), storyTotal: 0 };
    expect(completionNews(completionParts(before), completionParts(all()))).toEqual([]);
  });
  it('meldet 100 % mit dem letzten Bereich', () => {
    const c = all(); c.progress = { ...c.progress, photoMask: 3 };
    expect(completionNews(completionParts(c), completionParts(all()))).toEqual(['TIERFOTOS: ALLES GESCHAFFT', '100 % – DIE STADT GEHÖRT DIR']);
  });
});
