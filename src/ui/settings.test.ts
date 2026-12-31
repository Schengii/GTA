import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, changeSetting, parseSettings, settingRows, QUALITY, pixelRatioFor } from './settings';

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
    expect(settingRows(s).map((r) => r.value)).toEqual(['normal', '100 %', 'an', '100 %', '100 %', '100 %', 'an', '100 %', 'aus', 'hoch', 'an', 'Verfolger', 'klassisch', 'an', '100 %', 'aus', 'Sommer', 'normal', 'an', 'an']);
  });
  it('Motor, Sirenen und Umgebung sind einzeln einstellbar und alte Spielstände ohne diese Werte laden mit 100 %', () => {
    expect(parseSettings('{"radio":0.5,"sfx":0.7,"shadows":false}')).toEqual({ difficulty: 1, radio: 0.5, sfx: 0.7, motor: 1, sirens: 1, ambient: 1, shadows: false, quality: 2, mouse: 1, invertY: false, crashes: true, blackouts: true, effects: true, ego: false, season: 1, flood: false, handling: 0, rumble: true, funk: true, sprecher: true });
    let s = { ...DEFAULT_SETTINGS };
    s = changeSetting(s, 'motor', -1); s = changeSetting(s, 'motor', -1);
    s = changeSetting(s, 'sirens', -1);
    expect(s.motor).toBeCloseTo(0.8, 5); expect(s.sirens).toBeCloseTo(0.9, 5); expect(s.ambient).toBe(1);
    expect(changeSetting({ ...s, ambient: 0 }, 'ambient', -1).ambient).toBe(0);
    expect(parseSettings(JSON.stringify(s))).toEqual(s);
    expect(settingRows(s).map((r) => r.label)).toEqual(expect.arrayContaining(['Motor', 'Sirenen und Hubschrauber']));
  });
  it('Jahreszeit: Voreinstellung Sommer, läuft im Kreis, unbekannte Werte fallen auf Sommer zurück', () => {
    let s = parseSettings(null); expect(s.season).toBe(1); expect(parseSettings('{"season":9}').season).toBe(1); expect(parseSettings('{"season":3}').season).toBe(3);
    const namen: string[] = []; for (let i = 0; i < 4; i++) { s = changeSetting(s, 'season', 1); namen.push(settingRows(s).find((r) => r.key === 'season')!.value); } expect(namen).toEqual(['Herbst', 'Winter', 'Frühling', 'Sommer']); expect(changeSetting({ ...s, season: 0 }, 'season', -1).season).toBe(3);
  });
  it('Grafikstufe: Standard hoch, schaltet stufenweise und bleibt in 0..2, alte Stände ohne Wert laden hoch', () => {
    expect(parseSettings(null).quality).toBe(2);
    expect(parseSettings(JSON.stringify({ radio: 0.5 })).quality).toBe(2);
    expect(parseSettings(JSON.stringify({ quality: 7 })).quality).toBe(2);
    let s = parseSettings(JSON.stringify({ quality: 0 }));
    expect(s.quality).toBe(0);
    s = changeSetting(s, 'quality', -1); expect(s.quality).toBe(0);
    s = changeSetting(s, 'quality', 1); expect(s.quality).toBe(1);
    s = changeSetting(changeSetting(s, 'quality', 1), 'quality', 1); expect(s.quality).toBe(2);
    expect(settingRows(s).find((r) => r.key === 'quality')!.value).toBe('hoch');
  });
  it('Maus: Empfindlichkeit in 25-%-Schritten von 25 bis 300 %, Y-Umkehr schaltet um, alte Stände laden 100 % und aus', () => {
    expect(parseSettings('{}')).toMatchObject({ mouse: 1, invertY: false });
    expect(parseSettings('{"mouse":9,"invertY":true}')).toMatchObject({ mouse: 3, invertY: true });
    let s = changeSetting(DEFAULT_SETTINGS, 'mouse', 1); expect(s.mouse).toBe(1.25);
    for (let i = 0; i < 10; i++) s = changeSetting(s, 'mouse', -1);
    expect(s.mouse).toBe(0.25);
    expect(changeSetting(s, 'invertY', 1).invertY).toBe(true);
    expect(parseSettings(JSON.stringify(s))).toEqual(s);
  });
  it('Ereignisse: Unfälle und Stromausfälle sind standardmäßig an, schalten um, alte Stände laden an', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ crashes: true, blackouts: true });
    expect(parseSettings('{}')).toMatchObject({ crashes: true, blackouts: true });
    expect(parseSettings('{"crashes":false,"blackouts":false}')).toMatchObject({ crashes: false, blackouts: false });
    const s = changeSetting(changeSetting(DEFAULT_SETTINGS, 'crashes', 1), 'blackouts', 1);
    expect(s).toMatchObject({ crashes: false, blackouts: false });
    expect(settingRows(s).filter((r) => r.key === 'crashes' || r.key === 'blackouts').map((r) => r.value)).toEqual(['aus', 'aus']);
    // Lichteffekte: an als Standard, alte Einstellungen ohne Wert laden mit an, umschaltbar
    expect(parseSettings('{}').effects).toBe(true);
    expect(parseSettings('{\"effects\":false}').effects).toBe(false);
    expect(changeSetting(DEFAULT_SETTINGS, 'effects', 1).effects).toBe(false);
    expect(parseSettings(JSON.stringify(s))).toEqual(s);
  });
  it('Grafikstufe: niedrigere Stufe kostet nie mehr (Pixel, Schattenkarte, Sichtweite)', () => {
    for (const dpr of [1, 1.5, 2, 3]) {
      expect(pixelRatioFor(0, dpr)).toBeLessThan(pixelRatioFor(1, dpr) + 1e-9);
      expect(pixelRatioFor(1, dpr)).toBeLessThanOrEqual(pixelRatioFor(2, dpr));
      expect(pixelRatioFor(2, dpr)).toBeLessThanOrEqual(2);
    }
    expect(pixelRatioFor(0, 1)).toBe(0.75);
    expect(QUALITY[0].shadowMap).toBeLessThan(QUALITY[1].shadowMap);
    expect(QUALITY[1].view).toBeLessThan(QUALITY[2].view);
  });
});
