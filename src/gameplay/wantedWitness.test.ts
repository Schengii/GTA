import { describe, expect, it } from 'vitest';
import { CAMERA_DELAY, WITNESS_WAIT, Wanted, type Noticed, COP_HIT_HEAT, COP_KILL_HEAT, COP_MIN_HEAT, SHOT_HEAT_MAX } from './wanted';

function make(who: Noticed | null) {
  const w = new Wanted();
  const log: string[] = [];
  w.gate = () => who;
  w.onReported.push((x, z, by) => log.push(`${by}@${x},${z}`));
  return { w, log };
}

describe('Fahndung nur mit Zeugen', () => {
  it('ohne Prüfer zählt jede Tat sofort (altes Verhalten)', () => {
    const w = new Wanted();
    expect(w.offense(4, { x: 1, z: 2 })).toBe('police');
    expect(w.heat).toBe(4);
  });
  it('Beamter sieht zu: sofort, mit Mindesthitze und schwerer Tat', () => {
    const { w, log } = make('police');
    w.offense(1, { x: 5, z: 6, min: 8, lethal: true });
    expect(w.heat).toBe(8);
    expect(w.lethal).toBe(true);
    expect(log).toEqual(['police@5,6']);
  });
  it('niemand bemerkt die Tat: keine Fahndung', () => {
    const { w, log } = make(null);
    expect(w.offense(10, { x: 0, z: 0, min: 15 })).toBeNull();
    w.update(30, false);
    expect(w.heat).toBe(0);
    expect(w.unnoticed).toBe(1);
    expect(log).toEqual([]);
  });
  it('Kamera: Meldung nach der Auswertung, nicht vorher', () => {
    const { w, log } = make('camera');
    w.offense(2, { x: 10, z: 0, min: 8 });
    w.update(CAMERA_DELAY - 0.5, false);
    expect(w.heat).toBe(0);
    w.update(1, false);
    expect(w.heat).toBe(8);
    expect(log).toEqual(['camera@10,0']);
  });
  it('Zeuge: zählt erst mit dem Anruf; Taten in der Nähe werden zusammengefasst', () => {
    const { w, log } = make('witness');
    w.offense(1, { x: 0, z: 0 });
    w.offense(2, { x: 12, z: 0, min: 8 });
    expect(w.pending.length).toBe(1);
    w.update(5, false);
    expect(w.heat).toBe(0);
    expect(w.witnessCall(3, 0)).toBe(true);
    expect(w.heat).toBe(8);
    expect(log).toEqual(['witness@0,0']);
    expect(w.witnessCall(3, 0)).toBe(false); // schon gemeldet
  });
  it('Zeuge ruft nicht an (verjagt): Tat verfällt', () => {
    const { w } = make('witness');
    w.offense(5, { x: 0, z: 0, min: 15 });
    w.update(WITNESS_WAIT + 1, false);
    expect(w.pending.length).toBe(0);
    expect(w.witnessCall(0, 0)).toBe(false);
    expect(w.heat).toBe(0);
  });
  it('nach einer Meldung sucht die Polizei länger, bevor die Fahndung abkühlt', () => {
    const { w } = make('camera');
    w.offense(0, { x: 0, z: 0, min: 8 });
    w.update(CAMERA_DELAY + 0.1, false);
    w.update(10, false); // ohne Nachfrist wäre die Hitze jetzt schon gesunken
    expect(w.heat).toBe(8);
  });
});

describe('Sterne steigen langsam', () => {
  it('Schießen allein reicht höchstens für zwei Sterne', () => {
    const w = new Wanted();
    for (let i = 0; i < 500; i++) w.offense(0.4, { max: SHOT_HEAT_MAX });
    expect(w.stars).toBe(2);
    w.atLeast(30);
    w.offense(0.4, { max: SHOT_HEAT_MAX });
    expect(w.heat).toBe(30); // senkt nie
  });

  it('ein toter Beamter gibt zwei Sterne, fünf erst nach vielen', () => {
    const w = new Wanted();
    const kill = () => { w.crime(2 * COP_HIT_HEAT); w.crime(COP_KILL_HEAT); w.atLeast(COP_MIN_HEAT); };
    kill();
    expect(w.stars).toBe(2);
    kill();
    expect(w.stars).toBe(2);
    let n = 2;
    while (w.stars < 5) { kill(); n++; }
    expect(n).toBeGreaterThanOrEqual(10);
  });
});
