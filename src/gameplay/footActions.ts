/** Zu Fuß: Ziele in Reichweite, Straßenaktionen, Türen, Fesseln, Überfall auf Passanten und Einsteigen (aus `main.ts` ausgelagert). */
import type * as THREE from 'three';
import type { ChunkManager } from '../world/chunkManager';
import type { Vehicle } from '../vehicles/vehicle';
import type { Aircraft } from '../vehicles/aircraft';
import type { TrainCar, TrainSystem, boardableCar } from '../trains/train';
import type { TramCar, TramSystem } from '../trains/tram';
import type { RingCar } from '../trains/ringTrain';
import type { Loadout } from '../combat/weapons';
import type { PoliceManager } from '../npc/police';
import type { PedestrianManager, Ped } from '../npc/pedestrians';
import type { Wanted } from './wanted';
import type { PlayerStats } from './health';
import type { HomePage } from '../ui/homeMenu';
import type { StreetEvents } from './streetEvents';
import type { BountyRun } from './bountyWiring';
import type { createStallRunner, createVanHeistRunner } from './holdupWiring';
import { PROPERTIES, buyProperty, type emptyHome } from './home';
import { SHOPS, WINTERMARKT, WOCHENMARKT, muggingLoot, type ShopKind } from './shops';
import { XP } from './level';
import { serviceDest } from '../world/rail';
import { JEWELVAN_SPEC, isCashVan } from '../traffic/trafficManager';
import { tooFarText } from './boarding';
import { money } from '../ui/html';

export const BUS_FARE = 3, TRAIN_FARE = 6, TRAM_FARE = 2;
const ROBBERY_COOLDOWN = 480;

type Boardable = Vehicle | TrainCar | TramCar | RingCar;
type Cine = { kind: 'fade'; done: () => void } | { kind: 'door'; tx: number; tz: number; face: number; done: () => void } | { kind: 'car'; veh: Vehicle; tx: number; tz: number; face: number; done: () => void };

export interface FootActionsEnv {
  city: ChunkManager;
  player(): THREE.Object3D;
  vehicles: Vehicle[];
  stats: PlayerStats;
  wanted: Wanted;
  police: PoliceManager;
  pedestrians: PedestrianManager;
  loadout: Loadout;
  progress: { muggings: number; playSeconds: number };
  keys: Set<string>;
  pressed: Set<string>;
  hintEl: { textContent: string | null };
  mouse: { dragging: boolean };
  sfx: { unlock(): void };
  banner(text: string): void;
  gainXp(n: number): void;
  aiming(): boolean;
  gunDown(): boolean;
  driving(): Vehicle | null;
  interior(): unknown;
  home(): ReturnType<typeof emptyHome>;
  trainList: readonly TrainSystem[];
  findTrainCar(): typeof boardableCar | null;
  trams(): Pick<TramSystem, 'boardable'> | null;
  /** Fahrkarten (`fahrkartenWiring.ts`): gültige Karte, Einsteigen mit oder ohne neuen Fahrschein */
  fahrkarten?(): { gilt(): 'abo' | 'einzel' | null; einsteigen(gekauft: boolean): void } | null;
  ringPrompt(x: number, z: number): { hint: string; car: RingCar | null } | null;
  nearestVehicle(): Vehicle | null;
  nearestAircraft(): Aircraft | null;
  nearestBus(): Vehicle | null;
  boardTargets(): { close?: Vehicle | null; closeD: number };
  /** Letzte „zu weit weg“-Meldung (Text und Restzeit), gehört dem Hauptmodul. */
  farHint(): { text: string; t: number };
  setFarHint(h: { text: string; t: number }): void;
  setRiding(r: Boardable): void;
  setFlying(a: Aircraft): void;
  boardVehicle(v: Vehicle): void;
  startCine(c: Cine): void;
  enterShop(kind: ShopKind, x: number, z: number, prop?: string, name?: string): void;
  doorFor(kind: ShopKind, prop?: string): string;
  /** Nachts verschlossene Tür: Schloss knacken oder eintreten (`burglaryWiring.ts`). */
  burglary(): { door(d: { kind: ShopKind; x: number; z: number; prop?: string }): void } | null;
  /** Menü eines Ladens, Bank oder Marktstands (setzt Seite und Meldung zurück). */
  shopMenu(): ShopKind | null;
  openMenu(kind: ShopKind | null): void;
  resetMenu(): void;
  saveGame(): void;
  vans(): ReturnType<typeof createVanHeistRunner> | null;
  stalls(): ReturnType<typeof createStallRunner> | null;
  bountyRun(): BountyRun | null;
  streetRun(): StreetEvents | null;
  robbedShops(): Map<string, number>;
}
export type { HomePage };

export function createFootActions(env: FootActionsEnv) {
  const { city, keys, pressed, hintEl, stats, wanted, police, pedestrians, loadout, progress } = env;

  /** Was in Reichweite ist (Fahrzeug, Flugzeug, Bus, Zug, Tür) und der passende Hinweis. */
  function targets() {
    const p = env.player().position;
    const near = env.nearestVehicle();
    const plane = !near ? env.nearestAircraft() : null;
    const bus = env.nearestBus();
    const findCar = env.findTrainCar();
    const trainCar = !bus ? findCar?.(env.trainList, p.x, p.z) ?? null : null;
    const tramCar = !bus && !trainCar ? env.trams()?.boardable(p.x, p.z) ?? null : null;
    const door = city.shopNear(p.x, p.z, 1.6, p.y);
    const forSale = door && door.kind === 'home' && door.prop && !env.home().properties.includes(door.prop) ? PROPERTIES[door.prop] : null;
    hintEl.textContent = door ? (forSale ? `E: ${forSale.name} kaufen (${money(forSale.price)})` : door.kind === 'home' ? `E: ${PROPERTIES[door.prop ?? 'home']?.name ?? 'Zuhause'} betreten` : `E: ${door.name ?? SHOPS[door.kind].name} betreten`) : near ? `F: ${near.spec.name} einsteigen${bus === near ? ` · B: mitfahren (${money(BUS_FARE)})` : ''}` : bus ? `B: im Bus mitfahren (${money(BUS_FARE)})` : trainCar ? `B: mit dem Zug fahren (${TRAIN_FARE}) · ${env.trainList[trainCar.track].service.code} → ${serviceDest(env.trainList[trainCar.track].service, env.trainList[trainCar.track].dir)}` : tramCar ? `B: mit ${tramCar.tram.label ? `der ${tramCar.tram.label}` : 'der Straßenbahn'} fahren (${money(tramCar.tram.regio ? TRAIN_FARE : TRAM_FARE)})` : '';
    const ringStop = !door && !near && !bus && !trainCar && !tramCar ? env.ringPrompt(p.x, p.z) : null;
    if (ringStop) hintEl.textContent = ringStop.hint;
    if (!door && env.fahrkarten?.() && (bus || trainCar || tramCar || ringStop?.car)) hintEl.textContent += env.fahrkarten()!.gilt() ? ' · deine Fahrkarte gilt' : ' · Umschalt+B: ohne Fahrschein';
    if (env.farHint().t > 0 && !near && !door) hintEl.textContent = env.farHint().text;
    return { near, plane, bus, trainCar, tramCar, ringCar: ringStop?.car ?? null, door, forSale };
  }
  type Targets = ReturnType<typeof targets>;

  /** Geldautomat, Marktstand (kaufen, ausrauben) und Geld-/Schmucktransporter. */
  function streetActions(door: Targets['door']) {
    const p = env.player().position, px0 = p.x, pz0 = p.z, interior = env.interior(), vans = env.vans(), stalls = env.stalls(), bountyRun = env.bountyRun(), streetRun = env.streetRun();
    const menu = env.shopMenu();
    if (!door && !interior && !menu && bountyRun?.near(px0, pz0)) {
      hintEl.textContent = 'E: Kopfgeldbüro betreten';
      const at = bountyRun.entrance;
      if (at && pressed.has('KeyE')) { keys.clear(); env.startCine({ kind: 'fade', done: () => env.enterShop('bounty', at.x, at.z) }); }
    }
    if (!door && !interior && !menu && streetRun?.hint) hintEl.textContent = streetRun.hint;
    if (menu === 'bank' && !interior && !city.atmNear(px0, pz0, 3.5)) env.openMenu(null);
    const atm = !door && !interior && !env.shopMenu() ? city.atmNear(px0, pz0, 2.4) : null;
    if (atm) {
      hintEl.textContent = 'E: Geldautomat';
      if (pressed.has('KeyE')) { keys.clear(); env.openMenu('bank'); env.resetMenu(); }
    }
    const stall = !door && !atm && !interior && !env.shopMenu() && !vans?.heist?.active ? city.stallNear(px0, pz0, 2.8) : null;
    if (env.shopMenu() === 'market' && (interior || !city.stallNear(px0, pz0, 4.2))) env.openMenu(null); // vom Stand weggegangen
    if (stalls?.holdup.active) {
      hintEl.textContent = stalls.holdup.phase === 'threat' ? 'Händler: Hände hoch …' : `Kasse wird geleert … ${Math.round(stalls.holdup.progress * 100)} %  (nicht wegbewegen)`;
    } else if (stalls && stall && env.gunDown() && stalls.holdup.phase === 'idle') {
      const k = `stall ${Math.round(stall.x)},${Math.round(stall.z)}`, lr = env.robbedShops().get(k), empty = lr !== undefined && progress.playSeconds - lr < ROBBERY_COOLDOWN;
      hintEl.textContent = empty ? 'Die Kasse ist leer' : 'E: Stand ausrauben';
      if (!empty && pressed.has('KeyE')) { if (stalls.startRob(stall)) env.sfx.unlock(); }
    } else if (stall) {
      hintEl.textContent = stall.winter ? 'E: Weihnachtsmarkt (Essen und Punsch)' : 'E: Marktstand (Obst und Gemüse)';
      if (pressed.has('KeyE')) { keys.clear(); Object.assign(SHOPS.market, stall.winter ? WINTERMARKT : WOCHENMARKT); env.openMenu('market'); env.resetMenu(); }
    }
    const van = vans && !door && !atm && !interior ? env.vehicles.find((v) => isCashVan(v.spec) && !v.wrecked && v.speed < 1.5 && !vans.robbed.has(v) && !vans.heist && Math.hypot(v.x - px0, v.z - pz0) < 4.5 && (v.hp < 60 || env.gunDown())) : undefined;
    if (vans?.heist?.active && vans.van) {
      hintEl.textContent = vans.heist.phase === 'surrender' ? 'Besatzung steigt aus …' : vans.nearRear(vans.van, px0, pz0) ? `Heck wird aufgebrochen … ${Math.round(vans.heist.progress * 100)} %` : 'Zum Heck des Transporters gehen';
    } else if (van) {
      hintEl.textContent = van.spec === JEWELVAN_SPEC ? 'E: Schmucktransporter überfallen' : 'E: Geldtransporter überfallen';
      if (pressed.has('KeyE')) { vans?.start(van); env.sfx.unlock(); }
    }
  }

  /** Tür (betreten, Haus kaufen) und niedergeschlagene Beamte fesseln. */
  function doorAndCuff(door: Targets['door'], forSale: Targets['forSale']) {
    const p = env.player().position;
    if (door && pressed.has('KeyE')) {
      if (forSale) { const r = buyProperty(env.home(), stats, door.prop!); env.banner(r.msg.toUpperCase()); env.saveGame(); }
      else if (env.doorFor(door.kind, door.prop) !== 'open' && env.doorFor(door.kind, door.prop) !== 'hide') env.enterShop(door.kind, door.x, door.z, door.prop, door.name); // verschlossen: nur Hinweis
      else env.startCine({ kind: 'door', tx: door.x, tz: door.z, face: Math.atan2(door.x - p.x, door.z - p.z), done: () => env.enterShop(door.kind, door.x, door.z, door.prop, door.name) });
    }
    const cop = !door && !env.driving() ? police.cuffable(p.x, p.z) : null; // Niedergeschlagenen Polizisten oder Soldaten fesseln und ausnehmen
    if (cop) {
      hintEl.textContent = cop.army || cop.soldier ? 'E: Soldaten fesseln und ausnehmen' : 'E: Polizisten fesseln und ausnehmen';
      if (pressed.has('KeyE')) { const loot = police.cuff(cop); if (loot > 0) { stats.earn(loot); wanted.atLeast(8); env.banner(`FESTGENOMMEN & AUSGENOMMEN  +${money(loot)}`); env.sfx.unlock(); } }
    }
  }

  /** Überfall auf Passanten: Schusswaffe gezückt und gezielt (G), Passant in Reichweite und im Blickfeld. */
  function mugging(door: Targets['door']) {
    const pl = env.player(), p = pl.position;
    if (env.aiming() && !door && loadout.current === 'grenade' && pedestrians.peds.some((q) => q.state === 'walk' && !q.robbed && Math.hypot(q.x - p.x, q.z - p.z) < 6)) hintEl.textContent = 'Für einen Überfall eine Schusswaffe wählen (1-4)';
    if (env.aiming() && loadout.current !== 'grenade' && !door) {
      const fx = Math.sin(pl.rotation.y), fz = Math.cos(pl.rotation.y);
      let target: Ped | null = null, bd = 6.5;
      for (const q of pedestrians.peds) {
        if (q.state !== 'walk' || q.robbed || q.angry) continue;
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
        if (d < bd && d > 0.3 && (dx * fx + dz * fz) / d > 0.6) { bd = d; target = q; }
      }
      if (target) {
        hintEl.textContent = 'E: Passanten überfallen';
        if (pressed.has('KeyE') && pedestrians.rob(target)) {
          const loot = muggingLoot(Math.random());
          stats.earn(loot); progress.muggings++; env.gainXp(XP.mugging);
          if (wanted.offense(1.3, { x: target.x, z: target.z, r: 30 }) === 'police') wanted.atLeast(3);
          env.banner(`ÜBERFALL  +${money(loot)}`);
          env.sfx.unlock();
        }
      }
    }
  }

  /** Einsteigen: Bus, Zug, Flugzeug, Fahrzeug. */
  function board({ near, plane, bus, trainCar, tramCar, ringCar, door }: Targets) {
    const ride = (r: Boardable, fare: number, ticket: string, msg: string) => {
      const karten = env.fahrkarten?.() ?? null, gilt = karten?.gilt() ?? null, ohne = !!karten && !gilt && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
      if (gilt || ohne) { fare = 0; msg = ohne ? 'OHNE FAHRSCHEIN EINGESTIEGEN' : gilt === 'abo' ? 'DEUTSCHLANDTICKET GILT' : 'FAHRSCHEIN GILT NOCH'; }
      if (stats.money < fare) { env.banner(`${ticket} ${fare} € – ZU WENIG GELD`); return false; }
      if (fare) stats.earn(-fare); karten?.einsteigen(fare > 0); env.banner(msg); env.setRiding(r); env.player().visible = false; env.mouse.dragging = false; return true;
    };
    if (ringCar && pressed.has('KeyB') && ride(ringCar, TRAIN_FARE, 'FAHRKARTE', `FAHRKARTE -${TRAIN_FARE} €`)) return;
    if (bus && pressed.has('KeyB') && ride(bus, BUS_FARE, 'FAHRSCHEIN', `FAHRSCHEIN -${BUS_FARE} €`)) return;
    if (trainCar && pressed.has('KeyB') && ride(trainCar, TRAIN_FARE, 'FAHRKARTE', `FAHRKARTE -${TRAIN_FARE} €`)) return;
    if (tramCar && pressed.has('KeyB') && ride(tramCar, tramCar.tram.regio ? TRAIN_FARE : TRAM_FARE, 'FAHRSCHEIN', tramCar.tram.label ? tramCar.tram.label.toUpperCase() : `STRASSENBAHN -${TRAM_FARE} €`)) return;
    if (plane && !door) hintEl.textContent = `F: ${plane.name} einsteigen`;
    if (plane && pressed.has('KeyF') && !door) { env.setFlying(plane); env.player().visible = false; env.mouse.dragging = false; env.banner(plane.name.toUpperCase()); return; }
    if (!near && !plane && !door && pressed.has('KeyF')) { // F ins Leere: sagen, welcher Wagen gemeint und wie weit er weg ist
      const t = env.boardTargets();
      if (t.close) env.setFarHint({ text: tooFarText(t.close, t.closeD), t: 2.5 });
    }
    if (near && pressed.has('KeyF')) {
      const { x: ex, z: ez } = near.doorPoint(1); // an der Fahrertür (Lieferwagen und Lkw: weit vorn), Seite, auf der man auch aussteigt
      env.startCine({ kind: 'car', veh: near, tx: ex, tz: ez, face: Math.atan2(near.x - ex, near.z - ez), done: () => env.boardVehicle(near) });
    }
  }

  /** Alles zu Fuß draußen Auslösbare nach der Bewegung. */
  function update() {
    const at = targets(), thief = env.burglary();
    if (at.door && thief && env.doorFor(at.door.kind, at.door.prop) === 'closed') { thief.door(at.door); return; }
    streetActions(at.door);
    doorAndCuff(at.door, at.forSale);
    mugging(at.door);
    board(at);
  }
  return { update };
}
