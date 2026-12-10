import { describe, expect, it } from 'vitest';
import { PHOTO_FILTERS, nextFilter, photoFileName } from './photoFilter';

describe('Fotomodus', () => {
  it('Filter wechseln im Kreis, ungültiger Stand beginnt bei 0', () => {
    expect(nextFilter(0)).toBe(1);
    expect(nextFilter(PHOTO_FILTERS.length - 1)).toBe(0);
    expect(nextFilter(-3)).toBe(0);
    expect(nextFilter(1.5)).toBe(0);
    expect(nextFilter(NaN)).toBe(0);
  });
  it('erster Filter verändert das Bild nicht, jeder hat eindeutige Kennung', () => {
    expect(PHOTO_FILTERS[0].css).toBe('none');
    expect(new Set(PHOTO_FILTERS.map((f) => f.id)).size).toBe(PHOTO_FILTERS.length);
  });
  it('Dateiname aus Zeit und Filter, ungültiger Index fällt auf einen gültigen zurück', () => {
    const d = new Date(2026, 11, 9, 4, 5, 6);
    expect(photoFileName(d, 1)).toBe('foto-2026-12-09-04-05-06-sepia.png');
    expect(photoFileName(d, 99)).toBe(`foto-2026-12-09-04-05-06-${PHOTO_FILTERS[PHOTO_FILTERS.length - 1].id}.png`);
    expect(photoFileName(d, -5)).toContain('-normal.png');
  });
});
