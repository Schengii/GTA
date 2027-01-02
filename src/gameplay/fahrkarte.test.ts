import { describe, expect, it } from 'vitest';
import { ABO, ANZEIGE_AB, EINZEL, ENTGELT, FRIST, Fahrkarten, MONAT, STRAFE, parseFahrkarten } from './fahrkarte';

const neu = (rnd = 0) => new Fahrkarten(parseFahrkarten(null, 0), () => rnd);
const lage = (o = {}) => ({ steht: false, taste: false, geld: 500, jetzt: 10, ...o });
/** Fährt ab und wartet, bis die Kontrolleure am Platz sind. */
const bisDa = (f: Fahrkarten) => { expect(f.step(0.1, lage())).toEqual({ art: 'zugestiegen' }); for (let i = 0; i < 200; i++) if (f.step(0.1, lage())?.art === 'da') return; throw Error('nie da'); };

describe('Fahrkarten', () => {
  it('Einzelfahrschein gilt zum Umsteigen und läuft ab, aber nicht mitten in der Fahrt', () => {
    const f = neu(1); f.einsteigen(true, 0); expect(f.gilt(EINZEL - 1)).toBe('einzel'); expect(f.gilt(EINZEL)).toBeNull();
    f.step(0.1, lage({ jetzt: EINZEL + 50 })); expect(f.mit).toBe(true); f.aussteigen(true, 0); f.einsteigen(false, EINZEL + 60); expect(f.mit).toBe(false);
  });
  it('mit Karte: zeigen kostet nichts, kontrolliert wird einmal je Fahrt', () => {
    const f = neu(); f.einsteigen(true, 0); bisDa(f); expect(f.step(0.1, lage({ taste: true }))).toEqual({ art: 'gezeigt' });
    for (let i = 0; i < 20; i++) expect(f.step(0.1, lage({ steht: i % 2 === 0 }))).toBeNull(); expect(f.stand.faelle).toBe(0);
  });
  it('ohne Karte: 60 €, auch wer nicht antwortet; beim dritten Mal Anzeige; was fehlt, kommt als Rechnung', () => {
    const f = neu(); let e = null;
    for (let n = 1; n <= ANZEIGE_AB; n++) {
      f.einsteigen(false, 10); bisDa(f); if (n === 1) { for (let t = 0; t < FRIST + 1 && !e; t += 0.5) e = f.step(0.5, lage()); } else e = f.step(0.1, lage({ taste: true, geld: 100 }));
      expect(e).toMatchObject({ art: 'bezahlt', betrag: n < ANZEIGE_AB ? ENTGELT : ENTGELT + STRAFE, anzeige: n === ANZEIGE_AB }); f.aussteigen(true, 0);
    }
    expect(f.stand.offen).toBe(ENTGELT + STRAFE - 100); expect(f.stand.faelle).toBe(0); expect(f.rechnung(50)).toBe(0); expect(f.rechnung(1000)).toBe(260); expect(f.rechnung(1000)).toBe(0);
  });
  it('aussteigen: vorher unbehelligt, am Platz Flucht, an der Endstation wird kassiert', () => {
    const f = neu(); f.einsteigen(false, 10); f.step(0.1, lage()); expect(f.phase).toBe('kommen'); expect(f.aussteigen(true, 500)).toBeNull();
    f.einsteigen(false, 10); bisDa(f); expect(f.aussteigen(true, 500)).toEqual({ art: 'flucht' });
    f.einsteigen(false, 10); bisDa(f); expect(f.aussteigen(false, 500)?.art).toBe('bezahlt');
  });
  it('Deutschlandticket: unterwegs kaufen, aber nicht mehr bei der Kontrolle', () => {
    const f = neu(); f.einsteigen(false, 10); f.step(0.1, lage()); expect(f.step(0.1, lage({ taste: true }))).toBeNull();
    const g = neu(1); g.einsteigen(false, 10); expect(g.step(0.1, lage({ taste: true, geld: ABO - 1 }))).toBeNull(); expect(g.step(0.1, lage({ taste: true }))).toEqual({ art: 'abo' }); expect(g.mit).toBe(true); expect(g.gilt(MONAT)).toBe('abo'); expect(g.gilt(MONAT + 11)).toBeNull();
  });
  it('liest gespeicherte Stände streng', () => {
    expect(parseFahrkarten({ abo: 1e12, einzel: 'x', faelle: -3, offen: NaN }, 100)).toEqual({ abo: 100 + MONAT, einzel: 0, faelle: 0, offen: 0 });
  });
});
