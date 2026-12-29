import { parseHair, type HairChoice } from './barber';
import { WEAPON_IDS, WEAPONS, type Loadout, type WeaponId } from '../combat/weapons';
import { DEALER_STOCK } from './shops';
import type { PlayerStats } from './health';
import { baseKey } from './tuning';
import { money } from '../ui/html';

/**
 * Immobilien des Spielers: „Zuhause“ (Garage) gehört von Anfang an, weitere lassen sich kaufen.
 * Jede Immobilie ist ein Eingang mit Innenraum; jede hat ihr eigenes Lager (Waffen, Geld, Garage) und bringt Miete (außer Zuhause).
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
  /** Wohnung in einem vorhandenen Haus in Bonn (dann ohne Grundstück im Raster): Standpunkt vor der Haustür, Außenrichtung, Bodenhöhe */
  bonn?: { x: number; z: number; nx: number; nz: number; y: number };
}
/** Kein Grundstück in der Spielstadt; NaN gleicht keiner Zelle. */
const IN_BONN = { i: NaN, j: NaN, lx: 0, lz: 0, h: 0, color: 0 } as const;

export const PROPERTIES: Record<string, PropertyDef> = {
  home: { name: 'Zuhause (Garage)', price: 0, i: 0, j: 0, lx: 1, lz: 1, h: 5.2, color: 0x8a8f96, slots: 4 },
  penthouse: { name: 'Penthouse im Zentrum', price: 25000, i: -5, j: 1, lx: 1, lz: 0, h: 28, color: 0x7d8da3, slots: 4 },
  loft: { name: 'Loft in der Altstadt', price: 14000, i: -11, j: 6, lx: 1, lz: 1, h: 9, color: 0xc9a77c, slots: 3 },
  villa: { name: 'Villa im Parkviertel', price: 40000, i: -10, j: 10, lx: 1, lz: 1, h: 7, color: 0xe8e0d0, slots: 6 },
  studio: { name: 'Studio am Bahnhof', price: 8000, i: 3, j: 2, lx: 0, lz: 1, h: 10, color: 0xb9c4cf, slots: 2 },
  apartment: { name: 'Apartment am Westring', price: 19000, i: -7, j: -3, lx: 1, lz: 0, h: 15, color: 0xcfa98e, slots: 3 },
  hillvilla: { name: 'Villa Hügelblick', price: 65000, i: -8, j: -7, lx: 0, lz: 1, h: 8, color: 0xf0ead8, slots: 7 },
  manor: { name: 'Herrenhaus am Park', price: 120000, i: -4, j: 8, lx: 0, lz: 0, h: 11, color: 0xd9c9a8, slots: 9 },
  bonnAltstadt: { ...IN_BONN, name: 'Altbauwohnung in der Bonner Altstadt', price: 22000, slots: 2, bonn: { x: -10359.07, z: -813.70, nx: 0.929, nz: 0.371, y: 11.03 } },
  bonnBeuel: { ...IN_BONN, name: 'Wohnung in Beuel', price: 30000, slots: 3, bonn: { x: -9024.46, z: -1042.61, nx: 0.175, nz: 0.985, y: 5.36 } },
  bonnSuedstadt: { ...IN_BONN, name: 'Gründerzeithaus in der Bonner Südstadt', price: 75000, slots: 5, bonn: { x: -10020.92, z: 596.37, nx: 0.853, nz: -0.522, y: 10.96 } },
  bonnGodesberg: { ...IN_BONN, name: 'Villa in Bad Godesberg', price: 130000, slots: 8, bonn: { x: -5660.66, z: 5071.39, nx: 0.85, nz: -0.527, y: 16.55 } },
};
export const PROPERTY_IDS = Object.keys(PROPERTIES);
/** Grundstücke der Spielstadt; die Wohnungen in Bonn zählen nicht zum Gesamtfortschritt, sonst fiele ein fertiger Spielstand zurück. */
export const CITY_PROPERTIES = PROPERTY_IDS.filter((id) => !PROPERTIES[id].bonn);
export const PROPERTY_SIZE = { w: 14, d: 12 };

const CELL = 62, LOT = 24;
/** Mittelpunkt des Grundstücks und Tür an der Straßenseite (`side`: +1 Osten, -1 Westen; Gehweg davor; `nx`, `nz`: Außenrichtung) in Weltkoordinaten. */
export function propertyPos(id: string) {
  const p = PROPERTIES[id], b = p.bonn; if (b) return { cx: b.x, cz: b.z, side: 0, door: { x: b.x, z: b.z, side: 0, nx: b.nx, nz: b.nz } };
  const cx = p.i * CELL + p.lx * LOT + LOT / 2, cz = p.j * CELL + p.lz * LOT + LOT / 2;
  const side = p.lx === 0 ? -1 : 1;
  return { cx, cz, side, door: { x: cx + side * (PROPERTY_SIZE.w / 2 + 1.0), z: cz, side, nx: side, nz: 0 } };
}

export const OUTFITS: { name: string; shirt: number; pants: number; hair?: number; shortSleeves?: boolean; shorts?: boolean; hairStyle?: 0 | 1 | 2 | 3; top?: 3 | 7; accent?: number }[] = [
  { name: 'Alltag (orange Shirt)', shirt: 0xd9531e, pants: 0x223355 },
  { name: 'Anzug (dunkelblau)', shirt: 0x1d2a44, pants: 0x1a2236, top: 3, accent: 0xeef0f2 },
  { name: 'Lederjacke (schwarz)', shirt: 0x151515, pants: 0x2b2b2b, hair: 0x1a1410, top: 3, accent: 0x6e7466 },
  { name: 'Strandlook (gelb, kurz)', shirt: 0xe9c53a, pants: 0x3aa5c8, shortSleeves: true, shorts: true },
  { name: 'Parka (grün)', shirt: 0x3c5a38, pants: 0x4a4030, hairStyle: 3, hair: 0x2c3e2c, top: 7, accent: 0xb8a988 },
  { name: 'Sportdress (rot)', shirt: 0xc9302c, pants: 0x222222, shortSleeves: true },
];

export interface StoredWeapon { id: WeaponId; ammo: number }
/** Eigenes Lager je Immobilie. */
export interface Stash { vault: number; weapons: StoredWeapon[]; garage: string[] }
export interface HomeState {
  /** besessene Immobilien (Schlüssel aus PROPERTIES), „home“ immer dabei */
  properties: string[];
  /** Respawn-Punkt */
  respawn: string;
  /** Lager (Tresor, Waffen, Garage) je Immobilie */
  stash: Record<string, Stash>;
  /** aufgelaufene, noch nicht abgeholte Miete je Immobilie */
  rent: Record<string, number>;
  outfit: number;
  /** Wahl beim Friseur (Frisur, Farbe, Bart) */
  hair?: HairChoice;
  /** Aufwertungsstufen je Immobilie */
  upgrades: Record<string, Partial<Record<UpgradeKey, number>>>;
}

export const emptyStash = (): Stash => ({ vault: 0, weapons: [], garage: [] });
export const emptyHome = (): HomeState => ({ properties: ['home'], respawn: 'home', stash: { home: emptyStash() }, rent: {}, outfit: 0, upgrades: {} });

/** Lager einer Immobilie (wird bei Bedarf angelegt). */
export function stashOf(h: HomeState, id: string): Stash { return (h.stash[id] ??= emptyStash()); }
/** Aufwertungen je Immobilie: Garagenanbau, Waffenschrank, Aufstockung (Gebäude, sichtbar) und Einrichtung (Wohnung). */
export type UpgradeKey = 'garage' | 'weapons' | 'floors' | 'comfort';
export interface UpgradeDef { name: string; desc: string; max: number; /** Kosten pro Stufe = Faktor × Preis (mindestens 10 000) × (Stufe + 1) */ factor: number }
export const UPGRADES: Record<UpgradeKey, UpgradeDef> = {
  garage: { name: 'Garagenanbau', desc: '+2 Garagenplätze', max: 3, factor: 0.2 },
  weapons: { name: 'Waffenschrank', desc: '+6 Waffenplätze', max: 2, factor: 0.12 },
  floors: { name: 'Aufstockung', desc: '+1 Stockwerk (3 m), Miete +15 %', max: 3, factor: 0.3 },
  comfort: { name: 'Einrichtung', desc: 'Schlafen gibt +25 Panzerung', max: 3, factor: 0.15 },
};
export const UPGRADE_KEYS = Object.keys(UPGRADES) as UpgradeKey[];
/** Was sich an einer Immobilie ausbauen lässt; ein Haus in Bonn bekommt kein weiteres Stockwerk. */
export const upgradesOf = (id: string) => (PROPERTIES[id]?.bonn ? UPGRADE_KEYS.filter((k) => k !== 'floors') : UPGRADE_KEYS);
export const upgradeLevel = (h: Pick<HomeState, 'upgrades'>, id: string, key: UpgradeKey) => h.upgrades[id]?.[key] ?? 0;
export const upgradeCost = (id: string, key: UpgradeKey, level: number) => Math.round((Math.max(PROPERTIES[id]?.price ?? 0, 10000) * UPGRADES[key].factor * (level + 1)) / 100) * 100;

export const garageCapacity = (id: string, h?: Pick<HomeState, 'upgrades'>) => (PROPERTIES[id]?.slots ?? 0) + (h ? 2 * upgradeLevel(h, id, 'garage') : 0);
export const weaponCapacity = (id: string, h?: Pick<HomeState, 'upgrades'>) => 12 + (h ? 6 * upgradeLevel(h, id, 'weapons') : 0);

/** Aufstockungen für die Stadtanzeige (city.ts liest das beim Erzeugen des Chunks; main.ts hält es mit dem Spielstand synchron). */
export const propertyFloors: Record<string, number> = {};
export const FLOOR_HEIGHT = 3;
export function syncVisuals(h: Pick<HomeState, 'upgrades'>) {
  for (const id of Object.keys(PROPERTIES)) propertyFloors[id] = upgradeLevel(h, id, 'floors');
}

/** Miete: Anteil des Kaufpreises pro Spieltag (Zuhause bringt nichts), höchstens fünf Tage lang angesammelt. */
export const RENT_PER_DAY = 0.02;
export const RENT_MAX_DAYS = 5;
export const rentPerDay = (id: string, h?: Pick<HomeState, 'upgrades'>) => (id === 'home' ? 0 : Math.floor((PROPERTIES[id]?.price ?? 0) * RENT_PER_DAY * (1 + (h ? 0.15 * upgradeLevel(h, id, 'floors') : 0))));

/** `days` Spieltage vergehen. */
export function accrueRent(h: HomeState, days: number) {
  for (const id of h.properties) {
    const r = rentPerDay(id, h);
    if (r > 0) h.rent[id] = Math.min(r * RENT_MAX_DAYS, (h.rent[id] ?? 0) + r * days);
  }
}

export interface ActionResult { ok: boolean; msg: string }

/** Miete einer Immobilie abholen (zählt als Einnahme). */
export function collectRent(h: HomeState, stats: PlayerStats, id: string): ActionResult {
  const n = Math.floor(h.rent[id] ?? 0);
  if (n <= 0) return { ok: false, msg: 'Noch keine Miete angefallen.' };
  h.rent[id] = (h.rent[id] ?? 0) - n;
  stats.earn(n);
  return { ok: true, msg: `${money(n)} Miete abgeholt.` };
}

const num = (v: unknown, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= hi ? v : 0);

function parseStash(raw: unknown, slots: number, weaponSlots = 12): Stash {
  const st = emptyStash();
  if (!raw || typeof raw !== 'object') return st;
  const o = raw as Record<string, unknown>;
  st.vault = Math.floor(num(o.vault, 1e10));
  if (Array.isArray(o.weapons)) {
    for (const w of o.weapons as StoredWeapon[]) {
      if (w && WEAPON_IDS.includes(w.id) && typeof w.ammo === 'number' && Number.isFinite(w.ammo)) st.weapons.push({ id: w.id, ammo: Math.max(0, Math.min(WEAPONS[w.id].maxTotal, Math.floor(w.ammo))) });
    }
    st.weapons = st.weapons.slice(0, weaponSlots);
  }
  if (Array.isArray(o.garage)) st.garage = (o.garage as unknown[]).filter((k): k is string => typeof k === 'string' && (DEALER_STOCK as readonly string[]).includes(baseKey(k)) && /^[a-z]+(:\d){0,3}$/.test(k)).slice(0, slots);
  return st;
}

/** Liest gespeicherte Daten streng; Unbekanntes wird verworfen, „home“ bleibt immer im Besitz. Altes Format (ein gemeinsames Lager) wandert ins Zuhause. */
export function parseHome(raw: unknown): HomeState {
  const h = emptyHome();
  if (!raw || typeof raw !== 'object') return h;
  const o = raw as Record<string, unknown>;
  if (Array.isArray(o.properties)) for (const id of o.properties) if (typeof id === 'string' && PROPERTIES[id] && !h.properties.includes(id)) h.properties.push(id);
  if (typeof o.respawn === 'string' && h.properties.includes(o.respawn)) h.respawn = o.respawn;
  if (o.upgrades && typeof o.upgrades === 'object') {
    for (const id of h.properties) {
      const u = (o.upgrades as Record<string, unknown>)[id];
      if (!u || typeof u !== 'object') continue;
      for (const k of UPGRADE_KEYS) {
        const n = (u as Record<string, unknown>)[k];
        if (typeof n === 'number' && Number.isInteger(n) && n > 0) (h.upgrades[id] ??= {})[k] = Math.min(n, UPGRADES[k].max);
      }
    }
  }
  if (o.stash && typeof o.stash === 'object') {
    for (const id of h.properties) h.stash[id] = parseStash((o.stash as Record<string, unknown>)[id], garageCapacity(id, h), weaponCapacity(id, h));
  } else if ('vault' in o || 'weapons' in o || 'garage' in o) h.stash.home = parseStash(o, garageCapacity('home')); // altes Format
  for (const id of h.properties) h.stash[id] ??= emptyStash();
  if (o.rent && typeof o.rent === 'object') {
    for (const id of h.properties) {
      const r = num((o.rent as Record<string, unknown>)[id], 1e8);
      if (r > 0 && rentPerDay(id, h) > 0) h.rent[id] = Math.min(r, rentPerDay(id, h) * RENT_MAX_DAYS);
    }
  }
  if (typeof o.outfit === 'number' && Number.isInteger(o.outfit) && o.outfit >= 0 && o.outfit < OUTFITS.length) h.outfit = o.outfit;
  const hair = parseHair(o.hair);
  if (hair) h.hair = hair;
  return h;
}

export function buyProperty(h: HomeState, stats: PlayerStats, id: string): ActionResult {
  const p = PROPERTIES[id];
  if (!p) return { ok: false, msg: 'Diese Immobilie gibt es nicht.' };
  if (h.properties.includes(id)) return { ok: false, msg: 'Gehört dir schon.' };
  if (stats.money < p.price) return { ok: false, msg: `Zu teuer: ${money(p.price)} nötig.` };
  stats.money -= p.price;
  h.properties.push(id);
  stashOf(h, id);
  return { ok: true, msg: `${p.name} gekauft! Miete ${money(rentPerDay(id, h))} pro Tag, eigenes Lager mit ${p.slots} Garagenplätzen.` };
}

export function deposit(h: HomeState, id: string, stats: PlayerStats, amount: number): ActionResult {
  const n = Math.min(Math.floor(amount), stats.money);
  if (n <= 0) return { ok: false, msg: 'Kein Geld zum Einzahlen.' };
  stats.money -= n; stashOf(h, id).vault += n;
  return { ok: true, msg: `${money(n)} eingezahlt.` };
}

export function withdraw(h: HomeState, id: string, stats: PlayerStats, amount: number): ActionResult {
  const st = stashOf(h, id);
  const n = Math.min(Math.floor(amount), st.vault);
  if (n <= 0) return { ok: false, msg: 'Der Tresor ist leer.' };
  st.vault -= n; stats.earn(n);
  stats.earned -= n; // eigenes Geld wieder abheben zählt nicht als Einnahme
  return { ok: true, msg: `${money(n)} abgehoben.` };
}

/** Waffe samt Munition einlagern; mindestens eine Waffe bleibt am Mann. */
export function storeWeapon(h: HomeState, pid: string, l: Loadout, id: WeaponId): ActionResult {
  const st = stashOf(h, pid);
  if (!l.owned.has(id)) return { ok: false, msg: 'Diese Waffe hast du nicht.' };
  if (l.owned.size <= 1) return { ok: false, msg: 'Mindestens eine Waffe behältst du bei dir.' };
  if (st.weapons.length >= weaponCapacity(pid, h)) return { ok: false, msg: 'Das Waffenlager ist voll.' };
  const ammo = l.total(id);
  l.remove(id);
  st.weapons.push({ id, ammo });
  return { ok: true, msg: `${WEAPONS[id].name} eingelagert.` };
}

export function takeWeapon(h: HomeState, pid: string, l: Loadout, index: number): ActionResult {
  const st = stashOf(h, pid), w = st.weapons[index];
  if (!w) return { ok: false, msg: 'Nichts da.' };
  if (l.owned.has(w.id)) { // doppelte Waffe: nur Munition mitnehmen
    if (w.id !== 'grenade') l.addAmmo(w.id, w.ammo); else l.give('grenade', w.ammo);
  } else l.give(w.id, w.ammo);
  st.weapons.splice(index, 1);
  return { ok: true, msg: `${WEAPONS[w.id].name} mitgenommen.` };
}

export function parkVehicle(h: HomeState, pid: string, key: string): ActionResult {
  const st = stashOf(h, pid);
  if (!(DEALER_STOCK as readonly string[]).includes(baseKey(key))) return { ok: false, msg: 'Dieses Fahrzeug passt nicht in die Garage.' };
  if (st.garage.length >= garageCapacity(pid, h)) return { ok: false, msg: 'Die Garage ist voll.' };
  st.garage.push(key);
  return { ok: true, msg: 'Fahrzeug eingeparkt.' };
}

export function takeVehicle(h: HomeState, pid: string, index: number): string | null {
  const st = stashOf(h, pid), k = st.garage[index];
  if (k === undefined) return null;
  st.garage.splice(index, 1);
  return k;
}

/** Eine Stufe einer Aufwertung kaufen. */
export function buyUpgrade(h: HomeState, stats: PlayerStats, id: string, key: UpgradeKey, factor = 1): ActionResult {
  if (!PROPERTIES[id] || !h.properties.includes(id)) return { ok: false, msg: 'Das gehört dir nicht.' };
  if (!upgradesOf(id).includes(key)) return { ok: false, msg: 'Das geht an diesem Haus nicht.' };
  const def = UPGRADES[key], lv = upgradeLevel(h, id, key);
  if (lv >= def.max) return { ok: false, msg: `${def.name} ist schon voll ausgebaut.` };
  const cost = Math.round(upgradeCost(id, key, lv) * factor);
  if (stats.money < cost) return { ok: false, msg: `Zu teuer: ${money(cost)} nötig.` };
  stats.money -= cost;
  (h.upgrades[id] ??= {})[key] = lv + 1;
  syncVisuals(h);
  return { ok: true, msg: `${def.name} Stufe ${lv + 1} fertig (${def.desc}).` };
}
