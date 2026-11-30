import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, changeSetting, parseSettings, settingRows } from './settings';

describe('Einstellungen', () => {
  it('liest Standardwerte bei leerem oder kaputtem Speicher', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{kaputt')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"radio":5,"sfx":"x","shadows":1}')).toEqual({ radio: 1, sfx: 1, shadows: true });
  });
  it('ändert Lautstärke in 10-%-Schritten innerhalb 0..1', () => {
    let s = { ...DEFAULT_SETTINGS };
    s = changeSetting(s, 'radio', -1); expect(s.radio).toBeCloseTo(0.9, 5);
    s = changeSetting({ ...s, radio: 0 }, 'radio', -1); expect(s.radio).toBe(0);
    s = changeSetting({ ...s, sfx: 1 }, 'sfx', 1); expect(s.sfx).toBe(1);
  });
  it('schaltet Schatten um und beschriftet Zeilen', () => {
    const s = changeSetting(DEFAULT_SETTINGS, 'shadows', 1);
    expect(s.shadows).toBe(false);
    expect(settingRows(s).map((r) => r.value)).toEqual(['100 %', '100 %', 'aus']);
  });
});
