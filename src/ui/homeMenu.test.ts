import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { homeItems, HOME_TITLES, type HomeCtx, type HomePage } from './homeMenu';
import { PlayerStats } from '../gameplay/health';
import { Loadout } from '../combat/weapons';
import { OUTFITS, PROPERTIES, UPGRADE_KEYS, parseHome, stashOf } from '../gameplay/home';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';

function setup() {
  const log: string[] = [];
  const pages: HomePage[] = [];
  const home = parseHome(null);
  const vehicles: Vehicle[] = [];
  const c: HomeCtx = {
    home,
    stats: new PlayerStats(),
    loadout: new Loadout(),
    prop: 'home',
    spot: { cx: 55, cz: 55 },
    priceFactor: 1,
    ownedCap: 5,
    owned: [],
    vehicles,
    scene: new THREE.Scene(),
    setPage: (p) => { pages.push(p); },
    sleep: () => 'geschlafen',
    forgetVehicle: () => log.push('forget'),
    addOwned: (key) => { log.push('owned:' + key); return true; },
    gainXp: (n) => log.push('xp:' + n),
    rebuildHouse: () => log.push('rebuild'),
    setOutfit: (i) => log.push('outfit:' + i),
  };
  return { c, log, pages, home };
}

describe('Zuhause-Menü (homeItems)', () => {
  it('Hauptseite führt zu allen Unterseiten, höchstens neun Einträge', () => {
    const { c, pages } = setup();
    const items = homeItems('main', c);
    expect(items.length).toBeLessThanOrEqual(9);
    expect(items[0].run()).toBe('geschlafen');
    for (const it of items.slice(1)) it.run();
    expect(new Set(pages)).toEqual(new Set(['weapons', 'garage', 'wardrobe', 'vault', 'upgrades', 'estates']));
    for (const p of pages) expect(HOME_TITLES[p]).toBeTruthy();
  });

  it('Miete erscheint nur bei vermieteten Immobilien', () => {
    const { c, home } = setup();
    expect(homeItems('main', c).some((i) => i.label.startsWith('Miete'))).toBe(false);
    home.properties.push('loft'); home.rent.loft = 120;
    const items = homeItems('main', { ...c, prop: 'loft' });
    const rent = items.find((i) => i.label.startsWith('Miete'));
    expect(rent?.label).toContain('120 €');
    const money = c.stats.money;
    rent!.run();
    expect(c.stats.money).toBe(money + 120);
  });

  it('Waffenlager: einlagern und wieder mitnehmen', () => {
    const { c, home } = setup();
    c.loadout.owned.add('smg'); // eine Waffe behält man immer
    const store = homeItems('weapons', c).find((i) => i.label.startsWith('Einlagern'));
    expect(store?.label).toContain('Pistole');
    store!.run();
    expect(stashOf(home, 'home').weapons).toHaveLength(1);
    expect(c.loadout.owned.has('pistol')).toBe(false);
    homeItems('weapons', c).find((i) => i.label.startsWith('Mitnehmen'))!.run();
    expect(c.loadout.owned.has('pistol')).toBe(true);
  });

  it('Garage: einparken entfernt den Wagen aus der Welt, ausparken stellt ihn vor die Tür', () => {
    const { c, home, log } = setup();
    const v = new Vehicle(VEHICLE_SPECS.sedan, 55, 55, 0);
    c.vehicles.push(v); c.owned.push({ key: 'sedan', v }); c.scene.add(v.group);
    homeItems('garage', c).find((i) => i.label.startsWith('Einparken'))!.run();
    expect(c.vehicles).toHaveLength(0);
    expect(c.owned).toHaveLength(0);
    expect(stashOf(home, 'home').garage).toEqual(['sedan']);
    expect(log).toContain('forget');
    const out = homeItems('garage', c).find((i) => i.label.startsWith('Ausparken'));
    expect(out?.label).toContain(VEHICLE_SPECS.sedan.name);
    expect(out!.run()).toBe('Fahrzeug steht vor der Tür.');
    expect(log).toContain('owned:sedan');
    expect(stashOf(home, 'home').garage).toHaveLength(0);
  });

  it('Garage: kein Platz draußen, wenn das Limit erreicht ist', () => {
    const { c, home } = setup();
    stashOf(home, 'home').garage.push('taxi');
    const full = { ...c, ownedCap: 0 };
    expect(homeItems('garage', full).find((i) => i.label.startsWith('Ausparken'))!.run()).toContain('Kein Platz');
    expect(homeItems('garage', { ...c, spot: null }).find((i) => i.label.startsWith('Ausparken'))!.run()).toBeUndefined();
  });

  it('Ausbau: jede Aufwertung plus Tipp, Kauf gibt Erfahrung', () => {
    const { c, log } = setup();
    const items = homeItems('upgrades', c);
    expect(items).toHaveLength(Math.min(9, UPGRADE_KEYS.length + 1));
    expect(items[items.length - 1].label).toMatch(/^Tipp|voll ausgebaut/);
    c.stats.money = 1e7;
    for (const it of items.slice(0, -1)) it.run();
    expect(log.some((l) => l.startsWith('xp:'))).toBe(true);
    expect(items[items.length - 1].run()).toContain('Ausbau');
  });

  it('Kleiderschrank markiert das aktuelle Outfit', () => {
    const { c, log } = setup();
    const items = homeItems('wardrobe', c);
    expect(items).toHaveLength(Math.min(9, OUTFITS.length));
    expect(items[0].label.startsWith('✓ ')).toBe(true);
    expect(items[1].run()).toBe('Umgezogen.');
    expect(log).toContain('outfit:1');
  });

  it('Tresor: einzahlen und abheben', () => {
    const { c, home } = setup();
    c.stats.money = 800;
    const items = homeItems('vault', c);
    items[0].run();
    expect(stashOf(home, 'home').vault).toBe(500);
    expect(c.stats.money).toBe(300);
    homeItems('vault', c)[3].run();
    expect(stashOf(home, 'home').vault).toBe(0);
    expect(c.stats.money).toBe(800);
  });

  it('Immobilien: Respawn-Punkt setzen, fremde zum Kauf', () => {
    const { c, home } = setup();
    const items = homeItems('estates', c);
    expect(items[0].label).toContain(PROPERTIES.home.name);
    expect(items.some((i) => i.label.startsWith('Zu kaufen'))).toBe(true);
    home.properties.push('loft');
    const loft = homeItems('estates', c).find((i) => i.label.includes(PROPERTIES.loft.name) && i.label.includes('aufwachen'))!;
    loft.run();
    expect(home.respawn).toBe('loft');
  });
});
