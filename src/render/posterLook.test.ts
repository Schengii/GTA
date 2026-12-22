import { describe, expect, it } from 'vitest';
import { posterLook } from './posterLook';

describe('Farben der Fassadenschilder', () => {
  it('Einrichtungen haben feste Farben, unabhängig vom Würfelwert', () => {
    for (const t of ['KRANKENHAUS', 'FBI', 'FBI HAUPTQUARTIER', 'RETTUNGSWACHE', 'FEUERWEHR', 'POLIZEIPRÄSIDIUM', 'BANK']) {
      expect(posterLook(t, 0)).toEqual(posterLook(t, 5));
      expect(posterLook(t, 0).stripes).toBe(false);
    }
  });
  it('Feuerwehr und Rettung sind rot, auch am Flughafen; das Krankenhaus sieht anders aus', () => {
    expect(posterLook('FLUGHAFEN-FEUERWEHR', 1)).toEqual(posterLook('RETTUNGSWACHE', 2));
    expect(posterLook('KRANKENHAUS', 1).bg).not.toBe(posterLook('RETTUNGSWACHE', 1).bg);
  });
  it('übrige Texte behalten ihr gestreiftes Werbeschild', () => {
    expect(posterLook('FITNESS', 1).stripes).toBe(true);
    expect(posterLook('FITNESS', 1).bg).not.toBe(posterLook('FITNESS', 2).bg);
  });
});
