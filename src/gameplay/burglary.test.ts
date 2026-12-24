import { describe, expect, it } from 'vitest';
import { seededRng } from './blackout';
import { ARM_TIME, BED, CALL_TIME, HotGoods, LOOT, LockPick, MAX_MISS, PANEL, PINS, RESPONSE, Raid, parseLoot, standPoint, type RaidEvent, type RaidInput, type RaidKind } from './burglary';
import { DOOR_Z } from '../world/interiorLayout';
import { doorAccess, nightClosed } from './doorAccess';

const still = { x: 0, z: 4.8, speed: 0, hold: false, threat: false };
const run = (r: Raid, sec: number, p: Partial<RaidInput> = {}) => { const out: RaidEvent[] = []; for (let t = 0; t < sec; t += 0.05) out.push(...r.update(0.05, { ...still, ...p })); return out; };
const KINDS = Object.keys(LOOT) as RaidKind[];

describe('Einbruch bei Nacht', () => {
  it('nachts sind nur die Ziele zu, bei Fahndung gelten die alten Regeln', () => {
    expect([0.9, 0.93, 0.1, 0.24, 0.26, 0.5].map(nightClosed)).toEqual([false, true, true, true, false, false]);
    for (const k of KINDS) { expect(doorAccess(k, 0, false, true)).toBe('closed'); expect(doorAccess(k, 0, false)).toBe('open'); expect(doorAccess(k, 1, false, true)).toBe('locked'); }
    for (const k of ['kiosk', 'gun', 'garage', 'hospital', 'home', 'bank'] as const) expect(doorAccess(k, 0, false, true)).toBe('open');
  });

  it('Schloss: im grünen Feld gedrückt sitzt der Stift, daneben fällt einer zurück, nach drei Fehlern bricht der Dietrich', () => {
    const p = new LockPick(PINS.jewelry, seededRng(3)), press = (hit: boolean) => { for (let i = 0; i < 2000; i++) { p.update(0.016); if ((Math.abs(p.pos - p.zone) < p.width / 3) === hit) break; } return p.press(); };
    expect(press(true)).toBe('set'); expect(press(true)).toBe('set'); expect(p.set).toBe(2);
    for (let i = 0; i < 40 && Math.abs(p.pos - p.zone) <= p.width / 2; i++) p.update(0.016);
    expect(press(false)).toBe('miss'); expect(p.set).toBe(1);
    expect([press(true), press(true), press(true)]).toEqual(['set', 'set', 'open']);
    const q = new LockPick(2, seededRng(4)); let last = '';
    for (let k = 0; k < MAX_MISS; k++) { do q.update(0.016); while (Math.abs(q.pos - q.zone) <= q.width / 2); last = q.press(); }
    expect(last).toBe('broken');
  });

  it('jede Beute und der Schaltkasten sind im Raum erreichbar', () => {
    for (const k of KINDS) for (const l of [...LOOT[k], { ...PANEL, label: 'Kasten' }]) expect(standPoint(k, l), `${k}: ${l.label}`).not.toBeNull();
  });

  it('Alarmanlage: abgeschaltet bleibt es still, sonst Alarm nach 20 s und Polizei 16 s später', () => {
    const a = new Raid('office', seededRng(1));
    expect(run(a, 3, { ...PANEL, hold: true })).toContain('disarmed');
    expect(run(a, 60)).toEqual([]);
    const b = new Raid('office', seededRng(1)), ev = run(b, ARM_TIME + 0.2);
    expect(ev).toContain('alarm'); expect(ev).not.toContain('police');
    expect(run(b, RESPONSE)).toContain('police');
  });

  it('Lärm: Schleichen bleibt lautlos, Rennen löst aus; Vitrinen brauchen Pausen', () => {
    const quiet = new Raid('jewelry', seededRng(2)); run(quiet, 3, { ...PANEL, hold: true });
    expect(run(quiet, 30, { speed: 2 })).toEqual([]); expect(quiet.noise).toBe(0);
    expect(run(quiet, 4, { speed: 9 })).toContain('alarm');
    const at = (i: number) => ({ x: LOOT.jewelry[i].x, z: LOOT.jewelry[i].z, hold: true });
    const greedy = new Raid('jewelry', seededRng(2)); run(greedy, 3, { ...PANEL, hold: true });
    const e = LOOT.jewelry.flatMap((l, i) => run(greedy, l.time + 0.1, at(i)));
    expect(e).toContain('alarm');
    const calm = new Raid('jewelry', seededRng(2)); run(calm, 3, { ...PANEL, hold: true });
    const f = LOOT.jewelry.flatMap((l, i) => [...run(calm, l.time + 0.1, at(i)), ...run(calm, 4)]);
    expect(f.filter((x) => x === 'found')).toHaveLength(6); expect(f).not.toContain('alarm');
    expect(calm.bag).toBeGreaterThan(2500); expect(calm.bag).toBeLessThan(6000); expect(calm.left).toBe(0);
  });

  it('Wohnhaus: Lärm weckt den Bewohner, er ruft an; mit Waffe im Anschlag legt er auf', () => {
    const a = new Raid('house', seededRng(5)); expect(a.arm).toBeNull();
    expect(run(a, 4, { speed: 9 })).toContain('woke');
    expect(run(a, CALL_TIME + 0.2)).toContain('alarm');
    const b = new Raid('house', seededRng(5), true); expect(run(b, 0.1)).toEqual(['woke']); // Tür eingetreten
    expect(run(b, 0.2, { x: BED.x, z: 0, threat: true })).toEqual(['cowed']);
    expect(run(b, 40)).toEqual([]);
  });

  it('der Hehler zahlt erst weit weg und ohne Sterne', () => {
    const g = new HotGoods(); g.add(900, 0, 0);
    const go = (stars: number, x: number, sec: number) => { let s = 0; for (let t = 0; t < sec; t += 0.1) s += g.update(0.1, stars, x, 0); return s; };
    expect(go(0, 20, 20)).toBe(0); expect(go(2, 300, 20)).toBe(0); expect(go(0, 300, 6)).toBe(900); expect(go(0, 300, 20)).toBe(0);
    expect(DOOR_Z).toBeGreaterThan(PANEL.z);
  });

  it('unbezahlte Beute und ausgeräumte Gebäude überstehen den Spielstand, Unsinn fällt heraus', () => {
    const g = new HotGoods(); expect(g.toJSON()).toBeUndefined();
    g.add(740, 12.4, -80.6);
    const back = parseLoot(JSON.parse(JSON.stringify({ goods: g.toJSON(), empty: [['12,-81', 300]] })));
    expect(back).toEqual({ goods: { worth: 740, x: 12, z: -81 }, empty: [['12,-81', 300]] });
    for (const bad of [undefined, null, 5, 'x', { goods: { worth: -3, x: 0, z: 0 } }, { goods: { worth: 1e9, x: 0, z: 0 } }, { empty: [['<b>', 3], ['1,2', 'x'], 7] }]) expect(parseLoot(bad)).toEqual({});
  });
});
