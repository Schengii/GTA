import { describe, expect, it } from 'vitest';
import { CRASH_FAR, CRASH_GAP_MAX, CRASH_NEAR, FIRST_CRASH, PARTNER_R, createAmbientCrash, crashEligible, stageCrash, type CrashCar } from './ambientCrash';

const car = (x: number, z: number, extra: Partial<CrashCar> = {}): CrashCar => {
  const c: CrashCar = {
    x, z, heading: 0, vx: 5, vz: 5, hp: 100, wrecked: false, lastImpact: 0, spec: {},
    damage(a: number) { this.hp = Math.max(0, this.hp - a); if (this.hp <= 0) this.wrecked = true; return this.wrecked; },
  };
  return Object.assign(c, extra);
};

/** Zufallsfolge: erst die genannten Werte, danach `rest`. */
const seq = (vals: number[], rest = 0.5) => { let i = 0; return () => (i < vals.length ? vals[i++] : rest); };

describe('KI-Unfälle', () => {
  it('Einsatzwagen, Busse, Zweiräder und Wracks verunglücken nicht', () => {
    expect(crashEligible(car(0, 0))).toBe(true);
    expect(crashEligible(car(0, 0, { spec: { style: 'police' } }))).toBe(false);
    expect(crashEligible(car(0, 0, { spec: { style: 'ambulance' } }))).toBe(false);
    expect(crashEligible(car(0, 0, { spec: { kind: 'bus' } }))).toBe(false);
    expect(crashEligible(car(0, 0, { spec: { kind: 'bike' } }))).toBe(false);
    expect(crashEligible(car(0, 0, { wrecked: true }))).toBe(false);
  });
  it('stageCrash: Verursacher schwer vorgeschädigt mit Aufprall, Partner angestoßen, beide stehen', () => {
    const a = car(0, 0), b = car(3, 0);
    stageCrash(a, b);
    expect(a.hp).toBe(25);
    expect(a.lastImpact).toBeGreaterThan(20); // reicht für Totalschaden (hp 25, Schaden ~40)
    expect(b.lastImpact).toBeGreaterThan(10);
    expect([a.vx, a.vz, b.vx, b.vz]).toEqual([0, 0, 0, 0]);
  });
  it('nichts vor der Startzeit, danach ein Unfall in Sichtnähe samt Partner', () => {
    const cr = createAmbientCrash(seq([0])); // Start nach 300 s, danach Zusammenstoß zweier Wagen
    const near = car(100, 0), partner = car(110, 0), far = car(1000, 0), tooClose = car(10, 0);
    const cars = [near, partner, far, tooClose];
    expect(cr.update(FIRST_CRASH - 1, cars, 0, 0)).toBeNull();
    const r = cr.update(2, cars, 0, 0)!;
    expect(r).not.toBeNull();
    expect([near, partner]).toContain(r.a);
    expect(r.b && Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z) < PARTNER_R).toBe(true);
    expect(far.lastImpact).toBe(0);
    expect(tooClose.lastImpact).toBe(0);
    expect(cr.left).toBeGreaterThanOrEqual(300);
    expect(cr.left).toBeLessThanOrEqual(CRASH_GAP_MAX);
  });
  it('ohne passenden Wagen kurz später erneut versuchen', () => {
    const cr = createAmbientCrash(() => 0);
    expect(cr.update(FIRST_CRASH + 1, [car(CRASH_FAR + 50, 0), car(CRASH_NEAR - 10, 0)], 0, 0)).toBeNull();
    expect(cr.left).toBeLessThanOrEqual(20);
  });
  it('drei Unfallarten: Alleinunfall ohne Partner, Zusammenstoß mit einem, Karambolage mit bis zu drei', () => {
    const cluster = () => [car(100, 0), car(104, 0), car(108, 0), car(112, 0), car(116, 0)];
    // Zufallswerte: Start, Gap, Auswahl des Verursachers, Art
    const solo = createAmbientCrash(seq([0, 0, 0, 0.1])).update(301, cluster(), 0, 0)!;
    expect(solo.kind).toBe('solo');
    expect(solo.others).toHaveLength(0);
    const pair = createAmbientCrash(seq([0, 0, 0, 0.9])).update(301, cluster(), 0, 0)!;
    expect(pair.kind).toBe('pair');
    expect(pair.others).toHaveLength(1);
    const cars = cluster();
    const pile = createAmbientCrash(seq([0, 0, 0, 0.3])).update(301, cars, 0, 0)!;
    expect(pile.kind).toBe('pileup');
    expect(pile.others).toHaveLength(3);
    expect(pile.others.map((c) => c.lastImpact)).toEqual([22, 19, 16]); // je weiter hinten, desto weniger
  });
  it('Karambolage braucht mindestens zwei Nachbarn, sonst Zusammenstoß', () => {
    const cars = [car(100, 0), car(105, 0)];
    expect(createAmbientCrash(seq([0, 0, 0, 0.3])).update(301, cars, 0, 0)!.kind).toBe('pair');
  });
});
