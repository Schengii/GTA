import { describe, expect, it } from 'vitest';
import { WACHEN } from '../bonn/aufwachen';
import { bonnWachen } from './mapDots';
import { LEGENDE } from './mapLegend';

describe('Kartenlegende in Bonn', () => {
  const bonn = LEGENDE.filter((l) => 'heading' in l || !l.stadt).map((l) => ('heading' in l ? l.heading : l.label));
  it('zeigt dort kein FBI, Militär oder Ringbahn, wohl aber Wache und Krankenhaus', () => {
    expect(bonn.join()).not.toMatch(/FBI|Militär|Ringbahn|Waffen/);
    for (const l of ['Polizeiwache', 'Krankenhaus', 'Bushaltestelle', 'Markierung']) expect(bonn).toContain(l);
    expect(LEGENDE.some((l) => 'label' in l && l.label === 'FBI-Auftrag')).toBe(true);
  });
  it('Wachen und Kliniken stehen nur in Bonn auf der Karte', () => {
    const d = bonnWachen(WACHEN[0][0], WACHEN[0][1], 1000);
    expect(d.some((p) => p.kind === 'police' && p.glyph === 'P')).toBe(true);
    expect(d.some((p) => p.kind === 'civic')).toBe(true);
    expect(bonnWachen(0, 0, 1e6)).toEqual([]);
  });
});
