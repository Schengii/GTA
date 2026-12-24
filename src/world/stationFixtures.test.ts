import { describe, expect, it } from 'vitest';
import { BOARD_DX, CLOCK_DX, SIGN_DX, SIGN_W, TRACK_DX, departDir, etaText, etaTo, type BoardTrain } from './stationFixtures';
import { HUB, STATIONS, platformItems, stationX } from './rail';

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

describe('Schilder am Bahnsteig', () => {
  it('Tafeln, Stationsschilder, Uhr, Gleisschilder und Dachstützen überschneiden sich nicht', () => {
    const things = [
      ...BOARD_DX.map((dx) => ({ name: 'Tafel', a: dx - 0.12, b: dx + 0.12 })),
      ...SIGN_DX.map((dx) => ({ name: 'Schild', a: dx - SIGN_W / 2, b: dx + SIGN_W / 2 })),
      ...TRACK_DX.map((dx) => ({ name: 'Gleisschild', a: dx - 0.05, b: dx + 0.05 })),
      { name: 'Uhr', a: CLOCK_DX - 0.12, b: CLOCK_DX + 0.12 },
      ...platformItems(STATIONS[HUB].i).filter((i) => i.kind === 'column' && i.s > 0).map((i) => ({ name: 'Stütze', a: i.x - stationX(STATIONS[HUB]) - 0.22, b: i.x - stationX(STATIONS[HUB]) + 0.22 })),
    ].sort((p, q) => p.a - q.a);
    expect(things.length).toBe(13);
    for (let k = 1; k < things.length; k++) expect(things[k].a - things[k - 1].b, `${things[k - 1].name}/${things[k].name} bei ${things[k].a}`).toBeGreaterThan(0.4);
  });
});
