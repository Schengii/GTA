import { describe, expect, it } from 'vitest';
import { BIZ_DAY, BUSINESSES, Business, RAID_ABANDON, RAID_TIME, SUPPLY_REACH, bizRate, bizUpgradeCost, perkFree, raidRate, tillCap, type Biz } from './business';
import { nearClerkAt } from './interiorActions';
import { CLERK_Z } from '../world/interiorLayout';
import { isCityChunk } from '../world/terrain';
import { CHUNK_SIZE } from '../world/dims';

const never = () => 0.999999;
const step = (b: Business, dt: number, o: Partial<Parameters<Business['update']>[1]> = {}) =>
  b.update(dt, { px: 1e4, pz: 1e4, stars: 0, rnd: never, robbersLeft: 0, dead: false, ...o });
const bought = (kind: Biz['kind'] = 'food') => {
  const b = new Business();
  let money = 1e6;
  expect(b.buy(kind, 100, 50, money, (n) => { money -= n; }).ok).toBe(true);
  return { b, biz: b.owned[0], spent: 1e6 - money };
};

describe('Unternehmen: Kauf und Umsatz', () => {
  it('Kauf kostet den Preis, höchstens eins je Art, bei zu wenig Geld nichts', () => {
    const { b, spent } = bought('food');
    expect(spent).toBe(BUSINESSES.food.price);
    expect(b.buy('food', 300, 300, 1e6, () => {}).ok).toBe(false);
    expect(b.buy('garage', 300, 300, 100, () => { throw new Error('darf nicht zahlen'); }).ok).toBe(false);
    expect(b.at(100.3, 49.8)).toBe(b.owned[0]);
  });

  it('ein Spieltag bringt den Tagesumsatz, die Kasse fasst drei Tage', () => {
    const { b, biz } = bought('food');
    for (let i = 0; i < BIZ_DAY; i++) step(b, 1);
    expect(biz.till).toBeCloseTo(BUSINESSES.food.perDay, 0);
    for (let i = 0; i < 10 * BIZ_DAY; i += 10) step(b, 10);
    expect(biz.till).toBe(tillCap(biz));
    expect(tillCap(biz)).toBe(3 * BUSINESSES.food.perDay);
    expect(b.collect(biz)).toBe(3 * BUSINESSES.food.perDay);
    expect(biz.till).toBe(0);
    expect(b.earned).toBe(3 * BUSINESSES.food.perDay);
  });

  it('Rendite: bezahlt nach 25 bis 32 Spieltagen (rund 4 bis 5 Stunden)', () => {
    for (const k of Object.keys(BUSINESSES) as Biz['kind'][]) {
      const days = BUSINESSES[k].price / BUSINESSES[k].perDay;
      expect(days, k).toBeGreaterThanOrEqual(25);
      expect(days, k).toBeLessThanOrEqual(32);
    }
  });

  it('ab 3 Sternen ruht der Umsatz', () => {
    const { b, biz } = bought();
    step(b, 100, { stars: 3 });
    expect(biz.till).toBe(0);
  });

  it('Ausbau: Personal +25 % Umsatz, Werbung größere Kasse, Höchststufe', () => {
    const { b, biz } = bought('garage');
    const base = bizRate(biz);
    let money = 1e6;
    expect(b.upgrade(biz, 'staff', money, (n) => { money -= n; }).ok).toBe(true);
    expect(1e6 - money).toBe(bizUpgradeCost('garage', 'staff', 0));
    expect(bizRate(biz)).toBeCloseTo(base * 1.25);
    b.upgrade(biz, 'ads', 1e6, () => {});
    expect(tillCap(biz)).toBe(BUSINESSES.garage.perDay * 5 * 1.25);
    expect(b.upgrade(biz, 'ads', 1e6, () => {}).ok).toBe(false);
  });
});

describe('Unternehmen: Ereignisse', () => {
  it('Lieferengpass halbiert den Umsatz, Abholen und Liefern beheben ihn', () => {
    const { b, biz } = bought();
    let first = true;
    const ev = step(b, 1, { rnd: () => { const r = first ? 0 : 0.99; first = false; return r; } });
    expect(ev.map((e) => e.type)).toContain('supply');
    expect(biz.supplyLow).toBe(true);
    expect(bizRate(biz)).toBeCloseTo(BUSINESSES.food.perDay / BIZ_DAY / 2);
    const j = b.job!;
    expect(j.phase).toBe('pickup');
    const d = Math.hypot(j.pickup.x - biz.x, j.pickup.z - biz.z);
    expect(d).toBeGreaterThan(100);
    expect(isCityChunk(Math.floor(j.pickup.x / CHUNK_SIZE), Math.floor(j.pickup.z / CHUNK_SIZE))).toBe(true);
    expect(step(b, 0.1, { px: j.pickup.x + SUPPLY_REACH - 1, pz: j.pickup.z }).map((e) => e.type)).toEqual(['picked']);
    expect(step(b, 0.1, { px: biz.x, pz: biz.z }).map((e) => e.type)).toEqual(['delivered']);
    expect(biz.supplyLow).toBe(false);
    expect(b.job).toBeNull();
  });

  it('Überfälle nur bei gut gefüllter Kasse, Sicherheit halbiert die Rate', () => {
    const { biz } = bought();
    expect(raidRate(biz)).toBe(0);
    biz.till = tillCap(biz);
    const full = raidRate(biz);
    biz.security = 1;
    expect(raidRate(biz)).toBeCloseTo(full / 2);
  });

  const raiding = () => {
    const { b, biz } = bought();
    biz.till = tillCap(biz);
    b.raid = { biz, timeLeft: RAID_TIME, arrived: false };
    return { b, biz };
  };

  it('Überfall: nicht rechtzeitig da, Kasse weg', () => {
    const { b, biz } = raiding();
    const ev = step(b, RAID_TIME + 1);
    expect(ev).toContainEqual({ type: 'raidLost', biz, lost: tillCap(biz) });
    expect(biz.till).toBe(0);
    expect(b.raid).toBeNull();
  });

  it('Überfall: rechtzeitig da, Räuber gestellt, Kasse bleibt; während des Überfalls kein Leeren', () => {
    const { b, biz } = raiding();
    expect(step(b, 1, { px: biz.x + 20, pz: biz.z, robbersLeft: 2 }).map((e) => e.type)).toContain('robbersAppear');
    expect(b.collect(biz)).toBe(0);
    expect(step(b, 200, { px: biz.x + 20, pz: biz.z, robbersLeft: 1 }).length).toBe(0); // Uhr läuft nach dem Eintreffen nicht weiter
    expect(step(b, 1, { px: biz.x + 20, pz: biz.z, robbersLeft: 0 }).map((e) => e.type)).toContain('raidWon');
    expect(b.defended).toBe(1);
    expect(biz.till).toBeGreaterThan(0);
  });

  it('Überfall: Weglaufen oder Tod kostet die Kasse', () => {
    const a = raiding();
    step(a.b, 1, { px: a.biz.x, pz: a.biz.z, robbersLeft: 2 });
    expect(step(a.b, 1, { px: a.biz.x + RAID_ABANDON + 5, pz: a.biz.z, robbersLeft: 2 }).map((e) => e.type)).toContain('raidLost');
    const c = raiding();
    expect(step(c.b, 1, { dead: true }).map((e) => e.type)).toContain('raidLost');
  });
});

describe('Unternehmen: Spielstand', () => {
  it('Rundlauf und Schutz gegen ungültige Daten', () => {
    const { b, biz } = bought('office');
    biz.till = 1234.6; biz.staff = 2; biz.supplyLow = true; b.earned = 99; b.defended = 3;
    const back = Business.parse(JSON.parse(JSON.stringify(b.toJSON())));
    expect(back.owned).toEqual([{ ...biz, till: 1234 }]);
    expect(back.earned).toBe(99); expect(back.defended).toBe(3);
    const bad = Business.parse({ owned: [{ kind: 'bank', x: 0, z: 0 }, { kind: 'food', x: 'a', z: 0 }, { kind: 'food', x: 1, z: 2, till: 1e12, staff: 9 }, { kind: 'food', x: 5, z: 5 }], earned: NaN });
    expect(bad.owned).toHaveLength(1);
    expect(bad.owned[0].staff).toBe(2);
    expect(bad.owned[0].till).toBe(tillCap(bad.owned[0]));
    expect(bad.earned).toBe(0);
    expect(Business.parse(undefined).owned).toEqual([]);
  });
});

describe('Unternehmen: Vorteile', () => {
  it('Gratis-Artikel nur mit Besitz der passenden Art', () => {
    const owns = (k: string) => k === 'food' || k === 'garage';
    expect(perkFree(owns, 'food', 0)).toBe(true);
    expect(perkFree(owns, 'garage', 0)).toBe(true);
    expect(perkFree(owns, 'garage', 2)).toBe(false); // Tuning: nur Rabatt
    expect(perkFree(owns, 'kiosk', 1)).toBe(false);
    expect(perkFree(() => true, 'kiosk', 0)).toBe(false); // Tankrechnung wird erlassen, nicht als Artikel
    expect(perkFree(() => true, 'gun', 0)).toBe(false);
  });

  it('Büro: Schreibtisch öffnet das Menü, Wohnhaus nicht', () => {
    expect(nearClerkAt('office', CLERK_Z)).toBe(true);
    expect(nearClerkAt('house', CLERK_Z)).toBe(false);
  });
});
