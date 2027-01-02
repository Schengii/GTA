/** Geschosse gegen Welt, Fahrzeuge und Menschen: Strahltest, Trefferwirkung, Zielhilfe, Hörweite von Schüssen (aus main.ts ausgelagert). */
import type * as THREE from 'three';
import type { Bullet, Bullets } from './bullets';
import { blastDamage } from './grenades';
import type { Mark } from '../gameplay/airMissionWiring';
import { HUMAN, aimAt, humanZone, pickAimTarget, pickCrosshairTarget, CROSSHAIR_CONE, rayAabb, rayCylinder, rayObb, vehicleTop, type AimCandidate, type Ray, type Zone } from './hitbox';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager, RayHit } from '../world/chunkManager';
import { QUIET_COP, QUIET_PED } from './mods';
import { groundHeight } from '../world/city';
import { biomeAt } from '../world/terrain';
import type { PedestrianManager, Ped } from '../npc/pedestrians';
import { OFFICER_DAMAGE, ARMY_HELI_DAMAGE, type PoliceManager, type Officer } from '../npc/police';
import { HOCKE } from '../npc/gelaende';
import { HELI_DAMAGE } from '../npc/heliRules';
import type { Particles } from '../render/particles';
import type { Sfx } from '../audio/sfx';
import { STAR_THRESHOLDS, type Wanted, COP_KILL_HEAT, SHOT_HEAT_MAX } from '../gameplay/wanted';
import type { PlayerStats } from '../gameplay/health';
import type { Foe } from '../gameplay/businessWiring';
import { AIR_BLAST, AIR_BLAST_R, type AirTarget } from './airTarget';

/** So nah (m) am Schützen trifft sein Geschoss keinen Beamten (er selbst). */
const SHOOTER_SKIP = 0.8;
export type Hit = { t: number } & (
  | { kind: 'world' | 'ground'; wall?: RayHit['wall'] }
  | { kind: 'vehicle'; v: Vehicle }
  | { kind: 'ped'; p: Ped; zone: Zone }
  | { kind: 'officer'; o: Officer; zone: Zone }
  | { kind: 'foe'; f: Foe; zone: Zone }
  | { kind: 'mark'; m: Mark }
  | { kind: 'player'; zone: Zone }
  | { kind: 'camera'; id: string }
  | { kind: 'air'; a: AirTarget }
);

/** Kopftreffer zählen dreifach. */
export const HEAD_MULT = 3;
/** Halbe Kantenlänge des Treffer-Würfels um ein Kameragehäuse (m). */
export const CAM_HIT = 0.3;

export interface BulletEnv {
  bullets: Bullets;
  city: ChunkManager;
  vehicles: Vehicle[];
  pedestrians: PedestrianManager;
  police: PoliceManager;
  particles: Particles;
  sfx: Sfx;
  wanted: Wanted;
  stats: PlayerStats;
  player: () => THREE.Object3D;
  /** Einschlag einer Kugel in Welt, Boden oder Fahrzeug (Tankstelle entzünden). */
  shotAt?: (x: number, y: number, z: number, byPlayer: boolean) => void;
  /** Einschussloch in Wand (`wall`) oder Boden. */
  impact?: (x: number, y: number, z: number, wall: RayHit['wall'], floor: boolean, damage: number) => void;
  driving: () => Vehicle | null;
  indoors: () => boolean;
  /** Trefferhöhe des Spielers (geduckt kleiner). */
  playerHeight: () => number;
  /** Story-Fahrzeuge nehmen keinen Schaden durch Schüsse des Spielers. */
  isStoryVehicle: (v: Vehicle) => boolean;
  damageVehicle: (v: Vehicle, amount: number) => void;
  hitMarker: (kill: boolean) => void;
  /** Spieler getroffen: roter Rand für `t` Sekunden. */
  hurtFlash: (t: number) => void;
  /** Kamerabeben (Stärke). */
  shake: (amount: number) => void;
  onKill: (kind: 'ped' | 'cop', x: number, z: number) => void;
  /** Gehäuse der intakten Überwachungskameras in der Nähe (Mitte in Weltkoordinaten); fehlt: keine. */
  /** Schadensfaktor durch Deckung (gepanzertes Flugzeug), 1 = ungeschützt. */
  cover?: (b: Bullet) => number;
  cameraHeads?: () => readonly { id: string; x: number; y: number; z: number }[];
  /** Kamera zerschossen. */
  onCameraHit?: (id: string, x: number, y: number, z: number) => void;
  /** Gegner ohne Polizeistatus (Räuber am eigenen Laden): treffbar, Treffer ohne Fahndung. */
  foes?: () => readonly Foe[];
  /** Explosion bei (x, z): für Anlagen, die kein Fahrzeug und keine Figur sind. */
  onBlast?: (x: number, z: number) => void;
  /** Zielscheiben (Flugzeug-Einsätze): nur für Geschosse und Explosionen des Spielers. */
  marks?: () => readonly Mark[];
  /** Abschießbare Flieger (Hubschrauber, Verkehrsflugzeuge): nur für Geschosse und Explosionen des Spielers. */
  air?: () => readonly AirTarget[];
  /** Explosion an einem Einsatzziel des Militärs: keine Fahndung. */
  sanctioned?: (x: number, z: number) => boolean;
}

export function createBulletHits(env: BulletEnv) {
  const { city, vehicles, pedestrians, police, particles, wanted, stats } = env;

  /** Strahltest eines Geschosses gegen Welt, Fahrzeuge, Passanten, Polizisten und (bei Feindfeuer) den Spieler. */
  function trace(b: Bullet, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): Hit | null {
    const r: Ray = { ox, oy, oz, dx, dy, dz };
    let best: Hit | null = null;
    const take = (h: Hit) => { if (!best || h.t < best.t) best = h; };
    const w = city.rayHit(r, len);
    if (w) take({ t: w.t, kind: 'world', wall: w.wall });
    if (dy < 0) { const t = (0.1 - oy) / dy; if (t >= 0 && t <= len) take({ t, kind: 'ground' }); }
    const limit = () => (best ? (best as Hit).t : len);
    const own = b.owner === 'player' ? env.driving() : null; // aus dem Auto: die eigene Karosserie nie treffen
    for (const v of vehicles) {
      if (v === own || Math.hypot(v.x - ox, v.z - oz) > len + v.spec.length) continue;
      const base = v.group.position.y; // im Umland liegt das Gelände höher als die Stadt
      const t = rayObb(r, v.x, v.z, v.heading, v.spec.width / 2, v.spec.length / 2, base + 0.1, base + vehicleTop(v.spec), limit());
      if (t !== null) take({ t, kind: 'vehicle', v });
    }
    const human = (x: number, z: number, feetY: number, height: number = HUMAN.height) => {
      const t = rayCylinder(r, x, z, HUMAN.radius, feetY, feetY + height, limit());
      return t === null ? null : { t, zone: humanZone(oy + dy * t - feetY) };
    };
    for (const p of pedestrians.peds) {
      if (p.state !== 'walk' || Math.hypot(p.x - ox, p.z - oz) > len + 1) continue;
      const h = human(p.x, p.z, groundHeight(p.x, p.z));
      if (h) take({ ...h, kind: 'ped', p });
    }
    if (b.owner === 'player') for (const m of env.marks?.() ?? []) {
      if (Math.hypot(m.x - ox, m.z - oz) > len + m.r) continue;
      const t = rayCylinder(r, m.x, m.z, m.r, m.y0, m.y1, limit());
      if (t !== null) take({ t, kind: 'mark', m });
    }
    if (b.owner === 'player') for (const a of env.air?.() ?? []) {
      if (a.down || Math.hypot(a.x - ox, a.z - oz) > len + a.r) continue;
      const t = rayCylinder(r, a.x, a.z, a.r, a.y - a.h, a.y + a.h, limit());
      if (t !== null) take({ t, kind: 'air', a });
    }
    if (b.owner === 'player' && env.cameraHeads) for (const c of env.cameraHeads()) { // Kameragehäuse (Würfel um die Mitte)
      if (Math.hypot(c.x - ox, c.z - oz) > len + 1) continue;
      const t = rayAabb(r, c.x - CAM_HIT, c.y - CAM_HIT, c.z - CAM_HIT, c.x + CAM_HIT, c.y + CAM_HIT, c.z + CAM_HIT, limit());
      if (t !== null) take({ t, kind: 'camera', id: c.id });
    }
    if (b.owner === 'player') {
      for (const o of police.officers) {
        if (o.state !== 'run' || Math.hypot(o.x - ox, o.z - oz) > len + 1) continue;
        const h = human(o.x, o.z, o.taktik?.y ?? groundHeight(o.x, o.z), o.taktik?.hockt ? HOCKE : undefined);
        if (h) take({ ...h, kind: 'officer', o });
      }
      for (const f of env.foes?.() ?? []) {
        if (Math.hypot(f.x - ox, f.z - oz) > len + 1) continue;
        const h = human(f.x, f.z, f.feetY, f.hockt ? HOCKE : undefined);
        if (h) take({ ...h, kind: 'foe', f });
      }
    } else {
      for (const o of police.officers) { // Querschläger der Kollegen
        if (o.state !== 'run' || Math.hypot(o.x - ox, o.z - oz) > len + 1 || (b.from && Math.hypot(o.x - b.from.x, o.z - b.from.z) < SHOOTER_SKIP)) continue;
        const h = human(o.x, o.z, o.taktik?.y ?? groundHeight(o.x, o.z), o.taktik?.hockt ? HOCKE : undefined);
        if (h) take({ ...h, kind: 'officer', o });
      }
    }
    if (b.owner === 'enemy' && !env.driving() && !env.indoors()) {
      const pp = env.player().position;
      const h = human(pp.x, pp.z, pp.y, env.playerHeight());
      if (h) take({ ...h, kind: 'player' });
    }
    return best;
  }

  function blood(x: number, y: number, z: number) {
    for (let i = 0; i < 4; i++) particles.emit(x, y, z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0xb01818, 0.12, 0.5, 0, 0.9);
  }

  /** Flieger getroffen (Geschoss oder Explosion): Schaden, Trefferanzeige und Fahndung (Polizei- und Armeehubschrauber: Beamtenmord, Zivilmaschinen: schwere Straftat). */
  function airDamaged(a: AirTarget, dmg: number) {
    const res = a.hit(dmg);
    env.hitMarker(res === 'killed');
    const cop = a.kind === 'police' || a.kind === 'army';
    if (res === 'killed') wanted.crime(cop ? COP_KILL_HEAT * 1.5 : 2.5);
    else if (cop) wanted.crime(0.1, SHOT_HEAT_MAX);
    else wanted.offense(0.8, { x: a.x, z: a.z, r: 120, heard: true });
    return res;
  }

  function onHit(b: Bullet, h: Hit, px: number, py: number, pz: number) {
    const sp = Math.hypot(b.vx, b.vz) || 1;
    const dx = b.vx / sp, dz = b.vz / sp;
    const mine = b.owner === 'player';
    if (b.rocket) { explosion(px - dx * 0.3, py, pz - dz * 0.3, mine); return; } // Rakete: Druckwelle statt Einzeltreffer
    switch (h.kind) {
      case 'ground': case 'world':
        particles.sparks(px, py, pz, 4);
        env.impact?.(px, py, pz, h.wall, h.kind === 'ground', b.damage);
        env.shotAt?.(px, py, pz, mine);
        break;
      case 'mark':
        particles.sparks(px, py, pz, 8);
        env.hitMarker(false);
        h.m.hit();
        break;
      case 'air':
        particles.sparks(px, py, pz, 8);
        env.sfx.crash(3);
        airDamaged(h.a, b.damage * (h.a.kind === 'plane' ? 0.8 : 1));
        break;
      case 'camera':
        particles.sparks(px, py, pz, 10);
        env.sfx.crash(3);
        env.onCameraHit?.(h.id, px, py, pz);
        break;
      case 'vehicle':
        particles.sparks(px, py, pz, 5);
        env.shotAt?.(px, py, pz, mine);
        env.sfx.crash(5);
        { // Einschussloch, zersprungene Scheibe, kaputte Leuchte oder platter Reifen
          const what = h.v.shot?.(px, py, pz, b.vx, b.vy, b.vz, mine ? (env.isStoryVehicle(h.v) ? 'safe' : 'burst') : 'weak');
          if (what === 'glass' || what === 'lamp') { for (let i = 0; i < 5; i++) particles.emit(px, py, pz, -dx * 2 + (Math.random() - 0.5) * 3, Math.random() * 2.5, -dz * 2 + (Math.random() - 0.5) * 3, 0xcfe3ee, 0.04 + Math.random() * 0.05, 0.6, 0, 0.9); env.sfx.glass?.(0.6); }
          if (what === 'tire') { env.sfx.tireBurst?.(); particles.smoke(px, pz, py, 0xc8c8c8); }
        }
        // Story-Fahrzeuge zählen Schüsse nicht (siehe Auftragstext)
        if (!(mine && env.isStoryVehicle(h.v))) env.damageVehicle(h.v, mine ? 9 : 5);
        if (mine && police.isCop(h.v)) wanted.crime(0.1, SHOT_HEAT_MAX);
        if (!mine && h.v === env.driving()) stats.damage(1.5, 0.15); // Splitter
        break;
      case 'ped': {
        blood(px, py, pz);
        const res = pedestrians.damage(h.p, h.zone === 'head' ? b.damage * HEAD_MULT : b.damage, dx, dz, { anger: mine ? 0.15 : 0.05 });
        if (mine) { env.hitMarker(res === 'killed'); if (wanted.offense(res === 'killed' ? 2 : 0.8, { x: h.p.x, z: h.p.z, r: 60, heard: true }) === 'police') { wanted.atLeast(8); wanted.markLethal(); } if (res === 'killed') { stats.earn(h.zone === 'head' ? 25 : 15); env.onKill('ped', h.p.x, h.p.z); } }
        break;
      }
      case 'officer': {
        blood(px, py, pz);
        const res = police.damageOfficer(h.o, h.zone === 'head' ? b.damage * HEAD_MULT : b.damage, { npc: !mine }); // Kollegenfeuer zählt nicht gegen den Spieler
        if (!mine) break;
        env.hitMarker(res === 'killed');
        if (res === 'killed') wanted.crime(COP_KILL_HEAT); // Treffer zählen schon über onOfficerHurt
        if (res === 'killed') { stats.earn(h.zone === 'head' ? 75 : 50); env.onKill('cop', h.o.x, h.o.z); }
        break;
      }
      case 'foe': {
        blood(px, py, pz);
        const res = h.f.hit(h.zone === 'head' ? b.damage * HEAD_MULT : b.damage);
        env.hitMarker(res === 'killed');
        break;
      }
      case 'player':
        blood(px, py, pz);
        stats.damage((h.zone === 'head' ? b.damage * 2.2 : b.damage) * (env.cover?.(b) ?? 1), 0.08);
        env.hurtFlash(0.4);
        break;
    }
  }

  /** Zielhilfe: Mensch nahe der Zielrichtung im Umkreis von 40 m, Ziel ist die Brust. */
  function aimCands(): AimCandidate[] {
    const cands: AimCandidate[] = [];
    for (const p of pedestrians.peds) if (p.state === 'walk') cands.push({ x: p.x, z: p.z, feetY: groundHeight(p.x, p.z) });
    for (const o of police.officers) if (o.state === 'run') cands.push({ x: o.x, z: o.z, feetY: groundHeight(o.x, o.z), threat: wanted.stars > 0 || !!o.soldier || !!o.army || !!o.guard });
    for (const f of env.foes?.() ?? []) if (f.threat !== false) cands.push({ x: f.x, z: f.z, feetY: f.feetY, threat: true });
    return cands;
  }
  const wallBlocked = (x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number) => !!city.rayHit({ ox: x, oy: y, oz: z, dx, dy, dz }, len - 0.5, 'building');
  function aimAssist(fx: number, fz: number, ox: number, oy: number, oz: number, cone = 0.16) {
    return pickAimTarget(aimCands(), fx, fz, ox, oy, oz, cone, wallBlocked);
  }
  /** Zielhilfe am Fadenkreuz (Kamerastrahl), siehe pickCrosshairTarget. */
  function crosshairAssist(cam: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, muzzle: { x: number; y: number; z: number }, cone = CROSSHAIR_CONE) {
    return pickCrosshairTarget(aimCands(), cam, dir, muzzle, cone, wallBlocked);
  }
  /** Punkt unter dem Fadenkreuz: erste Hauswand auf dem Kamerastrahl, sonst `far` Meter weit. */
  function crosshairPoint(cam: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, far = 90) {
    const h = city.rayHit({ ox: cam.x, oy: cam.y, oz: cam.z, dx: dir.x, dy: dir.y, dz: dir.z }, far);
    const t = h ? h.t : far;
    return { x: cam.x + dir.x * t, y: cam.y + dir.y * t, z: cam.z + dir.z * t };
  }

  /**
   * Hört jemand den Schuss? In der Stadt immer; im Umland nur Passanten (60 m), Beamte (90 m) oder Autofahrer (50 m) in der Nähe.
   * Mit Schalldämpfer (`muffled`) überall nur Passanten und Beamte ganz in der Nähe.
   */
  function shotHeard(x: number, z: number, muffled = false) {
    const near = (px: number, pz: number, r: number) => (px - x) ** 2 + (pz - z) ** 2 < r * r;
    if (muffled) return pedestrians.peds.some((p) => p.state === 'walk' && near(p.x, p.z, QUIET_PED)) || police.officers.some((o) => o.state === 'run' && near(o.x, o.z, QUIET_COP));
    if (biomeAt(x, z) === 'city') return true;
    const driving = env.driving();
    return pedestrians.peds.some((p) => p.state === 'walk' && near(p.x, p.z, 60)) || police.officers.some((o) => o.state === 'run' && near(o.x, o.z, 90))
      || vehicles.some((v) => v !== driving && v.aiControlled && !v.wrecked && near(v.x, v.z, 50));
  }

  /** Explosion (Granate, Absturz, Panzergranate): Druckwelle gegen Menschen, Fahrzeuge und den Spieler; `byPlayer` false bei Feindfeuer. */
  function explosion(x: number, y: number, z: number, byPlayer = true) {
    pedestrians.alarm(x, z, 70, 8);
    env.sfx.shot('boom');
    particles.sparks(x, y + 0.3, z, 20);
    for (let i = 0; i < 10; i++) particles.emit(x, y + 0.4, z, (Math.random() - 0.5) * 7, 2 + Math.random() * 4, (Math.random() - 0.5) * 7, 0xff8a1a, 0.9, 0.6, 1.8, 0.9);
    for (let i = 0; i < 6; i++) particles.smoke(x + (Math.random() - 0.5) * 2, z + (Math.random() - 0.5) * 2, y + 0.6, 0x2a2a2a);
    const pp = env.player().position;
    env.shake(0.45 * Math.max(0, 1 - Math.hypot(pp.x - x, pp.z - z) / 40));
    let kills = 0;
    /** Abstand zur Explosion; zündet sie hoch über dem Ziel (Rakete in der Luft, Absturz), zählt die Höhe mit. */
    const reach = (dx: number, dz: number, ty: number) => Math.hypot(dx, dz, Math.max(0, y - ty - 4));
    for (const p of pedestrians.peds) {
      if (p.state !== 'walk') continue;
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      const dmg = blastDamage(120, reach(dx, dz, groundHeight(p.x, p.z)));
      if (dmg <= 0) continue;
      const res = pedestrians.damage(p, dmg, dx / (d || 1), dz / (d || 1), { stun: 1.8, knock: 5, anger: 0.1 });
      if (res === 'killed') { kills++; if (byPlayer) { stats.earn(15); env.onKill('ped', p.x, p.z); } }
    }
    for (const o of police.officers) {
      if (o.state !== 'run') continue;
      const dx = o.x - x, dz = o.z - z;
      const dmg = blastDamage(120, reach(dx, dz, groundHeight(o.x, o.z)));
      if (dmg <= 0) continue;
      if (police.damageOfficer(o, dmg, { stun: 2, npc: !byPlayer }) === 'killed' && byPlayer) { kills++; { stats.earn(50); env.onKill('cop', o.x, o.z); } }
    }
    for (const f of env.foes?.() ?? []) {
      const dmg = blastDamage(120, reach(f.x - x, f.z - z, f.feetY));
      if (dmg > 0 && f.hit(dmg) === 'killed') kills++;
    }
    for (const a of env.air?.() ?? []) { // Flieger in der Nähe der Explosion (Raketen, Granaten, Absturztrümmer)
      if (!byPlayer || a.down) continue;
      const d = Math.hypot(a.x - x, a.y - y, a.z - z) - a.r;
      const dmg = blastDamage(AIR_BLAST, Math.max(0, d), AIR_BLAST_R, 3);
      if (dmg > 0) airDamaged(a, dmg);
    }
    env.onBlast?.(x, z);
    for (const v of vehicles) {
      const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz);
      const dmg = blastDamage(80, reach(dx, dz, v.group.position.y), 6, 2);
      if (dmg <= 0) continue;
      v.vx += (dx / (d || 1)) * (dmg / 12); v.vz += (dz / (d || 1)) * (dmg / 12);
      if (!env.isStoryVehicle(v)) { v.hit = { x: -dx / (d || 1), z: -dz / (d || 1) }; v.strike?.(4 + dmg * 0.22); env.damageVehicle(v, dmg); } // Druckwelle: Scheiben, Leuchten, Blech
      if (byPlayer && police.isCop(v)) wanted.crime(0.5);
    }
    if (!env.indoors()) {
      const dx = pp.x - x, dz = pp.z - z, d = Math.hypot(dx, dz);
      const dmg = blastDamage(70, reach(dx, dz, pp.y)) * (env.driving()?.spec.kind === 'tank' ? 0.15 : 1); // im Panzer geschützt
      if (dmg > 0) { stats.damage(dmg); env.hurtFlash(0.6); if (!env.driving()) { pp.x += (dx / (d || 1)) * 1.2; pp.z += (dz / (d || 1)) * 1.2; } }
    }
    if (!byPlayer) return; // Panzergranate der Armee: keine Fahndung, keine Belohnung
    for (const m of env.marks?.() ?? []) if (Math.hypot(m.x - x, m.z - z) < m.r + 6 && y < m.y1 + 4) m.hit();
    if (env.sanctioned?.(x, z)) return;
    wanted.offense(2 + kills * 1.2, { x, z, r: 90, heard: true, min: STAR_THRESHOLDS[0] }); // Explosion: wer sie hört oder sieht, meldet sie (mindestens ein Stern)
  }

  /** Polizisten schießen echte Geschosse: Streuung wächst mit der Entfernung (Soldaten: Sturmgewehr, schneller und härter). */
  function officerFire(x: number, z: number, tx: number, tz: number, army = false, hoch = 1.35) {
    pedestrians.alarm(x, z, 35, 5);
    env.sfx.shot();
    const fuss = groundHeight(x, z, env.player().position.y + 4); // Standhöhe des Schützen: Bonn und das Umland liegen nicht auf null
    particles.flash(x, fuss + 1.4, z);
    const crouched = env.playerHeight() < HUMAN.height;
    const ty = env.driving() ? env.driving()!.group.position.y + 0.9 : env.player().position.y + (crouched ? 0.8 : 1.15);
    const dist = Math.hypot(tx - x, tz - z);
    const spread = 0.02 + dist * 0.0013, rnd = () => (Math.random() - 0.5) * 2 * spread * dist;
    const a = aimAt(x, fuss + hoch, z, tx + rnd(), ty + rnd() * 0.6, tz + rnd());
    if (a) env.bullets.fire(x, fuss + hoch, z, a.dx, a.dy, a.dz, army ? 90 : 70, OFFICER_DAMAGE * (army ? 2 : 1), 'enemy').from = { x, z };
  }

  /** Hubschrauber feuert von oben (Armee: stärker). */
  function heliFire(x: number, y: number, z: number, tx: number, tz: number, army = false) {
    env.sfx.shot();
    const d = env.driving(), ty = d ? 0.9 + d.group.position.y : env.player().position.y + 1.15;
    const dist = Math.hypot(tx - x, tz - z, y - ty), spread = 0.05, rnd = () => (Math.random() - 0.5) * 2 * spread * dist;
    env.bullets.fire(x, y, z, tx + rnd() - x, ty + rnd() - y, tz + rnd() - z, 80, HELI_DAMAGE * (army ? ARMY_HELI_DAMAGE : 1), 'enemy', 1.6);
  }

  return { trace, onHit, blood, aimAssist, crosshairAssist, crosshairPoint, shotHeard, explosion, officerFire, heliFire };
}
