import { describe, expect, it } from 'vitest';
import { CREEP_AFTER, CREEP_SPEED, STOP_GAP, blockerAhead, blockerRoom, obstacleSpeed, type Blocker } from './obstacles';

const car = (x: number, z: number, speed = 0): Blocker => ({ x, z, hl: 2.3, hw: 0.9, speed });

describe('Hinderniserkennung der Züge', () => {
  it('erkennt ein stehendes Auto im Schlauch voraus, in beide Fahrtrichtungen', () => {
    expect(blockerRoom(0, 1, 272, [car(100, 272)], 1.4)).toBeCloseTo(97.7);
    expect(blockerRoom(0, -1, 272, [car(-100, 272)], 1.4)).toBeCloseTo(97.7);
  });
  it('ignoriert Hindernisse hinter dem Zug, neben dem Gleis und jenseits der Sichtweite', () => {
    expect(blockerRoom(0, 1, 272, [car(-50, 272), car(50, 281), car(900, 272)], 1.4)).toBe(Infinity);
  });
  it('ein schnell querendes Auto in der Ferne zählt nicht, im Nahbereich schon', () => {
    expect(blockerRoom(0, 1, 272, [car(150, 272, 9)], 1.4)).toBe(Infinity);
    expect(blockerRoom(0, 1, 272, [car(30, 272, 9)], 1.4)).toBeCloseTo(27.7);
  });
  it('die Spielfigur zählt immer', () => {
    expect(blockerRoom(0, 1, 272, [{ x: 200, z: 272.3, hl: 0.3, hw: 0.3, speed: Infinity }], 1.4)).toBeCloseTo(199.7);
  });
  it('nimmt den nächsten von mehreren', () => {
    expect(blockerRoom(0, 1, 272, [car(180, 272), car(60, 272.5)], 1.4)).toBeCloseTo(57.7);
  });
  it('Bremskurve: steht STOP_GAP davor, Sichtfahrt erst nach langer Wartezeit', () => {
    expect(obstacleSpeed(Infinity, 0)).toBe(Infinity);
    expect(obstacleSpeed(STOP_GAP, 0)).toBe(0);
    expect(obstacleSpeed(STOP_GAP + 50, 0)).toBeCloseTo(Math.sqrt(100));
    expect(obstacleSpeed(STOP_GAP, CREEP_AFTER + 1)).toBe(CREEP_SPEED);
    expect(obstacleSpeed(2, CREEP_AFTER + 1)).toBe(0); // dicht davor nie
  });
  it('liefert das nächste Hindernis selbst (zum Räumen)', () => {
    const a = { ...car(180, 272), ref: 'weit' }, b = { ...car(60, 272.5), ref: 'nah' };
    expect(blockerAhead(0, 1, 272, [a, b], 1.4).item?.ref).toBe('nah');
    expect(blockerAhead(0, 1, 272, [], 1.4).item).toBeNull();
  });
});
