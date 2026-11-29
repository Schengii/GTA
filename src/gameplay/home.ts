import { WEAPON_IDS, WEAPONS, type Loadout, type WeaponId } from '../combat/weapons';
import { DEALER_STOCK } from './shops';
import type { PlayerStats } from './health';

/**
 * Immobilien des Spielers: „Zuhause“ (Garage) gehört von Anfang an, weitere lassen sich kaufen.
 * Jede Immobilie ist ein Eingang mit Innenraum; Lager (Waffen, Geld, Fahrzeuge, Kleidung) ist gemeinsam.
 */
export interface PropertyDef {
  name: string;
  price: number;
  /** Block (Zelle i, j) und Grundstück (lx, lz) in der Stadt */
  i: number; j: number; lx: 0 | 1; lz: 0 | 1;
  /** Gebäudehöhe und Farbe (Optik) */
  h: number; color: number;
  /** zusätzliche Garagenplätze */
  slots: number;
}

export const PROPERTIES: Record<string, PropertyDef> = {
  home: { name: 'Zuhause (Garage)', price: 0, i: 0, j: 0, lx: 1, lz: 1, h: 5.2, color: 0x8a8f96, slots: 4 },
  penthouse: { name: 'Penthouse im Zentrum', price: 25000, i: -5, j: 1, lx: 1, lz: 0, h: 28, color: 0x7d8da3, slots: 4 },
  loft: { name: 'Loft in der Altstadt', price: 14000, i: -11, j: 6, lx: 1, lz: 1, h: 9, color: 0xc9a77c, slots: 3 },
  villa: { name: 'Villa im Parkviertel', price: 40000, i: -10, j: 10, lx: 1, lz: 1, h: 7, color: 0xe8e0d0, slots: 6 },
};
export const PROPERTY_IDS = Object.keys(PROPERTIES);
export const PROPERTY_SIZE = { w: 14, d: 12 };

const CELL = 62, LOT = 24;
/** Mittelpunkt des Grundstücks und Tür (Ostseite, Gehweg davor) in Weltkoordinaten. */
export function propertyPos(id: string) {
  const p = PROPERTIES[id];
  const cx = p.i * CELL + p.lx * LOT + LOT / 2, cz = p.j * CELL + p.lz * LOT + LOT / 2;
  return { cx, cz, door: { x: cx + PROPERTY_SIZE.w / 2 + 1.0, z: cz } };
}

export const OUTFITS: { name: string; shirt: number; pants: number; hair?: number; shortSleeves?: boolean; shorts?: boolean; hairStyle?: 0 | 1 | 2 | 3 }[] = [
  { name: 'Alltag (orange Shirt)', shirt: 0xd9531e, pants: 0x223355 },
  { name: 'Anzug (dunkelblau)', shirt: 0x1d2a44, pants: 0x1a2236 },
  { name: 'Lederjacke (schwarz)', shirt: 0x151515, pants: 0x2b2b2b, hair: 0x1a1410 },
  { name: 'Strandlook (gelb, kurz)', shirt: 0xe9c53a, pants: 0x3aa5c8, shortSleeves: true, shorts: true },
  { name: 'Parka (grün)', shirt: 0x3c5a38, pants: 0x4a4030, hairStyle: 3, hair: 0x2c3e2c },
  { name: 'Sportdress (rot)', shirt: 0xc9302c, pants: 0x222222, shortSleeves: true },
];

export interface StoredWeapon { id: WeaponId; ammo: number }
export interface HomeState {
  /** besessene Immobilien (Schlüssel aus PROPERTIES), „home“ immer dabei */
  properties: string[];
  /** Respawn-Punkt */
  respawn: string;
  /** Geld im Tresor */
  vault: number;
  weapons: StoredWeapon[];
  /** eingeparkte Fahrzeuge (Schlüssel aus DEALER_STOCK) */
  garage: string[];
  outfit: number;
}

export const emptyHome = (): HomeState => ({ properties: ['home'], respawn: 'home', vault: 0, weapons: [], garage: [], outfit: 0 });

export const garageCapacity = (h: HomeState) => h.properties.reduce((s, id) => s + (PROPERTIES[id]?.slots ?? 0), 0);

/** Liest gespeicherte Daten streng; Unbekanntes wird verworfen, „home“ bleibt immer im Besitz. */
export function parseHome(raw: unknown): HomeState {
  const h = emptyHome();
  if (!raw || typeof raw !== 'object') return h;
  const o = raw as Record<string, unknown>;
  if (Array.isArray(o.properties)) for (const id of o.properties) if (typeof id === 'string' && PROPERTIES[id] && !h.properties.includes(id)) h.properties.push(id);
  if (typeof o.respawn === 'string' && h.properties.includes(o.respawn)) h.respawn = o.respawn;
  if (typeof o.vault === 'number' && Number.isFinite(o.vault) && o.vault >= 0 && o.vault <= 1e10) h.vault = Math.floor(o.vault);
  if (Array.isArray(o.weapons)) {
    for (const w of o.weapons as StoredWeapon[]) {
      if (w && WEAPON_IDS.includes(w.id) && typeof w.ammo === 'number' && Number.isFinite(w.ammo)) h.weapons.push({ id: w.id, ammo: Math.max(0, Math.min(WEAPONS[w.id].maxTotal, Math.floor(w.ammo))) });
    }
    h.weapons = h.weapons.slice(0, 12);
  }
  if (Array.isArray(o.garage)) h.garage = (o.garage as unknown[]).filter((k): k is string => typeof k === 'string' && (DEALER_STOCK as readonly string[]).includes(k)).slice(0, garageCapacity(h));
  if (typeof o.outfit === 'number' && Number.isInteger(o.outfit) && o.outfit >= 0 && o.outfit < OUTFITS.length) h.outfit = o.outfit;
  return h;
}

export interface ActionResult { ok: boolean; msg: string }

export function buyProperty(h: HomeState, stats: PlayerStats, id: string): ActionResult {
  const p = PROPERTIES[id];
  if (!p) return { ok: false, msg: 'Diese Immobilie gibt es nicht.' };
  if (h.properties.includes(id)) return { ok: false, msg: 'Gehört dir schon.' };
  if (stats.money < p.price) return { ok: false, msg: `Zu teuer: $${p.price} nötig.` };
  stats.money -= p.price;
  h.properties.push(id);
  return { ok: true, msg: `${p.name} gekauft! Neue Garagenplätze: +${p.slots}` };
}

export function deposit(h: HomeState, stats: PlayerStats, amount: number): ActionResult {
  const n = Math.min(Math.floor(amount), stats.money);
  if (n <= 0) return { ok: false, msg: 'Kein Geld zum Einzahlen.' };
  stats.money -= n; h.vault += n;
  return { ok: true, msg: `$${n} eingezahlt.` };
}

export function withdraw(h: HomeState, stats: PlayerStats, amount: number): ActionResult {
  const n = Math.min(Math.floor(amount), h.vault);
  if (n <= 0) return { ok: false, msg: 'Der Tresor ist leer.' };
  h.vault -= n; stats.earn(n);
  stats.earned -= n; // eigenes Geld wieder abheben zählt nicht als Einnahme
  return { ok: true, msg: `$${n} abgehoben.` };
}

/** Waffe samt Munition einlagern; mindestens eine Waffe bleibt am Mann. */
export function storeWeapon(h: HomeState, l: Loadout, id: WeaponId): ActionResult {
  if (!l.owned.has(id)) return { ok: false, msg: 'Diese Waffe hast du nicht.' };
  if (l.owned.size <= 1) return { ok: false, msg: 'Mindestens eine Waffe behältst du bei dir.' };
  if (h.weapons.length >= 12) return { ok: false, msg: 'Das Waffenlager ist voll.' };
  const ammo = l.total(id);
  l.remove(id);
  h.weapons.push({ id, ammo });
  return { ok: true, msg: `${WEAPONS[id].name} eingelagert.` };
}

export function takeWeapon(h: HomeState, l: Loadout, index: number): ActionResult {
  const w = h.weapons[index];
  if (!w) return { ok: false, msg: 'Nichts da.' };
  if (l.owned.has(w.id)) { // doppelte Waffe: nur Munition mitnehmen
    if (w.id !== 'grenade') l.addAmmo(w.id, w.ammo); else l.give('grenade', w.ammo);
  } else l.give(w.id, w.ammo);
  h.weapons.splice(index, 1);
  return { ok: true, msg: `${WEAPONS[w.id].name} mitgenommen.` };
}

export function parkVehicle(h: HomeState, key: string): ActionResult {
  if (!(DEALER_STOCK as readonly string[]).includes(key)) return { ok: false, msg: 'Dieses Fahrzeug passt nicht in die Garage.' };
  if (h.garage.length >= garageCapacity(h)) return { ok: false, msg: 'Die Garage ist voll.' };
  h.garage.push(key);
  return { ok: true, msg: 'Fahrzeug eingeparkt.' };
}

export function takeVehicle(h: HomeState, index: number): string | null {
  const k = h.garage[index];
  if (k === undefined) return null;
  h.garage.splice(index, 1);
  return k;
}
