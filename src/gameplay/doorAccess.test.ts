import { describe, expect, it } from 'vitest';
import { canHide, doorAccess } from './doorAccess';

describe('Türregel bei Fahndung', () => {
  it('ohne Fahndung stehen alle Türen offen', () => {
    for (const k of ['kiosk', 'bank', 'home', 'garage', 'police', 'prison'] as const) expect(doorAccess(k, 0, false)).toBe('open');
  });

  it('Läden und fremde Wohnungen schließen ab, Garage und eigene Wohnung verstecken bis 4 Sterne', () => {
    expect(doorAccess('bank', 1, false)).toBe('locked');
    expect(doorAccess('home', 2, false)).toBe('locked');
    expect(doorAccess('home', 2, true)).toBe('hide');
    expect(doorAccess('garage', 4, false)).toBe('hide');
    expect(doorAccess('garage', 5, false)).toBe('locked');
    expect(canHide('home', 4, true)).toBe(true);
    expect(canHide('home', 5, true)).toBe(false);
  });

  it('Wache: bis 3 Sterne zum Stellen offen, ab 4 sperren die Wachen; Sperrgebiete und Gefängnis bleiben offen', () => {
    expect(doorAccess('police', 3, false)).toBe('open');
    expect(doorAccess('police', 4, false)).toBe('guarded');
    for (const k of ['prison', 'military', 'barracks', 'armory', 'infirmary'] as const) expect(doorAccess(k, 5, false)).toBe('open');
  });
});
