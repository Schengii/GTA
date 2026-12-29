import { describe, expect, it } from 'vitest';
import { CITY_PROPERTIES, OUTFITS, PROPERTIES, UPGRADES, buyUpgrade, propertyFloors, syncVisuals, upgradeCost, weaponCapacity, accrueRent, buyProperty, collectRent, deposit, emptyHome, garageCapacity, parkVehicle, parseHome, propertyPos, rentPerDay, storeWeapon, takeVehicle, takeWeapon, withdraw } from './home';
import { PlayerStats } from './health';
import { Loadout } from '../combat/weapons';
import { generateChunk, CHUNK_CELLS, REALTOR_LOT, civicLot } from '../world/city';
import { REALTOR_STOCK, SHOPS } from './shops';
import { buy } from './shopBuy';
import { isCityChunk } from '../world/terrain';

describe('Immobilien', () => {
  it('Zuhause gehört von Anfang an, Garage hat Plätze, Zuhause bringt keine Miete', () => {
    const h = emptyHome();
    expect(h.properties).toEqual(['home']);
    expect(garageCapacity('home')).toBe(4);
    expect(rentPerDay('home')).toBe(0);
  });
  it('Kauf: Geld nötig, nur einmal, eigenes Lager', () => {
    const h = emptyHome(), s = new PlayerStats();
    expect(buyProperty(h, s, 'loft').ok).toBe(false);
    s.money = 20000;
    expect(buyProperty(h, s, 'loft').ok).toBe(true);
    expect(s.money).toBe(20000 - PROPERTIES.loft.price);
    expect(buyProperty(h, s, 'loft').ok).toBe(false);
    expect(h.stash.loft).toEqual({ vault: 0, weapons: [], garage: [] });
  });
  it('Lager sind getrennt: Tresor, Waffen und Garage je Immobilie', () => {
    const h = emptyHome(), s = new PlayerStats(), l = new Loadout();
    s.money = 100000; buyProperty(h, s, 'loft');
    deposit(h, 'home', s, 300); deposit(h, 'loft', s, 500);
    expect([h.stash.home.vault, h.stash.loft.vault]).toEqual([300, 500]);
    l.give('smg');
    storeWeapon(h, 'loft', l, 'smg');
    expect(h.stash.loft.weapons).toHaveLength(1);
    expect(h.stash.home.weapons).toHaveLength(0);
    parkVehicle(h, 'home', 'sedan');
    expect(h.stash.home.garage).toEqual(['sedan']);
    expect(takeVehicle(h, 'loft', 0)).toBeNull();
  });
  it('Tresor: einzahlen, abheben, Grenzen; Abheben zählt nicht als Einnahme', () => {
    const h = emptyHome(), s = new PlayerStats();
    expect(deposit(h, 'home', s, 300).ok).toBe(true);
    expect([s.money, h.stash.home.vault]).toEqual([200, 300]);
    expect(deposit(h, 'home', s, 9999).ok).toBe(true);
    expect(s.money).toBe(0);
    const before = s.earned;
    expect(withdraw(h, 'home', s, 100).ok).toBe(true);
    expect(s.earned).toBe(before);
    expect(withdraw(h, 'home', s, 1e9).ok).toBe(true);
    expect(withdraw(h, 'home', s, 1).ok).toBe(false);
  });
  it('Waffenlager: einlagern und mitnehmen, eine Waffe bleibt immer', () => {
    const h = emptyHome(), l = new Loadout();
    expect(storeWeapon(h, 'home', l, 'pistol').ok).toBe(false); // einzige Waffe
    l.give('smg');
    const total = l.total('smg');
    expect(storeWeapon(h, 'home', l, 'smg').ok).toBe(true);
    expect(l.owned.has('smg')).toBe(false);
    expect(h.stash.home.weapons).toEqual([{ id: 'smg', ammo: total }]);
    expect(takeWeapon(h, 'home', l, 0).ok).toBe(true);
    expect(l.owned.has('smg')).toBe(true);
    expect(h.stash.home.weapons).toHaveLength(0);
  });
  it('Garage: Kapazität und Ausparken', () => {
    const h = emptyHome();
    for (let i = 0; i < 4; i++) expect(parkVehicle(h, 'home', 'sedan').ok).toBe(true);
    expect(parkVehicle(h, 'home', 'sedan').ok).toBe(false);
    expect(parkVehicle(h, 'home', 'rakete').ok).toBe(false);
    expect(takeVehicle(h, 'home', 0)).toBe('sedan');
    expect(takeVehicle(h, 'home', 9)).toBeNull();
  });
  it('Miete: läuft pro Spieltag auf, ist gedeckelt, wird abgeholt und zählt als Einnahme', () => {
    const h = emptyHome(), s = new PlayerStats();
    s.money = 100000; buyProperty(h, s, 'villa');
    const day = rentPerDay('villa');
    expect(day).toBe(Math.floor(PROPERTIES.villa.price * 0.02));
    accrueRent(h, 1.5);
    expect(h.rent.villa).toBeCloseTo(day * 1.5);
    expect(h.rent.home).toBeUndefined();
    accrueRent(h, 50);
    expect(h.rent.villa).toBe(day * 5);
    const e0 = s.earned, m0 = s.money;
    expect(collectRent(h, s, 'villa').ok).toBe(true);
    expect(s.money).toBe(m0 + day * 5);
    expect(s.earned).toBe(e0 + day * 5);
    expect(collectRent(h, s, 'villa').ok).toBe(false);
  });
  it('parseHome verwirft Ungültiges, behält Zuhause, übernimmt das alte Format', () => {
    expect(parseHome(null)).toEqual(emptyHome());
    const h = parseHome({ properties: ['villa', 'xx', 'villa'], respawn: 'villa', stash: { villa: { vault: 55.9, weapons: [{ id: 'smg', ammo: 30 }, { id: 'bazooka', ammo: 1 }], garage: ['sport', 'x'] } }, rent: { villa: 1e7, home: 5 }, outfit: 99 });
    expect(h.properties).toEqual(['home', 'villa']);
    expect(h.respawn).toBe('villa');
    expect(h.stash.villa.vault).toBe(55);
    expect(h.stash.villa.weapons).toHaveLength(1);
    expect(h.stash.villa.garage).toEqual(['sport']);
    expect(h.rent.villa).toBe(rentPerDay('villa') * 5);
    expect(h.rent.home).toBeUndefined();
    expect(h.outfit).toBe(0);
    const old = parseHome({ properties: ['home'], vault: 120, weapons: [{ id: 'smg', ammo: 10 }], garage: ['taxi'], respawn: 'home' });
    expect(old.stash.home).toEqual({ vault: 120, weapons: [{ id: 'smg', ammo: 10 }], garage: ['taxi'] });
    expect(OUTFITS.length).toBeGreaterThan(3);
  });
  it('Eingänge stehen im Spiel: jede Immobilie hat ihr Grundstück in einem Stadt-Chunk mit Tür', () => {
    for (const id of CITY_PROPERTIES) { // Bonn: `bonn/wohnungen.test.ts`
      const p = PROPERTIES[id], pos = propertyPos(id);
      const cx = Math.floor(p.i / CHUNK_CELLS), cz = Math.floor(p.j / CHUNK_CELLS);
      expect(isCityChunk(cx, cz)).toBe(true);
      const d = generateChunk(cx, cz);
      const door = d.shops.find((s) => s.kind === 'home' && s.prop === id);
      expect(door, id).toBeDefined();
      expect(door!.x).toBeCloseTo(pos.door.x);
      expect(door!.z).toBeCloseTo(pos.door.z);
    }
  });
});

describe('Immobilienmakler', () => {
  it('Maklerpreise stimmen mit den Immobilien überein', () => {
    REALTOR_STOCK.forEach((id, i) => expect(SHOPS.realtor.items[i].price, id).toBe(PROPERTIES[id].price));
    expect(SHOPS.realtor.items).toHaveLength(REALTOR_STOCK.length);
  });
  it('Kauf über den Makler: zahlt einmal, ein zweiter Kauf scheitert', () => {
    const s = new PlayerStats(), h = emptyHome();
    s.money = 15000;
    const ctx = { stats: s, repair: () => 'none' as const, recolor: () => false, buyEstate: (id: string) => buyProperty(h, s, id) };
    const r = buy('realtor', 1, ctx);
    expect(r.ok).toBe(true);
    expect(h.properties).toContain('loft');
    expect(s.money).toBe(15000 - 14000);
    expect(buy('realtor', 1, ctx).ok).toBe(false);
    expect(buy('realtor', 4, ctx).ok).toBe(false); // Villa zu teuer
    expect(s.money).toBe(1000);
  });
  it('der feste Maklerplatz steht im Spiel mit Tür', () => {
    const { i, j, lx, lz } = REALTOR_LOT;
    expect(civicLot(i, j, lx, lz)).toBe('realtor');
    const d = generateChunk(Math.floor(i / CHUNK_CELLS), Math.floor(j / CHUNK_CELLS));
    expect(d.shops.some((s) => s.kind === 'realtor')).toBe(true);
  });
});

describe('Flughafen: Tower und Hangar', () => {
  const mk = (extra: object) => { const s = new PlayerStats(); s.money = 500; return { s, ctx: { stats: s, repair: () => 'none' as const, recolor: () => false, ...extra } }; };
  it('Tower: Wetter nur wenn nicht klar, Zeit setzt die Tageszeit', () => {
    let t = -1, clear = false;
    const { s, ctx } = mk({ clearSky: () => clear, setDayTime: (v: number) => { t = v; } });
    expect(buy('tower', 0, ctx).ok).toBe(false);
    expect(s.money).toBe(500);
    clear = true;
    expect(buy('tower', 0, ctx).ok).toBe(true);
    expect(buy('tower', 2, ctx).ok).toBe(true);
    expect(t).toBe(0.5);
    expect(buy('tower', 3, ctx).ok).toBe(true);
    expect(t).toBeGreaterThan(0.9);
    expect(s.money).toBe(500 - 80 - 40 - 40);
  });
  it('Hangar: zahlt nur, wenn Maschinen versetzt wurden', () => {
    let n = 0;
    const { s, ctx } = mk({ resetAircraft: () => n });
    expect(buy('hangar', 0, ctx).ok).toBe(false);
    expect(s.money).toBe(500);
    n = 2;
    const r = buy('hangar', 0, ctx);
    expect(r.ok).toBe(true);
    expect(r.msg).toContain('2 Maschinen');
    expect(s.money).toBe(440);
  });
  it('Türen stehen im Flughafen-Chunk', () => {
    const d = generateChunk(Math.floor(2130 / 248), Math.floor(-585 / 248));
    const kinds = d.shops.map((x) => x.kind);
    for (const k of ['airport', 'tower', 'hangar']) expect(kinds, k).toContain(k);
  });
});

describe('Kaserne', () => {
  const mk = (extra: object, health = 40) => { const s = new PlayerStats(); s.money = 1000; s.health = health; return { s, ctx: { stats: s, repair: () => 'none' as const, recolor: () => false, ...extra } }; };
  it('Kantine heilt nur, wenn etwas fehlt', () => {
    const { s, ctx } = mk({}, 40);
    expect(buy('barracks', 0, ctx).ok).toBe(true);
    expect(s.health).toBeGreaterThan(40);
    s.health = s.maxHealth;
    expect(buy('barracks', 0, ctx).ok).toBe(false);
    expect(s.money).toBe(970);
  });
  it('Pritsche: volle Gesundheit und Morgen', () => {
    let t = -1;
    const { s, ctx } = mk({ setDayTime: (v: number) => { t = v; } }, 10);
    expect(buy('barracks', 1, ctx).ok).toBe(true);
    expect(s.health).toBe(s.maxHealth);
    expect(t).toBeCloseTo(0.29);
    expect(s.money).toBe(940);
  });
  it('Dienstbefehl: nur mit Fahndung, kostet nur bei Erfolg', () => {
    let on = false;
    const { s, ctx } = mk({ lowerWanted: () => on });
    expect(buy('barracks', 2, ctx).ok).toBe(false);
    expect(s.money).toBe(1000);
    on = true;
    expect(buy('barracks', 2, ctx).ok).toBe(true);
    expect(s.money).toBe(600);
  });
  it('Tür steht in der Basis', () => {
    const d = generateChunk(Math.floor(3112 / 248), Math.floor(115 / 248));
    expect(d.shops.some((x) => x.kind === 'barracks')).toBe(true);
  });
});

describe('Waffenkammer und Lazarett', () => {
  const mk = (extra: object, health = 40) => { const s = new PlayerStats(); s.money = 2000; s.health = health; return { s, ctx: { stats: s, repair: () => 'none' as const, recolor: () => false, ...extra } }; };
  it('Waffenkammer: Weste, Granaten, Maschinenpistole nur einmal', () => {
    const lo = new Loadout();
    const { s, ctx } = mk({ loadout: lo });
    expect(buy('armory', 2, ctx).ok).toBe(true);
    expect(s.armor).toBe(100);
    expect(buy('armory', 2, ctx).ok).toBe(false);
    const g0 = lo.total('grenade');
    expect(buy('armory', 1, ctx).ok).toBe(true);
    expect(lo.total('grenade')).toBe(g0 + 5);
    expect(buy('armory', 3, ctx).ok).toBe(true);
    expect(lo.owned.has('smg')).toBe(true);
    const money = s.money;
    expect(buy('armory', 3, ctx).ok).toBe(false);
    expect(s.money).toBe(money);
  });
  it('Lazarett: heilt nur bei Bedarf, Papiere nur mit Fahndung', () => {
    let on = false;
    const { s, ctx } = mk({ lowerWanted: () => on }, 30);
    expect(buy('infirmary', 0, ctx).ok).toBe(true);
    expect(s.health).toBeGreaterThan(30);
    expect(buy('infirmary', 1, ctx).ok).toBe(true);
    expect(s.health).toBe(s.maxHealth);
    expect(buy('infirmary', 1, ctx).ok).toBe(false);
    expect(buy('infirmary', 2, ctx).ok).toBe(false);
    on = true;
    const m = s.money;
    expect(buy('infirmary', 2, ctx).ok).toBe(true);
    expect(s.money).toBe(m - 700);
  });
  it('alle drei Kasernen haben eine Tür', () => {
    const d = generateChunk(Math.floor(3112 / 248), Math.floor(115 / 248));
    const kinds = new Set(d.shops.map((x) => x.kind));
    for (const k of ['armory', 'barracks', 'infirmary']) expect(kinds.has(k as never), k).toBe(true);
  });
});

describe('Aufwertungen und mehrere Immobilien', () => {
  it('es gibt mindestens acht Immobilien, alle im Makler (außer Zuhause) und mit eigenem Lager', () => {
    expect(Object.keys(PROPERTIES).length).toBeGreaterThanOrEqual(8);
    expect([...REALTOR_STOCK].sort()).toEqual(CITY_PROPERTIES.filter((id) => id !== 'home').sort());
    const s = new PlayerStats(), h = emptyHome();
    s.money = 1e7;
    for (const id of REALTOR_STOCK) expect(buyProperty(h, s, id).ok, id).toBe(true);
    expect(Object.keys(h.stash).sort()).toEqual(Object.keys(PROPERTIES).sort());
  });
  it('Garagenanbau und Waffenschrank vergrößern das Lager, Kosten steigen mit der Stufe', () => {
    const s = new PlayerStats(), h = emptyHome();
    s.money = 1e6;
    const base = garageCapacity('home');
    expect(buyUpgrade(h, s, 'home', 'garage').ok).toBe(true);
    expect(garageCapacity('home', h)).toBe(base + 2);
    expect(upgradeCost('home', 'garage', 1)).toBeGreaterThan(upgradeCost('home', 'garage', 0));
    expect(buyUpgrade(h, s, 'home', 'weapons').ok).toBe(true);
    expect(weaponCapacity('home', h)).toBe(18);
  });
  it('Stufen sind begrenzt, fehlendes Geld und fremde Immobilien scheitern', () => {
    const s = new PlayerStats(), h = emptyHome();
    s.money = 1e7;
    for (let i = 0; i < UPGRADES.comfort.max; i++) expect(buyUpgrade(h, s, 'home', 'comfort').ok).toBe(true);
    expect(buyUpgrade(h, s, 'home', 'comfort').ok).toBe(false);
    expect(buyUpgrade(h, s, 'villa', 'garage').ok).toBe(false); // nicht gekauft
    s.money = 10;
    expect(buyUpgrade(h, s, 'home', 'garage').ok).toBe(false);
  });
  it('Aufstockung erhöht Miete und Gebäude, Speichern und Laden behalten die Stufen', () => {
    const s = new PlayerStats(), h = emptyHome();
    s.money = 1e7;
    buyProperty(h, s, 'loft');
    const r0 = rentPerDay('loft', h);
    buyUpgrade(h, s, 'loft', 'floors');
    expect(rentPerDay('loft', h)).toBeGreaterThan(r0);
    expect(propertyFloors.loft).toBe(1);
    const back = parseHome(JSON.parse(JSON.stringify(h)));
    expect(back.upgrades.loft?.floors).toBe(1);
    const p = PROPERTIES.loft, pos = propertyPos('loft');
    const hAfter = generateChunk(Math.floor(p.i / CHUNK_CELLS), Math.floor(p.j / CHUNK_CELLS)).buildings.find((b) => Math.abs(b.x - pos.cx) < 0.01 && Math.abs(b.z - pos.cz) < 0.01)!.h;
    expect(hAfter).toBe(p.h + 3);
    syncVisuals(emptyHome());
    expect(propertyFloors.loft).toBe(0);
  });
  it('kaputte Aufwertungsdaten im Spielstand werden verworfen', () => {
    const h = parseHome({ properties: ['home'], upgrades: { home: { garage: 99, weapons: -1, floors: 'x' }, villa: { garage: 2 } } });
    expect(h.upgrades.home).toEqual({ garage: 3 });
    expect(h.upgrades.villa).toBeUndefined();
  });
});
