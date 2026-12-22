import type { HairChoice } from '../gameplay/barber';
import { OUTFITS } from '../gameplay/home';
import { visit } from '../gameplay/wellness';
import type { ProgressData } from '../gameplay/progress';
import type { ShopCtx, BuyResult, OwnedVehicle, ShopKind } from '../gameplay/shops';
import { BASE_BUY_SPOTS } from '../world/military';
import type { PlayerStats } from '../gameplay/health';
import type { Loadout } from '../combat/weapons';
import type { Gear } from '../gameplay/gear';
import type { Wanted } from '../gameplay/wanted';
import { STAR_THRESHOLDS } from '../gameplay/wanted';
import { FLEET, type FleetKind } from '../gameplay/fleet';
import { XP, fleetCapFor, levelOf, ownedCapFor, priceFactor } from '../gameplay/level';
import { TUNES, TUNE_MAX, tuneCost } from '../gameplay/tuning';
import { buyProperty } from '../gameplay/home';
import { freeParkingSpot, type Blocked } from '../world/parking';
import { PIER_X, PIER_Z, TUNNEL_X, TUNNEL_Z } from '../world/terrain';
import type { Vehicle } from '../vehicles/vehicle';
import type { Aircraft } from '../vehicles/aircraft';
import type { PoliceManager } from '../npc/police';
import type { Weather } from '../render/weather';
import { money } from './html';

/** Was Kauf und Dienstleistungen im Laden vom Spiel brauchen; main.ts reicht seinen Zustand über Funktionen durch. */
export interface ShopEnv {
  /** Feste Hindernisse am Bordstein (Leitkegel, Poller) für den Lieferplatz. */
  blocked?: Blocked;
  stats: PlayerStats;
  loadout: Loadout;
  gear?: Gear;
  wanted: Wanted;
  police: PoliceManager;
  weather: Weather;
  home: Parameters<typeof buyProperty>[0];
  vehicles: Vehicle[];
  aircraft: Aircraft[];
  fleet: { kind: FleetKind; plane?: Aircraft; boat?: Vehicle }[];
  owned: { key: OwnedVehicle; v: Vehicle }[];
  xp: () => number;
  lastDriven: () => Vehicle | null;
  flying: () => Aircraft | null;
  interior: () => { cx: number; cz: number; kind?: ShopKind } | null;
  bankAction: (index: number) => BuyResult;
  payFuelDebt: () => BuyResult;
  /** Inhaber-Vorteile: gratis Artikel, Faktor auf Tuning-Preise. */
  free?: (kind: ShopKind, index: number) => boolean;
  /** Preisfaktor für Waffen und Munition (Folge der Geschichte). */
  gunFactor?: () => number;
  tipPackage?: () => boolean;
  tuneFactor?: () => number;
  setTimeOfDay: (t: number) => void;
  /** Modehaus: Kleidung wechseln. */
  dress: (outfit: number) => void;
  /** Friseur: neue Wahl übernehmen. */
  restyle: (next: HairChoice) => void;
  save: () => void;
  /** Kanister in die Tasche (false, wenn voll). */
  addCanister: () => boolean;
  addOwned: (key: OwnedVehicle, x: number, z: number, heading: number) => unknown;
  addFleet: (kind: FleetKind) => void;
  gainXp: (n: number) => void;
  progress: () => ProgressData;
  /** Spieler an einen Ort setzen (verlässt vorher den Laden). */
  teleport: (x: number, z: number) => void;
}

/** Baut den Kaufkontext (siehe `buy` in gameplay/shops.ts) aus dem Spielzustand. */
export function createShopCtx(env: ShopEnv): ShopCtx {
  const level = () => levelOf(env.xp());
  return {
    stats: env.stats,
    wantedStars: env.wanted.stars,
    priceFactor: priceFactor(level()) * (env.interior()?.kind === 'gun' ? env.gunFactor?.() ?? 1 : 1),
    tipPackage: env.tipPackage,
    free: env.free,
    ownedCap: ownedCapFor(level()),
    hair: env.home.hair, capped: OUTFITS[env.home.outfit]?.hairStyle === 3, restyle: env.restyle,
    dress: (i) => { if (env.home.outfit === i) return false; env.dress(i); return true; },
    repair: () => { const v = env.lastDriven(); return !v ? 'none' : v.wrecked ? 'wrecked' : v.hp >= 100 && !v.scarred ? 'full' : (v.repair(), 'ok'); },
    loadout: env.loadout,
    gear: env.gear,
    bank: env.bankAction,
    payFuel: env.payFuelDebt,
    hotelSleep: (suite) => {
      env.stats.health = env.stats.maxHealth;
      if (suite) env.stats.addArmor(50);
      env.setTimeOfDay(0.3); env.save();
      return suite ? 'Suite bezogen: ausgeschlafen, Weste angelegt. Spielstand gespeichert.' : 'Gut geschlafen. Spielstand gespeichert.';
    },
    addCanister: env.addCanister,
    deliver: (key) => {
      const it = env.interior();
      if (!it) return false;
      const spot = freeParkingSpot(it.cx, it.cz, (x, z) => !env.vehicles.some((o) => Math.hypot(o.x - x, o.z - z) < 5.5), env.blocked);
      return !!spot && !!env.addOwned(key, spot.x, spot.z, spot.heading);
    },
    deliverTank: (key = 'tank') => {
      const s = BASE_BUY_SPOTS.find((p) => !env.vehicles.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 6));
      return !!s && !!env.addOwned(key, s.x, s.z, s.heading);
    },
    lowerWanted: (n) => {
      if (env.wanted.stars <= 0) return false;
      const left = n === 'all' ? 0 : Math.max(0, env.wanted.stars - n);
      env.wanted.heat = left > 0 ? STAR_THRESHOLDS[left - 1] : 0;
      if (left === 0) env.police.clear();
      return true;
    },
    clearSky: () => env.weather.clear(),
    setDayTime: (t) => env.setTimeOfDay(t),
    resetAircraft: () => {
      let n = 0;
      const flying = env.flying();
      for (const a of env.aircraft) if (a !== flying && (a.crashed || (!env.fleet.some((f) => f.plane === a) && (Math.hypot(a.x - a.home.x, a.z - a.home.z) > 3 || a.y > a.home.y + 1)))) { a.reset(); n++; }
      return n;
    },
    buyFleet: (fk) => {
      const def = FLEET[fk];
      const cap = fleetCapFor(level()), price = Math.round(def.price * priceFactor(level()));
      if (env.fleet.length >= cap) return { ok: false, msg: `Dein Fuhrpark ist voll (höchstens ${cap} Fahrzeuge, mehr ab Level 15 und 25).` };
      if (env.stats.money < price) return { ok: false, msg: `Zu teuer: ${money(price)} nötig.` };
      env.stats.money -= price;
      env.addFleet(fk);
      env.gainXp(XP.fleet);
      env.save();
      return { ok: true, msg: fk === 'boat' || fk === 'pboat' ? `${def.name} gekauft: liegt am Pier (Südstrand).` : `${def.name} gekauft: steht auf dem Rollfeld nördlich vom Vorfeld.` };
    },
    visit: (kind, price) => visit(kind, price, { progress: env.progress(), stats: env.stats, gainXp: env.gainXp, save: env.save }),
    buyEstate: (id) => { const r = buyProperty(env.home, env.stats, id); if (r.ok) { env.gainXp(XP.property); env.save(); } return r; },
    travel: (dest) => {
      const spots = { city: { x: 12, z: 62 }, beach: { x: PIER_X - 30, z: PIER_Z - 30 }, north: { x: TUNNEL_X + 8, z: TUNNEL_Z + 150 } } as const;
      const d = spots[dest];
      env.teleport(d.x, d.z);
    },
    tune: (tk) => {
      const lastDriven = env.lastDriven();
      const o = lastDriven ? env.owned.find((e) => e.v === lastDriven) : undefined;
      if (!o) return { ok: false, msg: 'Getunt werden nur eigene Fahrzeuge (zuletzt gefahren).' };
      if (o.v.wrecked) return { ok: false, msg: 'Totalschaden. Da hilft kein Tuning.' };
      const lv = o.v.tune[tk];
      if (lv >= TUNE_MAX) return { ok: false, msg: `${TUNES[tk].name} ist schon voll ausgebaut.` };
      const cost = Math.round(tuneCost(tk, lv) * priceFactor(level()) * (env.tuneFactor?.() ?? 1));
      if (env.stats.money < cost) return { ok: false, msg: `Zu teuer: ${money(cost)} nötig.` };
      env.stats.money -= cost;
      o.v.setTune({ ...o.v.tune, [tk]: lv + 1 });
      env.gainXp(XP.tune);
      return { ok: true, msg: `${TUNES[tk].name} Stufe ${lv + 1} eingebaut (${TUNES[tk].desc}).` };
    },
    recolor: () => { const v = env.lastDriven(); if (!v) return false; const cs = [0xc9302c, 0x2f6fb5, 0x2f8f4f, 0xe0b020, 0x6a3fa0, 0x202020, 0xe8e8e8].filter((c) => c !== v.paint); v.recolor(cs[Math.floor(Math.random() * cs.length)]); v.replate(); return true; },
  };
}
