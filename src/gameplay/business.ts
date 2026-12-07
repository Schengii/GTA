/**
 * Unternehmen (rein, ohne DOM): Man kauft einen Laden in der Stadt (Burger-Bude, Tankstelle, Werkstatt, Taxi-Zentrale,
 * Juwelier), er erwirtschaftet Umsatz in seine Kasse, die man vor Ort leert. Jede Art gibt einen Vorteil in allen Filialen.
 * Ereignisse: Lieferengpass (halber Umsatz, bis Ware geliefert ist) und Überfall (Räuber am Laden, 90 s Zeit).
 * Ab 3 Sternen ruht alles. Verdrahtung in `businessWiring.ts`.
 */
import { randomJunction } from './missions';
import { isCityChunk } from '../world/terrain';
import { CHUNK_SIZE } from '../world/dims';

export type BizKind = 'food' | 'kiosk' | 'garage' | 'office' | 'jewelry';
export const BIZ_KINDS: readonly BizKind[] = ['food', 'kiosk', 'garage', 'office', 'jewelry'];

export interface BizDef { name: string; price: number; perDay: number; perk: string }
export const BUSINESSES: Record<BizKind, BizDef> = {
  food: { name: 'Burger-Bude', price: 30000, perDay: 1200, perk: 'Essen in allen Burger-Buden gratis' },
  kiosk: { name: 'Tankstelle', price: 45000, perDay: 1700, perk: 'Tankrechnung und Kiosk an allen Tankstellen gratis' },
  garage: { name: 'Werkstatt', price: 60000, perDay: 2200, perk: 'Reparatur und Lack gratis, Tuning −25 %' },
  office: { name: 'Taxi-Zentrale', price: 80000, perDay: 2800, perk: 'Taxi-Schnellreise gratis, Taxifahrten +25 %' },
  jewelry: { name: 'Juwelier', price: 150000, perDay: 5000, perk: 'Ketten gratis, Schmucktransporter fahren seltener' },
};
export const isBizKind = (k: string): k is BizKind => (BIZ_KINDS as readonly string[]).includes(k);

/** Inhaber-Vorteile: Tuning-Preis in der Werkstatt, Fahrpreis im Taxi. */
export const TUNE_DISCOUNT = 0.75, TAXI_BONUS = 1.25;
/** Gratis-Artikel je Ladenart (Index wie in `SHOPS`): Burger, Kiosk außer der Tankrechnung, Reparatur und Lack, Ketten. */
export function perkFree(owns: (k: BizKind) => boolean, kind: string, index: number): boolean {
  if (kind === 'food') return owns('food');
  if (kind === 'kiosk') return owns('kiosk') && index >= 1;
  if (kind === 'garage') return owns('garage') && index <= 1;
  if (kind === 'jewelry') return owns('jewelry');
  return false;
}

/** Spielsekunden je Spieltag (wie `DAY_SECONDS` in main.ts). */
export const BIZ_DAY = 600;
/** Kasse fasst so viele Tage Umsatz (mit Werbung `TILL_DAYS_ADS`). */
export const TILL_DAYS = 3, TILL_DAYS_ADS = 5;
/** Ab so vielen Sternen ruht der Umsatz (und es gibt keine Ereignisse). */
export const BIZ_WANTED_STOP = 3;
/** Mittlerer Abstand (Spielsekunden) zwischen zwei Lieferengpässen je Unternehmen. */
export const SUPPLY_EVERY = 2 * BIZ_DAY;
/** Mittlerer Abstand zwischen Überfällen bei voller Kasse ohne Sicherheit; bei halber Kasse viermal seltener, unter 30 % keiner. */
export const RAID_EVERY = 4 * BIZ_DAY;
/** Zeit bis zum Eintreffen, sonst ist die Kasse weg. */
export const RAID_TIME = 90;
/** Ab dieser Nähe zum Laden zeigen sich die Räuber; weiter weg als `RAID_ABANDON` nach dem Eintreffen: Räuber fliehen mit der Kasse. */
export const RAID_SPAWN = 60, RAID_ABANDON = 130;
/** Belohnung für zwei gestellte Räuber und Bonus für gelieferte Ware. */
export const RAID_REWARD = 500, SUPPLY_BONUS = 150;
/** Abholort bzw. Laden gilt in diesem Umkreis als erreicht (m). */
export const SUPPLY_REACH = 9;

export type BizUpgrade = 'staff' | 'security' | 'ads';
export const BIZ_UPGRADES: Record<BizUpgrade, { name: string; max: number; factor: number; desc: string }> = {
  staff: { name: 'Personal', max: 2, factor: 0.25, desc: '+25 % Umsatz je Stufe' },
  security: { name: 'Sicherheit', max: 2, factor: 0.2, desc: 'Überfälle halb so oft je Stufe' },
  ads: { name: 'Werbung', max: 1, factor: 0.15, desc: 'Kasse fasst 5 statt 3 Tage' },
};
export const BIZ_UPGRADE_KEYS: readonly BizUpgrade[] = ['staff', 'security', 'ads'];
export const bizUpgradeCost = (k: BizKind, u: BizUpgrade, level: number) => Math.round((BUSINESSES[k].price * BIZ_UPGRADES[u].factor * (level + 1)) / 100) * 100;

export interface Biz { kind: BizKind; x: number; z: number; till: number; staff: number; security: number; ads: number; supplyLow: boolean }
/** Schlüssel eines Ladens wie `robbedShops` in main.ts: gerundete Türposition. */
export const shopKey = (x: number, z: number) => `${Math.round(x)},${Math.round(z)}`;

/** Umsatz je Sekunde: Grundwert, Personal, Lieferengpass halbiert. */
export const bizRate = (b: Biz) => (BUSINESSES[b.kind].perDay / BIZ_DAY) * (1 + 0.25 * b.staff) * (b.supplyLow ? 0.5 : 1);
/** Fassungsvermögen der Kasse. */
export const tillCap = (b: Biz) => BUSINESSES[b.kind].perDay * (b.ads ? TILL_DAYS_ADS : TILL_DAYS) * (1 + 0.25 * b.staff);
/** Überfallrate je Sekunde nach Füllstand und Sicherheit. */
export function raidRate(b: Biz) {
  const fill = b.till / tillCap(b);
  if (fill < 0.3) return 0;
  return (fill * fill) / RAID_EVERY * 0.5 ** b.security;
}

export interface SupplyJob { biz: Biz; phase: 'pickup' | 'deliver'; pickup: { x: number; z: number } }
export interface Raid { biz: Biz; timeLeft: number; arrived: boolean }
export type BizEvent =
  | { type: 'supply'; biz: Biz }
  | { type: 'raid'; biz: Biz }
  | { type: 'picked' }
  | { type: 'delivered'; biz: Biz }
  | { type: 'robbersAppear'; biz: Biz }
  | { type: 'raidWon'; biz: Biz }
  | { type: 'raidLost'; biz: Biz; lost: number };

export interface BizSave { kind: BizKind; x: number; z: number; till: number; staff: number; security: number; ads: number; supplyLow?: boolean }
export interface BusinessSave { owned: BizSave[]; earned: number; defended: number }

export interface BuyBizResult { ok: boolean; msg: string }

/** Abholort für Ware: Kreuzung 2 bis 5 Rasterzellen (rund 250 bis 620 m) vom Laden entfernt, in der Stadt. */
export function supplyPickup(rand: () => number, x: number, z: number): { x: number; z: number } {
  for (let i = 0; i < 12; i++) {
    const p = randomJunction(rand, x, z, 2, 5);
    if (isCityChunk(Math.floor(p.x / CHUNK_SIZE), Math.floor(p.z / CHUNK_SIZE))) return p;
  }
  return randomJunction(rand, x, z, 1, 2);
}

export class Business {
  owned: Biz[] = [];
  /** Gesamter abgeholter Umsatz (Statistik). */
  earned = 0;
  /** Abgewehrte Überfälle (Statistik). */
  defended = 0;
  job: SupplyJob | null = null;
  raid: Raid | null = null;

  ownsKind(k: BizKind) { return this.owned.some((b) => b.kind === k); }
  at(x: number, z: number) { const key = shopKey(x, z); return this.owned.find((b) => shopKey(b.x, b.z) === key) ?? null; }

  /** Kauf am Laden (Tür x, z): höchstens eins je Art; zahlt über `pay` (false: nicht genug Geld). */
  buy(kind: BizKind, x: number, z: number, money: number, pay: (n: number) => void): BuyBizResult {
    const d = BUSINESSES[kind];
    if (this.ownsKind(kind)) return { ok: false, msg: `Dir gehört schon eine ${d.name}.` };
    if (money < d.price) return { ok: false, msg: 'Nicht genug Geld.' };
    pay(d.price);
    this.owned.push({ kind, x, z, till: 0, staff: 0, security: 0, ads: 0, supplyLow: false });
    return { ok: true, msg: `Glückwunsch! Die ${d.name} gehört jetzt dir. ${d.perk}.` };
  }

  /** Kasse leeren: liefert den Betrag (ganze Dollar). Während eines Überfalls auf diesen Laden gesperrt. */
  collect(b: Biz): number {
    if (this.raid?.biz === b) return 0;
    const n = Math.floor(b.till);
    b.till -= n;
    this.earned += n;
    return n;
  }

  upgrade(b: Biz, u: BizUpgrade, money: number, pay: (n: number) => void): BuyBizResult {
    const lv = b[u], def = BIZ_UPGRADES[u];
    if (lv >= def.max) return { ok: false, msg: `${def.name} ist schon voll ausgebaut.` };
    const cost = bizUpgradeCost(b.kind, u, lv);
    if (money < cost) return { ok: false, msg: 'Nicht genug Geld.' };
    pay(cost);
    b[u] = lv + 1;
    return { ok: true, msg: `${def.name} Stufe ${lv + 1}: ${def.desc}.` };
  }

  /**
   * Ein Zeitschritt: Umsatz in die Kassen, Ereignisse würfeln, laufenden Lieferauftrag und Überfall fortschreiben.
   * `px`/`pz`: Spieler, `stars`: Fahndung, `rnd`: Zufall (Tests), `robbersLeft`: lebende Räuber (vom Wiring).
   */
  update(dt: number, o: { px: number; pz: number; stars: number; rnd: () => number; robbersLeft: number; dead: boolean }): BizEvent[] {
    const ev: BizEvent[] = [];
    const calm = o.stars < BIZ_WANTED_STOP;
    for (const b of this.owned) {
      if (calm) b.till = Math.min(tillCap(b), b.till + bizRate(b) * dt);
      if (!calm || this.raid) continue;
      if (!b.supplyLow && o.rnd() < dt / SUPPLY_EVERY) { b.supplyLow = true; ev.push({ type: 'supply', biz: b }); }
      if (this.raid === null && o.rnd() < raidRate(b) * dt) { this.raid = { biz: b, timeLeft: RAID_TIME, arrived: false }; ev.push({ type: 'raid', biz: b }); }
    }
    if (!this.job) { // nächster Engpass bekommt einen Lieferauftrag
      const low = this.owned.find((b) => b.supplyLow);
      if (low) this.job = { biz: low, phase: 'pickup', pickup: supplyPickup(o.rnd, low.x, low.z) };
    }
    const j = this.job;
    if (j) {
      if (!this.owned.includes(j.biz)) this.job = null;
      else if (j.phase === 'pickup' && Math.hypot(j.pickup.x - o.px, j.pickup.z - o.pz) < SUPPLY_REACH) { j.phase = 'deliver'; ev.push({ type: 'picked' }); }
      else if (j.phase === 'deliver' && Math.hypot(j.biz.x - o.px, j.biz.z - o.pz) < SUPPLY_REACH) { j.biz.supplyLow = false; this.job = null; ev.push({ type: 'delivered', biz: j.biz }); }
    }
    const r = this.raid;
    if (r) {
      const d = Math.hypot(r.biz.x - o.px, r.biz.z - o.pz);
      const lose = () => { const lost = Math.floor(r.biz.till); r.biz.till = 0; this.raid = null; ev.push({ type: 'raidLost', biz: r.biz, lost }); };
      if (o.dead) lose();
      else if (!r.arrived) {
        r.timeLeft -= dt;
        if (d < RAID_SPAWN) { r.arrived = true; ev.push({ type: 'robbersAppear', biz: r.biz }); }
        else if (r.timeLeft <= 0) lose();
      } else if (o.robbersLeft <= 0) { this.raid = null; this.defended++; ev.push({ type: 'raidWon', biz: r.biz }); }
      else if (d > RAID_ABANDON) lose();
    }
    return ev;
  }

  toJSON(): BusinessSave {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return {
      owned: this.owned.map((b) => ({ kind: b.kind, x: r2(b.x), z: r2(b.z), till: Math.floor(b.till), staff: b.staff, security: b.security, ads: b.ads, ...(b.supplyLow ? { supplyLow: true } : {}) })),
      earned: Math.floor(this.earned), defended: this.defended,
    };
  }

  /** Aus dem Spielstand (ungültige Einträge fallen weg, höchstens einer je Art). */
  static parse(raw: unknown): Business {
    const biz = new Business();
    if (!raw || typeof raw !== 'object') return biz;
    const o = raw as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
    if (Array.isArray(o.owned)) for (const e of o.owned) {
      if (!e || typeof e !== 'object') continue;
      const b = e as Record<string, unknown>;
      if (typeof b.kind !== 'string' || !isBizKind(b.kind) || biz.ownsKind(b.kind)) continue;
      if (typeof b.x !== 'number' || typeof b.z !== 'number' || !Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
      const kind = b.kind;
      const item: Biz = {
        kind, x: b.x, z: b.z, till: 0, supplyLow: b.supplyLow === true,
        staff: Math.floor(num(b.staff, 0, BIZ_UPGRADES.staff.max, 0)), security: Math.floor(num(b.security, 0, BIZ_UPGRADES.security.max, 0)), ads: Math.floor(num(b.ads, 0, BIZ_UPGRADES.ads.max, 0)),
      };
      item.till = Math.floor(num(b.till, 0, tillCap(item), 0));
      biz.owned.push(item);
    }
    biz.earned = Math.floor(num(o.earned, 0, 1e12, 0));
    biz.defended = Math.floor(num(o.defended, 0, 1e6, 0));
    return biz;
  }
}
