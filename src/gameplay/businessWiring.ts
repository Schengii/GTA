/**
 * Unternehmen im Spiel (Verdrahtung zu `business.ts`): Räuber am eigenen Laden (treffbar über `foes`, schießen zurück),
 * Markierung für Lieferfahrten, Menüposten im Laden und beim Makler, Punkte auf der Karte. Zustand über ein Env-Objekt.
 */
import { money } from '../ui/html';
import * as THREE from 'three';
import { BIZ_UPGRADES, BIZ_UPGRADE_KEYS, BUSINESSES, Business, RAID_REWARD, SUPPLY_BONUS, bizUpgradeCost, isBizKind, tillCap, type Biz, type BizKind } from './business';
import { createHuman, randomLook, type Human } from '../npc/human';
import { weaponMesh } from '../combat/models';
import type { MapDot } from '../ui/minimap';

/** Gegner ohne Polizeistatus (Räuber): Strahltest in `bulletWiring.trace`, Schaden über `hit`. */
export interface Foe { x: number; z: number; feetY: number; /** hockt hinter Deckung */ hockt?: boolean; hit(dmg: number): 'hit' | 'killed'; /** false: Unbeteiligter, die Zielhilfe sucht ihn nicht. */ threat?: boolean }

export interface BusinessEnv {
  scene: THREE.Scene;
  /** Zielmarker für Lieferungen (render/markerBeam.ts); ohne: leere Gruppe (Tests). */
  marker?: THREE.Object3D;
  player: () => { x: number; z: number };
  /** Nächster freie Platz neben (x, z): In Bonn liegt die Ladentür in jeder Richtung. */
  platz?: (x: number, z: number) => { x: number; z: number };
  groundHeight: (x: number, z: number) => number;
  stars: () => number;
  dead: () => boolean;
  /** Der Spieler ist draußen und treffbar (nicht im Laden, nicht im Gefängnis). */
  canBeShot: () => boolean;
  hurt: (n: number) => void;
  sparks: (x: number, y: number, z: number, n: number) => void;
  sfxShot: () => void;
  /** Passanten in der Nähe flüchten. */
  alarm: (x: number, z: number) => void;
  banner: (s: string) => void;
  earn: (n: number) => void;
  xp: (n: number) => void;
  rnd: () => number;
  /** Kartenziele dieses Bildes (werden jedes Bild neu gefüllt). */
  targets: MapDot[];
  /** Zielzeile oben, nur wenn gerade nichts anderes dort steht. */
  goalLine: (s: string) => void;
}

/** Ein Menüposten (Laden, Büro, Makler): Text und Aktion, die eine Meldung liefert. */
export interface BizMenuItem { label: string; run: () => string }

export const ROBBER_HP = 70, ROBBER_RANGE = 32, ROBBER_HIT = 0.35, ROBBER_DMG = 9;
/** Schüsse des Spielers am Laden während eines Überfalls gelten als Notwehr (keine Fahndung). */
export const SELF_DEFENSE_R = 90;

interface Robber { h: Human; x: number; z: number; hp: number; cd: number; downT: number }

const fmt = money;

export function createBusiness(env: BusinessEnv, biz = new Business()) {
  let robbers: Robber[] = [];
  const marker = env.marker ?? new THREE.Group();
  marker.visible = false;
  env.scene.add(marker);

  function spawnRobbers(b: Biz) {
    clearRobbers();
    for (const side of [-1, 1]) {
      const h = createHuman({ ...randomLook(), shirt: 0x1c1c1c, pants: 0x2a2a30 });
      h.hold(weaponMesh('pistol'));
      h.setAim(true);
      const { x, z } = env.platz?.(b.x + side * 2.2, b.z + 1.5) ?? { x: b.x + side * 2.2, z: b.z + 1.5 };
      h.group.position.set(x, env.groundHeight(x, z), z);
      env.scene.add(h.group);
      robbers.push({ h, x, z, hp: ROBBER_HP, cd: 1 + env.rnd(), downT: 0 });
    }
    env.alarm(b.x, b.z);
  }
  function clearRobbers() { for (const r of robbers) env.scene.remove(r.h.group); robbers = []; }
  const alive = () => robbers.filter((r) => r.hp > 0).length;

  function updateRobbers(dt: number) {
    const p = env.player();
    for (const r of robbers) {
      if (r.hp <= 0) { r.downT += dt; r.h.fall(Math.min(1, r.downT / 0.35)); r.h.animate(0, dt); continue; }
      r.h.group.rotation.y = Math.atan2(p.x - r.x, p.z - r.z);
      r.h.animate(0, dt);
      r.cd -= dt;
      const d = Math.hypot(p.x - r.x, p.z - r.z);
      if (r.cd <= 0 && d < ROBBER_RANGE && env.canBeShot()) {
        r.cd = 1.1 + env.rnd() * 0.6;
        env.sfxShot();
        env.sparks(r.x, env.groundHeight(r.x, r.z) + 1.35, r.z, 3);
        if (env.rnd() < ROBBER_HIT) env.hurt(ROBBER_DMG);
      }
    }
  }

  function update(dt: number) {
    const p = env.player();
    const ev = biz.update(dt, { px: p.x, pz: p.z, stars: env.stars(), rnd: env.rnd, robbersLeft: alive(), dead: env.dead() });
    for (const e of ev) {
      const name = 'type' in e && 'biz' in e ? BUSINESSES[e.biz.kind].name.toUpperCase() : '';
      switch (e.type) {
        case 'supply': env.banner(`LIEFERENGPASS: ${name} · WARE HOLEN`); break;
        case 'picked': env.banner('WARE GELADEN · ZUM LADEN BRINGEN'); break;
        case 'delivered': env.earn(SUPPLY_BONUS); env.xp(20); env.banner(`WARE GELIEFERT  +${fmt(SUPPLY_BONUS)}`); break;
        case 'raid': env.banner(`ÜBERFALL AUF DEINE ${name}! 90 SEKUNDEN`); break;
        case 'robbersAppear': spawnRobbers(e.biz); env.banner('RÄUBER AM LADEN · STELL SIE'); break;
        case 'raidWon': env.earn(RAID_REWARD); env.xp(60); env.banner(`ÜBERFALL ABGEWEHRT  +${fmt(RAID_REWARD)}`); break;
        case 'raidLost': clearRobbers(); env.banner(e.lost > 0 ? `KASSE GERAUBT  −${fmt(e.lost)}` : 'DIE RÄUBER SIND WEG'); break;
      }
    }
    if (robbers.length) {
      updateRobbers(dt);
      if (!biz.raid && robbers.every((r) => r.hp <= 0 && r.downT > 8)) clearRobbers(); // Liegende nach einer Weile weg
    }
    // Markierungen: Überfall vor Lieferung
    const r = biz.raid, j = biz.job;
    marker.visible = false;
    if (r) {
      env.targets.push({ x: r.biz.x, z: r.biz.z, color: '#ff3b30', label: 'Überfall' });
      env.goalLine(r.arrived ? `Überfall: Räuber stellen (${alive()} übrig)` : `Überfall auf deine ${BUSINESSES[r.biz.kind].name} · ${Math.round(Math.hypot(r.biz.x - p.x, r.biz.z - p.z))} m · ${Math.ceil(r.timeLeft)} s`);
    } else if (j) {
      const t = j.phase === 'pickup' ? j.pickup : j.biz;
      marker.visible = true;
      marker.position.set(t.x, env.groundHeight(t.x, t.z) + 0.2, t.z);
      env.targets.push({ x: t.x, z: t.z, color: '#4cff8a', label: j.phase === 'pickup' ? 'Ware abholen' : 'Ware liefern' });
      env.goalLine(`${j.phase === 'pickup' ? 'Ware abholen' : `Ware zur ${BUSINESSES[j.biz.kind].name} bringen`} · ${Math.round(Math.hypot(t.x - p.x, t.z - p.z))} m`);
    }
  }
  /** Lebende Räuber als Trefferziele. */
  function foes(): Foe[] {
    return robbers.filter((r) => r.hp > 0).map((r) => ({
      x: r.x, z: r.z, feetY: env.groundHeight(r.x, r.z),
      hit: (dmg: number) => { r.hp -= dmg; return r.hp <= 0 ? 'killed' : 'hit'; },
    }));
  }

  /** Notwehr: Überfall läuft, Spieler ist am Laden. */
  const selfDefense = (x: number, z: number) => !!biz.raid?.arrived && Math.hypot(biz.raid.biz.x - x, biz.raid.biz.z - z) < SELF_DEFENSE_R;

  /** Menüposten am Verkäufer bzw. Schreibtisch (Laden der Art `kind`, Tür bei x, z). */
  function shopItems(kind: string, x: number, z: number, money: () => number, pay: (n: number) => void): BizMenuItem[] {
    if (!isBizKind(kind)) return [];
    const def = BUSINESSES[kind], here = biz.at(x, z);
    if (!here) {
      if (biz.ownsKind(kind)) return [{ label: `Dir gehört schon eine ${def.name} (Kasse dort leeren)`, run: () => 'Je Art gehört dir höchstens ein Laden.' }];
      return [
        { label: `${def.name} kaufen · ${fmt(def.price)} (Umsatz ${fmt(def.perDay)} je Tag)`, run: () => biz.buy(kind, x, z, money(), pay).msg },
        { label: `Vorteil als Inhaber: ${def.perk}`, run: () => `${def.perk}. Die Kasse fasst 3 Tage Umsatz, Lieferengpässe und Überfälle kommen vor.` },
      ];
    }
    const items: BizMenuItem[] = [{
      label: `Kasse leeren (${fmt(here.till)} von ${fmt(tillCap(here))})`,
      run: () => { const n = biz.collect(here); if (n <= 0) return biz.raid?.biz === here ? 'Erst die Räuber!' : 'Die Kasse ist leer.'; env.earn(n); return `+${fmt(n)} aus der Kasse.`; },
    }];
    for (const u of BIZ_UPGRADE_KEYS) {
      const d = BIZ_UPGRADES[u], lv = here[u];
      items.push({
        label: lv >= d.max ? `${d.name}: Stufe ${lv}/${d.max} (voll)` : `${d.name} Stufe ${lv + 1}/${d.max} · ${d.desc} · ${fmt(bizUpgradeCost(kind, u, lv))}`,
        run: () => biz.upgrade(here, u, money(), pay).msg,
      });
    }
    if (here.supplyLow) items.push({ label: 'Lieferengpass: Ware holen (grüne Markierung)', run: () => 'Die Markierung zeigt den Abholort. Bis zur Lieferung halber Umsatz.' });
    return items;
  }

  /** Übersicht beim Makler: je Art Besitz und Kasse, Auswahl setzt eine Markierung zum Laden. */
  function overviewItems(mark: (x: number, z: number) => void): BizMenuItem[] {
    const out: BizMenuItem[] = [];
    for (const k of Object.keys(BUSINESSES) as BizKind[]) {
      const b = biz.owned.find((o) => o.kind === k), d = BUSINESSES[k];
      out.push(b
        ? { label: `${d.name}: Kasse ${fmt(b.till)}${b.supplyLow ? ' · Lieferengpass' : ''}`, run: () => { mark(b.x, b.z); return `Markierung zur ${d.name} gesetzt.`; } }
        : { label: `${d.name}: ${fmt(d.price)} · im Laden am Tresen kaufen`, run: () => `${d.perk}. Kaufen kannst du in jeder ${d.name}${k === 'office' ? ' (Büro, am Schreibtisch)' : ''}.` });
    }
    return out;
  }

  /** Eigene Läden auf Minikarte und großer Karte (volle Kasse blinkt). */
  function mapDots(flash: boolean): MapDot[] {
    return biz.owned.map((b) => ({ x: b.x, z: b.z, color: '#4cff8a', r: 5, ring: b.till >= tillCap(b) * 0.95 && flash ? '#ffffff' : '#1a7a3a', kind: 'owned' }));
  }

  return {
    biz, update, foes, selfDefense, shopItems, overviewItems, mapDots,
    owns: (k: BizKind) => biz.ownsKind(k),
    /** Für Tests: lebende Räuber. */
    get robbers() { return robbers; },
    reset() { clearRobbers(); biz.raid = null; },
  };
}
export type BusinessRun = ReturnType<typeof createBusiness>;
