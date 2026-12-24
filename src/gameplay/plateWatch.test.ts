import { describe, expect, it } from 'vitest';
import { Cover, LOOK_TIME, NOTE_TIME, PLATE_TIME, PlateWatch, READ_LOOK, READ_PLATE, SWITCH_UNSEEN, TRACK_TIME, TireTracks, colorName, type WatchCar } from './plateWatch';

const car = (tag: number, paint = 0xc9302c, name = 'Kombi', more: Partial<WatchCar['spec']> = {}): WatchCar => ({ tag, paint, spec: { name, ...more } });
const none = { police: false, camera: false };

describe('Fahndung nach dem Wagen (plateWatch)', () => {
  it('Beamte und Kameras kennen das Kennzeichen, Passanten nur Modell und Farbe', () => {
    const w = new PlateWatch(), a = car(1), twin = car(2), blue = car(3, 0x2f6fb5);
    expect(w.note(a, 'witness')).toBe(1);
    expect(w.level(twin)).toBe(1); // baugleicher roter Kombi passt auch auf die Beschreibung
    expect(w.level(blue)).toBe(0);
    expect(w.note(a, 'camera')).toBe(2);
    expect(w.note(a, 'police')).toBe(0); // nichts Neues
    expect(w.level(twin)).toBe(1);
  });
  it('Taxis sehen alle gleich aus, Boote und Panzer haben kein Kennzeichen', () => {
    const w = new PlateWatch();
    expect(w.note(car(1, 0xf2c200, 'Taxi', { fixedColor: true }), 'witness')).toBe(0);
    expect(w.note(car(1, 0xf2c200, 'Taxi', { fixedColor: true }), 'police')).toBe(2);
    expect(w.note(car(2, 0, 'Motorboot', { kind: 'boat' }), 'police')).toBe(0);
  });
  it('neues Kennzeichen und neue Farbe machen den Wagen wieder unauffällig', () => {
    const w = new PlateWatch(), c = { tag: 1, paint: 0xc9302c, spec: { name: 'Kombi' } };
    w.note(c, 'witness'); w.note(c, 'police');
    c.tag = 99; expect(w.level(c)).toBe(1); // die Farbe verrät ihn noch
    c.paint = 0x202020; expect(w.level(c)).toBe(0);
  });
  it('erkannt wird er nach kurzem Hinsehen, mit Beschreibung dauert es länger; ohne Blick klingt der Verdacht ab', () => {
    const time = (by: 'police' | 'witness') => { const w = new PlateWatch(), c = car(1); w.note(c, by); let t = 0; while (!w.update(0.05, c, { police: true, camera: false }) && t < 30) t += 0.05; return t; };
    expect(time('police')).toBeCloseTo(READ_PLATE, 0);
    expect(time('witness')).toBeCloseTo(READ_LOOK, 0);
    const w = new PlateWatch(), c = car(1); w.note(c, 'police');
    w.update(1.5, c, { police: true, camera: false }); expect(w.risk).toBeGreaterThan(0.5);
    for (let i = 0; i < 60; i++) w.update(0.1, c, none);
    expect(w.risk).toBe(0);
  });
  it('die Suche läuft irgendwann ab', () => {
    const w = new PlateWatch(), c = car(1);
    w.note(c, 'witness'); w.note(c, 'police');
    w.update(LOOK_TIME + 1, null, none); expect(w.size).toBe(1);
    w.update(PLATE_TIME, null, none); expect(w.level(c)).toBe(0);
  });
  it('Farbnamen', () => { expect([0xc9302c, 0x222222, 0xcfcfcf, 0x2f6fb5, 0xe2b93b, 0x8a4fb0].map(colorName)).toEqual(['rot', 'schwarz', 'silber', 'blau', 'gelb', 'lila']); });
});

describe('Tarnung durch Wagenwechsel (Cover)', () => {
  const run = (c: Cover, s: number, v: WatchCar | null, clean: boolean, seen: boolean) => { const out: string[] = []; for (let t = 0; t < s; t += 0.1) { const e = c.update(0.1, 2, v, clean, seen); if (e) out.push(e); } return out; };
  it('ungesehen umgestiegen: getarnt, bis die Polizei aus der Nähe hinsieht', () => {
    const c = new Cover(), a = car(1), b = car(2);
    expect(run(c, NOTE_TIME + 1, a, true, true)).toEqual(['noted']); // die Verfolger notieren das Kennzeichen
    expect(run(c, 5, a, false, false)).toEqual([]);
    expect(run(c, SWITCH_UNSEEN + 1, b, true, false)).toEqual(['hidden']);
    expect(c.on).toBe(true);
    expect(run(c, 0.1, b, true, true)).toEqual(['blown']);
    expect(c.on).toBe(false);
  });
  it('im selben, im gesuchten Wagen oder zu Fuß gibt es keine Tarnung', () => {
    const c = new Cover(), a = car(1);
    run(c, 1, a, true, true);
    run(c, 10, a, true, false); expect(c.on).toBe(false);
    run(c, 10, null, true, false); expect(c.on).toBe(false);
    run(c, 10, car(3), false, false); expect(c.on).toBe(false);
  });
  it('eine neue Tat verbrennt auch den neuen Wagen; ohne Sterne ist alles vergessen', () => {
    const c = new Cover(), b = car(2);
    run(c, 1, null, true, true); run(c, 3, b, true, false); expect(c.on).toBe(true);
    c.burn(b); run(c, 5, b, true, false); expect(c.on).toBe(false);
    c.update(0.1, 0, b, true, false);
    expect(run(c, 5, b, true, false)).toEqual([]);
  });
});

describe('Reifenspuren (TireTracks)', () => {
  it('findet den Wagen am Tatort, nicht nach neuem Kennzeichen und nicht nach Ablauf', () => {
    const t = new TireTracks(), a = { tag: 5, paint: 1, spec: { name: 'Kombi' } };
    for (let x = 0; x < 200; x += 10) t.drive(0.5, a, x, 0);
    expect(t.at(50, 5)).toBe(a);
    expect(t.at(50, 80)).toBeNull();
    a.tag = 6; expect(t.at(50, 5)).toBeNull();
    a.tag = 5; t.drive(TRACK_TIME, null, 0, 0); expect(t.at(50, 5)).toBeNull();
  });
});
