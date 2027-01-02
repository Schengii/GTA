import type * as THREE from 'three';
import { WEAPONS, type Loadout, type WeaponId } from '../combat/weapons';
import { OUTFITS, PROPERTIES, RENT_MAX_DAYS, UPGRADES, upgradesOf, buyUpgrade, collectRent, deposit, garageCapacity, parkVehicle, rentPerDay, stashOf, storeWeapon, takeVehicle, takeWeapon, upgradeCost, upgradeLevel, weaponCapacity, withdraw, type HomeState } from '../gameplay/home';
import { type OwnedVehicle } from '../gameplay/shops';
import { XP } from '../gameplay/level';
import { baseKey, decodeVehicle, encodeVehicle, isTuned } from '../gameplay/tuning';
import { VEHICLE_SPECS, type Vehicle } from '../vehicles/vehicle';
import { freeParkingSpot, type Blocked } from '../world/parking';
import type { PlayerStats } from '../gameplay/health';
import { money } from './html';

export type HomePage = 'main' | 'weapons' | 'garage' | 'wardrobe' | 'vault' | 'estates' | 'upgrades';
export const HOME_TITLES: Record<HomePage, string> = { main: 'Zuhause', weapons: 'Waffenlager', garage: 'Garage', wardrobe: 'Kleiderschrank', vault: 'Tresor', estates: 'Immobilien', upgrades: 'Ausbau & Aufwertung' };

export interface HomeItem { label: string; run: () => string | void }

/** Alles, was das Zuhause-Menü vom Spiel braucht (main.ts stellt es bereit). */
export interface HomeCtx {
  readonly home: HomeState;
  readonly stats: PlayerStats;
  readonly loadout: Loadout;
  /** Immobilie, in der der Spieler steht, und Mittelpunkt des Innenraums (= Position der Tür draußen). */
  readonly prop: string;
  readonly spot: { cx: number; cz: number } | null;
  /** Bonn: freier Platz am Straßenrand statt im Raster der Spielstadt */
  readonly stellplatz?: ((x: number, z: number) => { x: number; z: number; heading: number } | null) | null;
  /** Feste Hindernisse am Bordstein (Leitkegel, Poller) für den Ausparkplatz. */
  readonly blocked?: Blocked;
  /** Preisfaktor (Level-Rabatt) und erlaubte Zahl eigener Autos. */
  readonly priceFactor: number;
  readonly ownedCap: number;
  readonly owned: { key: OwnedVehicle; v: Vehicle }[];
  readonly vehicles: Vehicle[];
  readonly scene: THREE.Scene;
  setPage(p: HomePage): void;
  /** Schlafen: heilen, Zeit auf Morgen, speichern. */
  sleep(pid: string): string;
  /** Ein Fahrzeug verlässt die Welt (eingeparkt): Verweise darauf löschen. */
  forgetVehicle(v: Vehicle): void;
  addOwned(key: string, x: number, z: number, heading: number): unknown;
  gainXp(n: number): void;
  /** Das Gebäude draußen neu bauen (nach einer Aufstockung). */
  rebuildHouse(): void;
  setOutfit(i: number): void;
}

/** Einträge einer Seite des Zuhause-Menüs (höchstens neun, wegen der Zifferntasten). */
export function homeItems(page: HomePage, c: HomeCtx): HomeItem[] {
  const items: HomeItem[] = [];
  const { home, stats, loadout, owned, vehicles } = c;
  const W = (id: string) => WEAPONS[id as WeaponId].name;
  const pid = c.prop, st = stashOf(home, pid);
  if (page === 'main') {
    const rent = Math.floor(home.rent[pid] ?? 0);
    items.push({ label: 'Schlafen (heilen, speichern, bis zum Morgen)', run: () => c.sleep(pid) });
    if (rentPerDay(pid, home) > 0) items.push({ label: `Miete abholen (${money(rent)} von höchstens ${money(rentPerDay(pid, home) * RENT_MAX_DAYS)})`, run: () => collectRent(home, stats, pid).msg });
    items.push({ label: `Waffenlager (${st.weapons.length}/${weaponCapacity(pid, home)})`, run: () => { c.setPage('weapons'); } });
    items.push({ label: `Garage (${st.garage.length}/${garageCapacity(pid, home)})`, run: () => { c.setPage('garage'); } });
    items.push({ label: 'Kleiderschrank', run: () => { c.setPage('wardrobe'); } });
    items.push({ label: `Tresor (${money(st.vault)})`, run: () => { c.setPage('vault'); } });
    items.push({ label: 'Ausbau & Aufwertung', run: () => { c.setPage('upgrades'); } });
    items.push({ label: `Immobilien & Respawn (${home.properties.length}/${Object.keys(PROPERTIES).length})`, run: () => { c.setPage('estates'); } });
  } else if (page === 'weapons') {
    for (const id of loadout.owned) items.push({ label: `Einlagern: ${W(id)} (${loadout.total(id)})`, run: () => storeWeapon(home, pid, loadout, id).msg });
    st.weapons.forEach((w, i) => items.push({ label: `Mitnehmen: ${W(w.id)} (${w.ammo})`, run: () => takeWeapon(home, pid, loadout, i).msg }));
  } else if (page === 'garage') {
    for (const o of owned) if (!o.v.wrecked) items.push({ label: `Einparken: ${o.v.spec.name}`, run: () => {
      const r = parkVehicle(home, pid, encodeVehicle(o.key, o.v.tune));
      if (r.ok) { c.scene.remove(o.v.group); const k = vehicles.indexOf(o.v); if (k >= 0) vehicles.splice(k, 1); owned.splice(owned.indexOf(o), 1); c.forgetVehicle(o.v); }
      return r.msg;
    } });
    st.garage.forEach((key, i) => items.push({ label: `Ausparken: ${VEHICLE_SPECS[baseKey(key) as OwnedVehicle].name}${isTuned(decodeVehicle(key).tune) ? ' (getunt)' : ''}`, run: () => {
      if (!c.spot) return;
      const spot = c.stellplatz ? c.stellplatz(c.spot.cx, c.spot.cz) : freeParkingSpot(c.spot.cx, c.spot.cz, (x, z) => !vehicles.some((o) => Math.hypot(o.x - x, o.z - z) < 5.5), c.blocked);
      if (!spot || owned.filter((o) => !o.v.wrecked).length >= c.ownedCap) return `Kein Platz draußen (höchstens ${c.ownedCap} Fahrzeuge).`;
      const k = takeVehicle(home, pid, i);
      if (k) c.addOwned(k, spot.x, spot.z, spot.heading);
      return 'Fahrzeug steht vor der Tür.';
    } }));
  } else if (page === 'upgrades') {
    for (const k of upgradesOf(pid)) {
      const d = UPGRADES[k], lv = upgradeLevel(home, pid, k);
      items.push({ label: lv >= d.max ? `${d.name}: Stufe ${lv}/${d.max} (voll ausgebaut)` : `${d.name} Stufe ${lv + 1}/${d.max} · ${d.desc} · ${money(Math.round(upgradeCost(pid, k, lv) * c.priceFactor))}`, run: () => {
        const r = buyUpgrade(home, stats, pid, k, c.priceFactor);
        if (r.ok) c.gainXp(XP.upgrade * lv + XP.upgrade);
        if (r.ok && k === 'floors') c.rebuildHouse();
        return r.msg;
      } });
    }
    const todo = upgradesOf(pid).filter((k) => upgradeLevel(home, pid, k) < UPGRADES[k].max).sort((a, b) => upgradeCost(pid, a, upgradeLevel(home, pid, a)) - upgradeCost(pid, b, upgradeLevel(home, pid, b)))[0];
    items.push({ label: todo ? `Tipp: ${UPGRADES[todo].name} ist die günstigste Aufwertung (${money(Math.round(upgradeCost(pid, todo, upgradeLevel(home, pid, todo)) * c.priceFactor))})` : 'Alles voll ausgebaut. Mehr geht nicht.', run: () => 'Ausbau und Einrichtung erhöhen Wert, Miete und Lager.' });
  } else if (page === 'wardrobe') {
    OUTFITS.forEach((o, i) => items.push({ label: `${i === home.outfit ? '✓ ' : ''}${o.name}`, run: () => { c.setOutfit(i); return 'Umgezogen.'; } }));
  } else if (page === 'vault') {
    items.push({ label: 'Einzahlen 500 €', run: () => deposit(home, pid, stats, 500).msg });
    items.push({ label: 'Alles einzahlen', run: () => deposit(home, pid, stats, stats.money).msg });
    items.push({ label: 'Abheben 500 €', run: () => withdraw(home, pid, stats, 500).msg });
    items.push({ label: 'Alles abheben', run: () => withdraw(home, pid, stats, st.vault).msg });
  } else {
    const hier = (id: string) => !PROPERTIES[id].bonn === !PROPERTIES[pid].bonn; // die Liste hat neun Zeilen: zuerst, was in derselben Stadt liegt
    for (const id of [...home.properties].sort((a, b) => Number(hier(b)) - Number(hier(a)))) {
      const r = rentPerDay(id, home), w = Math.floor(home.rent[id] ?? 0);
      items.push({ label: `${id === home.respawn ? '✓ ' : ''}${PROPERTIES[id].name}${r > 0 ? ` · Miete ${money(r)}/Tag (wartet: ${money(w)})` : ''} – hier aufwachen`, run: () => { home.respawn = id; return `Respawn-Punkt: ${PROPERTIES[id].name}`; } });
    }
    for (const id of Object.keys(PROPERTIES)) if (hier(id) && !home.properties.includes(id)) items.push({ label: `Zu kaufen: ${PROPERTIES[id].name} (${money(PROPERTIES[id].price)}, Miete ${money(rentPerDay(id))}/Tag)`, run: () => (PROPERTIES[id].bonn ? 'Kaufen: an der Haustür mit dem grünen Schild.' : 'Kaufen: beim Immobilienmakler (gelb auf der Karte) oder an der Tür des Hauses.') });
  }
  return items.slice(0, 9);
}
