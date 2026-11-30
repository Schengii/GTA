import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, changeSetting, parseSettings, settingRows } from './settings';

describe('Einstellungen', () => {
  it('liest Standardwerte bei leerem oder kaputtem Speicher', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{kaputt')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"radio":5,"sfx":"x","shadows":1}')).toEqual({ ...DEFAULT_SETTINGS, radio: 1, sfx: 1, shadows: true });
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
    expect(settingRows(s).map((r) => r.value)).toEqual(['100 %', '100 %', '100 %', '100 %', '100 %', 'aus']);
  });
  it('Motor, Sirenen und Umgebung sind einzeln einstellbar und alte Spielstände ohne diese Werte laden mit 100 %', () => {
    expect(parseSettings('{"radio":0.5,"sfx":0.7,"shadows":false}')).toEqual({ radio: 0.5, sfx: 0.7, motor: 1, sirens: 1, ambient: 1, shadows: false });
    let s = { ...DEFAULT_SETTINGS };
    s = changeSetting(s, 'motor', -1); s = changeSetting(s, 'motor', -1);
    s = changeSetting(s, 'sirens', -1);
    expect(s.motor).toBeCloseTo(0.8, 5); expect(s.sirens).toBeCloseTo(0.9, 5); expect(s.ambient).toBe(1);
    expect(changeSetting({ ...s, ambient: 0 }, 'ambient', -1).ambient).toBe(0);
    expect(parseSettings(JSON.stringify(s))).toEqual(s);
    expect(settingRows(s).map((r) => r.label)).toEqual(expect.arrayContaining(['Motor', 'Sirenen und Hubschrauber']));
  });
});
