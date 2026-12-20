import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createBusiness, ROBBER_HP, SELF_DEFENSE_R, type BusinessEnv } from './businessWiring';
import { BUSINESSES, Business, RAID_REWARD, SUPPLY_BONUS, tillCap } from './business';

function setup(over: Partial<Record<string, unknown>> = {}, biz = new Business()) {
  const log = { banner: [] as string[], earn: [] as number[], xp: [] as number[], hurt: [] as number[], goal: [] as string[], alarm: 0, shots: 0 };
  const player = { x: 0, z: 0 };
  const targets: { label?: string }[] = [];
  const env = {
    scene: new THREE.Scene(),
    player: () => player,
    groundHeight: () => 0,
    stars: () => 0, dead: () => false, canBeShot: () => true,
    hurt: (n: number) => log.hurt.push(n),
    sparks: vi.fn(), sfxShot: () => { log.shots++; },
    alarm: () => { log.alarm++; },
    banner: (s: string) => log.banner.push(s),
    earn: (n: number) => log.earn.push(n), xp: (n: number) => log.xp.push(n),
    rnd: () => 0.99, // nie ein Zufallsereignis, nie ein Treffer
    targets, goalLine: (s: string) => log.goal.push(s),
    ...over,
  } as unknown as BusinessEnv;
  const run = createBusiness(env, biz);
  return { run, biz, log, player, targets, env };
}
const owned = (kind: 'food' | 'kiosk' = 'food', x = 100, z = 100) => { const b = new Business(); b.buy(kind, x, z, 1e9, () => {}); return b; };

describe('Räuberüberfall', () => {
  const raid = (biz: Business, arrived = false) => { biz.raid = { biz: biz.owned[0], timeLeft: 90, arrived }; };
  it('Spieler nähert sich: zwei Räuber erscheinen, sind treffbar und fallen', () => {
    const { run, biz, log, player } = setup({}, owned());
    raid(biz); player.x = 100; player.z = 100;
    run.update(0.1);
    expect(run.robbers.length).toBe(2);
    expect(log.banner.some((b) => /RÄUBER AM LADEN/.test(b))).toBe(true);
    expect(log.alarm).toBe(1);
    expect(run.foes().length).toBe(2);
    expect(run.selfDefense(100, 100)).toBe(true);
    expect(run.selfDefense(100 + SELF_DEFENSE_R + 5, 100)).toBe(false);
    for (const f of run.foes()) { expect(f.hit(ROBBER_HP - 1)).toBe('hit'); expect(f.hit(5)).toBe('killed'); }
    expect(run.foes().length).toBe(0);
    run.update(0.1);
    expect(log.earn).toEqual([RAID_REWARD]);
    expect(log.xp).toEqual([60]);
    expect(biz.defended).toBe(1);
    expect(log.banner.some((b) => /ABGEWEHRT/.test(b))).toBe(true);
  });
  it('Räuber schießen auf den Spieler, aber nur wenn er treffbar ist', () => {
    const hit = setup({ rnd: () => 0 }, owned());
    raid(hit.biz); hit.player.x = 100; hit.player.z = 100;
    hit.run.update(0.1); hit.run.update(2);
    expect(hit.log.shots).toBeGreaterThan(0);
    expect(hit.log.hurt.length).toBeGreaterThan(0);
    const safe = setup({ rnd: () => 0, canBeShot: () => false }, owned());
    raid(safe.biz); safe.player.x = 100; safe.player.z = 100;
    safe.run.update(0.1); safe.run.update(2);
    expect(safe.log.shots).toBe(0);
  });
  it('zu spät: Kasse geraubt, Räuber weg', () => {
    const b = owned(); b.owned[0].till = 500;
    const { run, log } = setup({}, b);
    b.raid = { biz: b.owned[0], timeLeft: 0.05, arrived: false };
    run.update(0.1);
    expect(log.banner.some((s) => /GERAUBT/.test(s) && /500/.test(s))).toBe(true);
    expect(b.owned[0].till).toBe(0);
  });
  it('Zielmarke und Zielzeile während des Überfalls', () => {
    const { run, biz, targets, log } = setup({}, owned());
    raid(biz);
    run.update(0.1);
    expect(targets.some((t) => t.label === 'Überfall')).toBe(true);
    expect(log.goal[0]).toMatch(/Überfall auf deine Burger-Bude/);
  });
  it('reset räumt Räuber und Überfall weg', () => {
    const { run, biz, player } = setup({}, owned());
    raid(biz); player.x = 100; player.z = 100;
    run.update(0.1);
    run.reset();
    expect(run.robbers).toEqual([]);
    expect(biz.raid).toBeNull();
  });
});

describe('Lieferung', () => {
  it('Engpass: Ware abholen, dann zum Laden bringen bringt Bonus und Erfahrung', () => {
    const biz = owned(); biz.owned[0].supplyLow = true;
    const { run, log, player, targets } = setup({}, biz);
    run.update(0.1);
    expect(biz.job?.phase).toBe('pickup');
    expect(targets.some((t) => t.label === 'Ware abholen')).toBe(true);
    player.x = biz.job!.pickup.x; player.z = biz.job!.pickup.z;
    run.update(0.1);
    expect(log.banner.some((b) => /WARE GELADEN/.test(b))).toBe(true);
    player.x = 100; player.z = 100;
    run.update(0.1);
    expect(log.earn).toEqual([SUPPLY_BONUS]);
    expect(log.xp).toEqual([20]);
    expect(biz.owned[0].supplyLow).toBe(false);
  });
});

describe('Menüposten', () => {
  it('Kauf: zu wenig Geld verweigert, genug kauft und zieht ab', () => {
    const { run, biz } = setup();
    let cash = 1000;
    const pay = (n: number) => { cash -= n; };
    const items = run.shopItems('food', 5, 6, () => cash, pay);
    expect(items[0].label).toMatch(/Burger-Bude kaufen/);
    expect(items[0].run()).toBe('Nicht genug Geld.');
    expect(biz.owned.length).toBe(0);
    cash = 100000;
    expect(items[0].run()).toMatch(/Glückwunsch/);
    expect(cash).toBe(100000 - BUSINESSES.food.price);
    expect(run.owns('food')).toBe(true);
  });
  it('unbekannte Ladenart und zweiter Laden der Art: keine Kaufposten', () => {
    const { run } = setup({}, owned('food', 100, 100));
    expect(run.shopItems('bank', 1, 1, () => 0, () => {})).toEqual([]);
    expect(run.shopItems('food', 999, 999, () => 1e9, () => {})[0].label).toMatch(/gehört schon/);
  });
  it('eigener Laden: Kasse leeren, Ausbau nur mit Geld, Lieferengpass-Hinweis', () => {
    const biz = owned(); const b = biz.owned[0]; b.till = 700; b.supplyLow = true;
    const { run, log } = setup({}, biz);
    let cash = 0;
    const items = run.shopItems('food', 100, 100, () => cash, (n) => { cash -= n; });
    expect(items[0].label).toMatch(/Kasse leeren \(\$700 von \$/);
    expect(items[0].run()).toBe('+$700 aus der Kasse.');
    expect(log.earn).toEqual([700]);
    expect(items[0].run()).toBe('Die Kasse ist leer.');
    const up = items[1];
    expect(up.run()).toBe('Nicht genug Geld.');
    cash = 1e6;
    expect(up.run()).toMatch(/Stufe 1/);
    expect(items.some((i) => /Lieferengpass/.test(i.label))).toBe(true);
  });
  it('während des Überfalls ist die Kasse gesperrt', () => {
    const biz = owned(); biz.owned[0].till = 500; biz.raid = { biz: biz.owned[0], timeLeft: 50, arrived: true };
    const { run } = setup({}, biz);
    expect(run.shopItems('food', 100, 100, () => 0, () => {})[0].run()).toBe('Erst die Räuber!');
  });
  it('Makler-Übersicht: Besitz mit Markierung, sonst Kaufhinweis; Karte blinkt bei voller Kasse', () => {
    const biz = owned(); biz.owned[0].till = tillCap(biz.owned[0]);
    const { run } = setup({}, biz);
    const mark = vi.fn();
    const items = run.overviewItems(mark);
    expect(items.length).toBe(Object.keys(BUSINESSES).length);
    expect(items[0].run()).toMatch(/Markierung zur Burger-Bude/);
    expect(mark).toHaveBeenCalledWith(100, 100);
    expect(items[1].label).toMatch(/im Laden am Tresen kaufen/);
    expect(run.mapDots(true)[0].ring).toBe('#ffffff');
    expect(run.mapDots(false)[0].ring).toBe('#1a7a3a');
  });
});
