import { describe, expect, it } from 'vitest';
import { ARM_TIME, DETONATE_RANGE, Gear, MAX_CHARGES, MAX_PLACED, MAX_SMOKES, SMOKE_LIFE, SMOKE_R } from './gear';

const at = { x: 10, y: 0, z: 20 };

describe('Gear', () => {
  it('Nachtsicht schaltet nur mit Gerät', () => {
    const g = new Gear();
    expect(g.toggleNvg()).toBe(false);
    g.nvg = true;
    expect(g.toggleNvg()).toBe(true); expect(g.nvgOn).toBe(true);
    g.toggleNvg(); expect(g.nvgOn).toBe(false);
  });
  it('Vorrat ist begrenzt', () => {
    const g = new Gear();
    while (g.giveCharges(2));
    expect(g.charges).toBe(MAX_CHARGES);
    while (g.giveSmokes(3));
    expect(g.smokes).toBe(MAX_SMOKES);
  });
  it('Ladungen: legen braucht Vorrat, höchstens MAX_PLACED gleichzeitig, zünden erst wenn scharf und in Reichweite', () => {
    const g = new Gear();
    expect(g.place(at)).toBe(false);
    g.giveCharges(MAX_CHARGES);
    for (let i = 0; i < MAX_PLACED; i++) expect(g.place({ ...at, x: i })).toBe(true);
    expect(g.place(at)).toBe(false);
    expect(g.charges).toBe(MAX_CHARGES - MAX_PLACED);
    expect(g.detonate(0, 0)).toEqual([]); // noch nicht scharf
    g.update(ARM_TIME + 0.1);
    expect(g.detonate(5000, 0)).toEqual([]); // zu weit
    expect(g.detonate(0, 20).length).toBe(MAX_PLACED);
    expect(g.placed.length).toBe(0);
    expect(DETONATE_RANGE).toBeGreaterThan(20);
  });
  it('Rauch: Wolke wirkt im Radius und vergeht', () => {
    const g = new Gear();
    expect(g.throwSmoke(at)).toBe(false);
    g.giveSmokes(1);
    expect(g.throwSmoke(at)).toBe(true);
    expect(g.inSmoke(at.x + SMOKE_R - 1, at.z)).toBe(true);
    expect(g.inSmoke(at.x + SMOKE_R + 1, at.z)).toBe(false);
    g.update(SMOKE_LIFE + 1);
    expect(g.inSmoke(at.x, at.z)).toBe(false);
  });
  it('Speichern und Laden: nur Vorrat und Gerät, Ungültiges wird ignoriert', () => {
    const g = new Gear(); g.nvg = true; g.giveCharges(3); g.giveSmokes(2); g.place(at);
    const r = Gear.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    expect([r.nvg, r.charges, r.smokes, r.placed.length]).toEqual([true, 2, 2, 0]);
    const bad = Gear.fromJSON({ nvg: 'ja', charges: 'x', smokes: 999 });
    expect([bad.nvg, bad.charges, bad.smokes]).toEqual([false, 0, MAX_SMOKES]);
    expect(Gear.fromJSON(null).toJSON()).toEqual({});
  });
});
