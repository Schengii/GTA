import { describe, expect, it } from 'vitest';
import type { BusLinie } from './busNetz';
import { Linienfahrt, angebote, zeit } from './linienfahrt';

/** Gerade Linie mit Halten alle 300 m; Fahrplan: alle 40 s eine Abfahrt. */
const linie = (n = 6, mehr: Partial<BusLinie> = {}): BusLinie => ({ nr: 1, linie: '604', von: 'A', nach: 'B', nacht: false, halte: Array.from({ length: n }, (_, i) => ({ i, s: 0, at: i * 300, name: `Halt ${i}`, x: i * 300, z: 0, ab: 10 + i * 40 })), ...mehr } as unknown as BusLinie);
const fahrt = (n = 6) => new Linienfahrt(linie(n), 0, (h) => ({ x: h * 300, z: 0 }));
/** Fährt von Halt zu Halt: `halte` s Aufenthalt, `reise` s unterwegs. */
function fahre(f: Linienfahrt, halte: number, reise: number) {
  const ev: string[] = [];
  const tu = (s: number, x: (k: number) => number, v: number) => { for (let t = 0; t < s; t += 0.1) { const e = f.step(0.1, x(t / s), 0, v); if (e) ev.push(e.art === 'ab' ? (e.puenktlich ? 'ab+' : 'ab-') : e.art); } };
  for (let h = 0; h < f.linie.halte.length && !f.fertig; h++) { tu(halte, () => h * 300, 0); tu(reise, (k) => (h + k) * 300, 9); }
  return ev;
}

describe('Buslinie selbst fahren', () => {
  it('Halt für Halt bis zur Endstation, pünktlich bringt Zuschlag', () => {
    const f = fahrt(), ev = fahre(f, 7, 33); expect(ev.filter((e) => e === 'da')).toHaveLength(6); expect(ev.filter((e) => e === 'ab+')).toHaveLength(5); expect(ev[ev.length - 1]).toBe('ende'); expect(f.puenktlich).toBe(6);
    const spaet = fahrt(), e2 = fahre(spaet, 7, 90); expect(e2).toContain('ab-'); expect(spaet.puenktlich).toBeLessThan(6); expect(spaet.geld).toBeLessThan(f.geld); expect(f.geld).toBeGreaterThan(500);
  });
  it('wer zu kurz hält oder durchfährt, bekommt für den Halt nichts', () => {
    const kurz = fahrt(); expect(fahre(kurz, 2, 33).filter((e) => e === 'verpasst').length).toBeGreaterThan(3); expect(kurz.bedient).toBe(0);
    const f = fahrt(); let v = ''; for (let x = 0; x < 290; x += 1) { const e = f.step(0.1, x, 0, 10); if (e) v = e.art; } expect(v).toBe('verpasst'); expect(f.h).toBe(1); expect(f.geld).toBe(0);
  });
  it('Anzeige und Auswahl der Linien', () => {
    const f = fahrt(); expect(f.text(120)).toContain('Linie 604 nach B · Halt 1/6: Halt 0 · 120 m'); expect(zeit(125)).toBe('2:05 min'); expect(zeit(40)).toBe('40 s');
    const a = linie(8), n = linie(8, { nacht: true }), kurz = linie(3), l = [{ l: a, h: 2, d: 50 }, { l: a, h: 3, d: 20 }, { l: n, h: 1, d: 10 }, { l: kurz, h: 1, d: 1 }];
    expect(angebote(l, false).map((q) => q.h)).toEqual([3, 1]); expect(angebote(l, true)[0].l).toBe(n);
  });
});
