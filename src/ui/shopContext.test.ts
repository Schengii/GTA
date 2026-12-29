import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { createShopCtx, type ShopEnv } from './shopContext';
import type { ShopCtx } from '../gameplay/shops';
import { PlayerStats } from '../gameplay/health';
import { emptyProgress } from '../gameplay/progress';
import { Loadout } from '../combat/weapons';
import { Wanted, STAR_THRESHOLDS } from '../gameplay/wanted';
import { PoliceManager } from '../npc/police';
import { Weather } from '../render/weather';
import { parseHome } from '../gameplay/home';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { FLEET } from '../gameplay/fleet';
import { TUNE_MAX } from '../gameplay/tuning';
import { seedRandom } from '../testUtil';

let restore = () => {};
afterEach(() => restore());

function setup(over: Partial<ShopEnv> = {}) {
  const log: string[] = [];
  let last: Vehicle | null = null;
  let interior: { cx: number; cz: number } | null = null;
  const env: ShopEnv = {
    stats: new PlayerStats(),
    progress: emptyProgress,
    loadout: new Loadout(),
    wanted: new Wanted(),
    police: new PoliceManager(new THREE.Scene(), []),
    weather: new Weather(() => 0.5),
    home: parseHome(null),
    vehicles: [],
    aircraft: [],
    fleet: [],
    owned: [],
    xp: () => 0,
    lastDriven: () => last,
    flying: () => null,
    interior: () => interior,
    restyle: (h) => { log.push('hair:' + JSON.stringify(h)); },
    dress: (i) => { log.push('dress:' + i); },
    bankAction: () => ({ ok: true, msg: 'bank' }),
    payFuelDebt: () => ({ ok: true, msg: 'fuel' }),
    setTimeOfDay: (t) => log.push('time:' + t),
    save: () => log.push('save'),
    addCanister: () => true,
    addOwned: (key) => { log.push('owned:' + key); return true; },
    addFleet: (k) => log.push('fleet:' + k),
    gainXp: (n) => log.push('xp:' + n),
    teleport: (x, z) => log.push(`tp:${x},${z}`),
    ...over,
  };
  return { env, ctx: createShopCtx(env) as Required<ShopCtx>, log, setLast: (v: Vehicle | null) => { last = v; }, setInterior: (i: typeof interior) => { interior = i; } };
}

describe('Laden-Kontext (createShopCtx)', () => {
  it('Reparatur: kein Wagen, voll, beschädigt, Totalschaden', () => {
    const { ctx, setLast } = setup();
    expect(ctx.repair()).toBe('none');
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    setLast(v);
    expect(ctx.repair()).toBe('full');
    v.hp = 40;
    expect(ctx.repair()).toBe('ok');
    expect(v.hp).toBe(100);
    v.wrecked = true;
    expect(ctx.repair()).toBe('wrecked');
  });

  it('Hotel: heilt voll, Suite gibt Weste, Zeit auf Morgen, speichert', () => {
    const { env, ctx, log } = setup();
    env.stats.health = 10; env.stats.armor = 0;
    expect(ctx.hotelSleep(true)).toContain('Suite');
    expect(env.stats.health).toBe(env.stats.maxHealth);
    expect(env.stats.armor).toBe(50);
    expect(log).toEqual(['time:0.3', 'save']);
    expect(ctx.hotelSleep(false)).toContain('Gut geschlafen');
  });

  it('Lieferung an den Bordstein nur im Laden', () => {
    const { ctx, log, setInterior } = setup();
    expect(ctx.deliver('sedan')).toBe(false);
    setInterior({ cx: 55, cz: 55 });
    const ok = ctx.deliver('sedan');
    expect(ok).toBe(true);
    expect(log).toContain('owned:sedan');
  });

  it('Fahndung senken: ein Stern, alle, nichts zu tun', () => {
    const { env, ctx } = setup();
    expect(ctx.lowerWanted(1)).toBe(false);
    env.wanted.heat = STAR_THRESHOLDS[2]; // 3 Sterne
    expect(env.wanted.stars).toBe(3);
    expect(ctx.lowerWanted(1)).toBe(true);
    expect(env.wanted.stars).toBe(2);
    expect(ctx.lowerWanted('all')).toBe(true);
    expect(env.wanted.stars).toBe(0);
  });

  it('Wetter und Tageszeit', () => {
    const { env, ctx, log } = setup();
    expect(ctx.clearSky()).toBe(false); // schon klar
    env.weather.target = 1;
    expect(ctx.clearSky()).toBe(true);
    expect(env.weather.target).toBe(0);
    ctx.setDayTime(0.8);
    expect(log).toContain('time:0.8');
    expect(ctx.resetAircraft()).toBe(0);
  });

  it('Fuhrpark: zu teuer, gekauft, voll', () => {
    const { env, ctx, log } = setup();
    env.stats.money = 100;
    expect(ctx.buyFleet('boat').ok).toBe(false);
    env.stats.money = FLEET.boat.price + 5;
    const r = ctx.buyFleet('boat');
    expect(r.ok).toBe(true);
    expect(r.msg).toContain('Pier');
    expect(env.stats.money).toBe(5);
    expect(log).toContain('fleet:boat');
    env.stats.money = 1e7;
    expect(ctx.buyFleet('plane').msg).toContain('Rollfeld');
    for (let i = 0; i < 4; i++) env.fleet.push({ kind: 'boat' });
    expect(ctx.buyFleet('jet').msg).toContain('voll');
  });

  it('Immobilie kaufen gibt Erfahrung und speichert', () => {
    const { env, ctx, log } = setup();
    env.stats.money = 1e6;
    expect(ctx.buyEstate('loft').ok).toBe(true);
    expect(env.home.properties).toContain('loft');
    expect(log).toContain('save');
    expect(ctx.buyEstate('loft').ok).toBe(false);
  });

  it('Reiseziele setzen den Spieler um', () => {
    const { ctx, log } = setup();
    ctx.travel('city'); ctx.travel('beach'); ctx.travel('north');
    expect(log.filter((l) => l.startsWith('tp:'))).toHaveLength(3);
    expect(log[0]).toBe('tp:12,62');
  });

  it('Tuning: nur eigene Wagen, Geld, Höchststufe, Totalschaden', () => {
    const { env, ctx, setLast } = setup();
    expect(ctx.tune('engine').ok).toBe(false);
    const v = new Vehicle(VEHICLE_SPECS.sport, 0, 0, 0);
    setLast(v);
    expect(ctx.tune('engine').msg).toContain('eigene');
    env.owned.push({ key: 'sport', v });
    env.stats.money = 0;
    expect(ctx.tune('engine').msg).toContain('Zu teuer');
    env.stats.money = 1e7;
    for (let i = 0; i < TUNE_MAX; i++) expect(ctx.tune('engine').ok).toBe(true);
    expect(v.tune.engine).toBe(TUNE_MAX);
    expect(ctx.tune('engine').msg).toContain('voll ausgebaut');
    v.wrecked = true;
    expect(ctx.tune('tires').msg).toContain('Totalschaden');
  });

  it('Umlackieren braucht einen zuletzt gefahrenen Wagen', () => {
    restore = seedRandom(3);
    const { ctx, setLast } = setup();
    expect(ctx.recolor()).toBe(false);
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    setLast(v);
    for (let i = 0; i < 12; i++) { // jedes Mal andere Farbe und neues Kennzeichen
      const { tag, paint } = v;
      expect(ctx.recolor()).toBe(true);
      expect(v.tag).not.toBe(tag); expect(v.paint).not.toBe(paint);
    }
  });

  it('Preisfaktor und Platz für Autos hängen am Level', () => {
    const low = setup().ctx, high = setup({ xp: () => 1e9 }).ctx;
    expect(low.priceFactor).toBe(1);
    expect(high.priceFactor).toBeLessThan(1);
    expect(high.ownedCap).toBeGreaterThan(low.ownedCap);
  });
});
