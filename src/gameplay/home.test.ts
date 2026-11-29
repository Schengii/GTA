import { describe, expect, it } from 'vitest';
import { OUTFITS, PROPERTIES, buyProperty, deposit, emptyHome, garageCapacity, parkVehicle, parseHome, propertyPos, storeWeapon, takeVehicle, takeWeapon, withdraw } from './home';
import { PlayerStats } from './health';
import { Loadout } from '../combat/weapons';
import { generateChunk, CHUNK_CELLS } from '../world/city';
import { isCityChunk } from '../world/terrain';

describe('Immobilien', () => {
  it('Zuhause gehört von Anfang an, Garage hat Plätze', () => {
    const h = emptyHome();
    expect(h.properties).toEqual(['home']);
    expect(garageCapacity(h)).toBe(4);
  });
  it('Kauf: Geld nötig, nur einmal, mehr Garagenplätze', () => {
    const h = emptyHome(), s = new PlayerStats();
    expect(buyProperty(h, s, 'loft').ok).toBe(false);
    s.money = 20000;
    expect(buyProperty(h, s, 'loft').ok).toBe(true);
    expect(s.money).toBe(20000 - PROPERTIES.loft.price);
    expect(buyProperty(h, s, 'loft').ok).toBe(false);
    expect(garageCapacity(h)).toBe(4 + PROPERTIES.loft.slots);
  });
  it('Tresor: einzahlen, abheben, Grenzen; Abheben zählt nicht als Einnahme', () => {
    const h = emptyHome(), s = new PlayerStats();
    expect(deposit(h, s, 300).ok).toBe(true);
    expect([s.money, h.vault]).toEqual([200, 300]);
    expect(deposit(h, s, 9999).ok).toBe(true);
    expect(s.money).toBe(0);
    const before = s.earned;
    expect(withdraw(h, s, 100).ok).toBe(true);
    expect(s.earned).toBe(before);
    expect(withdraw(h, s, 1e9).ok).toBe(true);
    expect(withdraw(h, s, 1).ok).toBe(false);
  });
  it('Waffenlager: einlagern und mitnehmen, eine Waffe bleibt immer', () => {
    const h = emptyHome(), l = new Loadout();
    expect(storeWeapon(h, l, 'pistol').ok).toBe(false); // einzige Waffe
    l.give('smg');
    const total = l.total('smg');
    expect(storeWeapon(h, l, 'smg').ok).toBe(true);
    expect(l.owned.has('smg')).toBe(false);
    expect(h.weapons).toEqual([{ id: 'smg', ammo: total }]);
    expect(takeWeapon(h, l, 0).ok).toBe(true);
    expect(l.owned.has('smg')).toBe(true);
    expect(h.weapons).toHaveLength(0);
  });
  it('Garage: Kapazität und Ausparken', () => {
    const h = emptyHome();
    for (let i = 0; i < 4; i++) expect(parkVehicle(h, 'sedan').ok).toBe(true);
    expect(parkVehicle(h, 'sedan').ok).toBe(false);
    expect(parkVehicle(h, 'rakete').ok).toBe(false);
    expect(takeVehicle(h, 0)).toBe('sedan');
    expect(takeVehicle(h, 9)).toBeNull();
  });
  it('parseHome verwirft Ungültiges, behält Zuhause', () => {
    expect(parseHome(null)).toEqual(emptyHome());
    const h = parseHome({ properties: ['villa', 'xx', 'villa'], respawn: 'villa', vault: 55.9, weapons: [{ id: 'smg', ammo: 30 }, { id: 'bazooka', ammo: 1 }], garage: ['sport', 'x'], outfit: 99 });
    expect(h.properties).toEqual(['home', 'villa']);
    expect(h.respawn).toBe('villa');
    expect(h.vault).toBe(55);
    expect(h.weapons).toHaveLength(1);
    expect(h.garage).toEqual(['sport']);
    expect(h.outfit).toBe(0);
    expect(OUTFITS.length).toBeGreaterThan(3);
  });
  it('Eingänge stehen im Spiel: jede Immobilie hat ihr Grundstück in einem Stadt-Chunk mit Tür', () => {
    for (const id of Object.keys(PROPERTIES)) {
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
