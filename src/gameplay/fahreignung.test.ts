import { describe, expect, it } from 'vitest';
import { MONAT, SPERRFRIST, ahnde, aktenText, darfFahren, leereAkte, parseAkte, punktestand, rotlicht, tempoFolgen } from './fahreignung';

describe('Fahreignungsregister', () => {
  it('Punkte und Fahrverbot nach der Tabelle', () => {
    const t = (z: number, i: boolean) => { const f = tempoFolgen(z, i); return [f.punkte, f.monate]; };
    expect([20, 21, 30, 31, 50, 51, 61].map((z) => t(z, true))).toEqual([[0, 0], [1, 0], [1, 0], [2, 1], [2, 1], [2, 2], [2, 3]]);
    expect([20, 21, 40, 41, 60, 61, 71].map((z) => t(z, false))).toEqual([[0, 0], [1, 0], [1, 0], [2, 1], [2, 1], [2, 2], [2, 3]]);
  });
  it('ermahnt bei vier, verwarnt bei sechs und entzieht bei acht Punkten', () => {
    const a = leereAkte(), rot = rotlicht(true), m = [0, 1, 2, 3].map((t) => ahnde(a, rot, t).join(' '));
    expect(m[0]).toContain('2 VON 8'); expect(m[1]).toContain('ERMAHNUNG'); expect(m[2]).toContain('VERWARNUNG'); expect(m[3]).toContain('ENTZOGEN');
    expect(darfFahren(a, SPERRFRIST * MONAT)).toBe(false); expect(darfFahren(a, 3 + SPERRFRIST * MONAT)).toBe(true); expect(punktestand(a, 4)).toBe(0);
  });
  it('zweimal 26 km/h zu schnell in einem Jahr bringt ein Fahrverbot, Punkte verfallen', () => {
    const a = leereAkte(), f = { betrag: 180, ...tempoFolgen(27, true) }; ahnde(a, f, 0, 27); expect(darfFahren(a, 1)).toBe(true); ahnde(a, f, 100, 27); expect(darfFahren(a, 101)).toBe(false); expect(darfFahren(a, 100 + MONAT)).toBe(true);
    expect(punktestand(a, 200)).toBe(2); expect(punktestand(a, 31 * MONAT)).toBe(0); expect(aktenText(a, 101)).toContain('Fahrverbot');
    const b = leereAkte(); ahnde(b, f, 0, 27); ahnde(b, f, 13 * MONAT, 27); expect(darfFahren(b, 13 * MONAT + 1)).toBe(true);
  });
  it('überlebt den Spielstand und verwirft Unsinn', () => {
    const a = leereAkte(); ahnde(a, rotlicht(true), 50); expect(parseAkte(JSON.parse(JSON.stringify(a)), 60)).toEqual(a);
    expect(parseAkte({ punkte: [{ n: 9, bis: 1e9 }, null], verbot: 'x', entzug: NaN }, 5)).toEqual(leereAkte()); expect(parseAkte(null, 0)).toEqual(leereAkte());
  });
});
