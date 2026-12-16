import { describe, expect, it } from 'vitest';
import { departDir, etaText, etaTo, type BoardTrain } from './stationFixtures';

const xs = [-840, -40, 840]; // Westend, Hauptbahnhof, Ostbahnhof
const base: BoardTrain = { x: 0, dir: 1, speed: 20, target: 2, stopAt: -1, dwell: 0 };

describe('Abfahrtstafel', () => {
  it('Richtung der nächsten Abfahrt: weiter, am Linienende umkehren', () => {
    expect(departDir({ dir: 1, target: 1 }, 3)).toBe(1);
    expect(departDir({ dir: 1, target: 2 }, 3)).toBe(-1);
    expect(departDir({ dir: -1, target: 0 }, 3)).toBe(1);
  });
  it('haltender Zug zeigt die Restzeit, ein Zug auf dem Weg die Strecke', () => {
    expect(etaTo({ ...base, stopAt: 1, dwell: 12, target: 1 }, 1, xs)).toMatchObject({ phase: 'halt', sec: 12, dir: 1 });
    const e = etaTo({ ...base, x: -440 }, 2, xs); // 1280 m voraus, mit Halt am Hauptbahnhof dazwischen
    expect(e.dir).toBe(1);
    expect(e.sec).toBeGreaterThan(1280 / 28);
    expect(e.sec).toBeLessThan(140);
  });
  it('Zug, der den Bahnhof schon passiert hat, kommt erst nach Wenden am Linienende zurück', () => {
    const ahead = etaTo({ ...base, x: -600, target: 2 }, 1, xs);
    const behind = etaTo({ ...base, x: 300, target: 2 }, 1, xs);
    expect(behind.dir).toBe(-1);
    expect(behind.sec).toBeGreaterThan(ahead.sec);
  });
  it('Texte: Einfahrt, Sekunden, Minuten', () => {
    expect(etaText({ sec: 10, phase: 'near', dir: 1 })).toBe('Einfahrt');
    expect(etaText({ sec: 47, phase: 'later', dir: 1 })).toBe('45 s');
    expect(etaText({ sec: 200, phase: 'later', dir: 1 })).toBe('3 Min');
    expect(etaText({ sec: 12.3, phase: 'halt', dir: 1 })).toBe('Halt 13 s');
    expect(etaText({ sec: 1, phase: 'halt', dir: 1 })).toBe('Abfahrt');
  });
});
