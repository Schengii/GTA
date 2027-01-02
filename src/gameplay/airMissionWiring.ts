/**
 * Verdrahtung der Flugzeug-Einsätze: Einsatzwahl auf dem Fliegerhorst (E im stehenden Militärflugzeug), Konvoi auf der
 * Autobahn, Zielscheiben in der Wüste, Abwehrfeuer, Anzeige und Rekord. Wird nachgeladen.
 */
import * as THREE from 'three';
import { gearGeometry, gearMat } from '../traffic/gearModels';
import { Vehicle, VEHICLE_SPECS, type VehicleSpec } from '../vehicles/vehicle';
import type { Bullets } from '../combat/bullets';
import { money } from '../ui/html';
import type { MapDot } from '../ui/minimap';
import { BASE, HW_Z } from '../world/terrain';
import { AirMission, CONVOY_GOAL, CONVOY_REWARD, CONVOY_SPEED, CONVOY_TRUCKS, RANGE_SPOTS, RANGE_TARGETS, convoyX, parseAirRecord, type AirKind } from './airMissions';

/** Trefferkörper, den die Geschosse des Spielers zusätzlich kennen (stehender Zylinder). */
export interface Mark { x: number; z: number; y0: number; y1: number; r: number; hit(): void }

export interface AirOpsEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  bullets: Bullets;
  groundHeight: (x: number, z: number) => number;
  /** Das bewaffnete Flugzeug des Spielers, sonst null. */
  aircraft: () => { x: number; y: number; z: number; speed: number } | null;
  playing: () => boolean;
  pressed: (code: string) => boolean;
  choose: (title: string, sub: string, options: { label: string; desc: string }[], onPick: (i: number) => void, onCancel: () => void) => void;
  closeChoice: () => void;
  banner: (text: string) => void;
  earn: (n: number) => void;
  hurt: (n: number) => void;
  sound: () => void;
  /** Fahndung wegen Betretens der Basis erlassen; false, wenn sie dafür zu hoch ist. */
  pardon: () => boolean;
  /** Während eines Einsatzes (und danach bis zum Verlassen der Basis) schießen die Wachen nicht auf den Spieler. */
  clearance: (on: boolean) => void;
  rnd?: () => number;
}

const TRUCK: VehicleSpec = { ...VEHICLE_SPECS.truck, name: 'Konvoi-LKW', color: 0x6b5a2e, fixedColor: true, tough: 0.7 };
/** Reichweite (waagrecht) und Höhe, in der der Konvoi zurückschießt. */
const FLAK_RANGE = 230, FLAK_HEIGHT = 160, FLAK_GAP = 1.4, FLAK_DAMAGE = 7;
/** So lange bleiben Wracks und Scheiben nach dem Einsatz liegen. */
const CLEANUP = 40;
/** Höchsttempo, mit dem man im Flugzeug noch die Einsatzwahl öffnen kann. */
const PARKED = 3;

const onBase = (x: number, z: number) => x > BASE.x0 - 10 && x < BASE.x1 + 10 && z > BASE.z0 - 10 && z < BASE.z1 + 10;

export function createAirOps(env: AirOpsEnv, saved: unknown) {
  const rnd = env.rnd ?? Math.random;
  const record = parseAirRecord(saved);
  let mission: AirMission | null = null;
  let trucks: Vehicle[] = [];
  let targets: { group: THREE.Group; mark: Mark; down: boolean }[] = [];
  let cooldown: number[] = [], cleanupT = 0, hinted = false;

  const hud = typeof document === 'undefined' ? null : document.body.appendChild(document.createElement('div'));
  if (hud) hud.style.cssText = 'position:fixed;top:118px;left:50%;transform:translateX(-50%);color:#ffd36a;font:bold 15px sans-serif;text-shadow:0 1px 3px #000;pointer-events:none';

  const board = new THREE.CylinderGeometry(4, 4, 0.4, 20).rotateX(Math.PI / 2).rotateY(Math.PI / 2);
  const inner = new THREE.CylinderGeometry(2, 2, 0.5, 20).rotateX(Math.PI / 2).rotateY(Math.PI / 2);
  const post = new THREE.BoxGeometry(0.5, 5, 0.5);
  const red = new THREE.MeshBasicMaterial({ color: 0xd8322a }), white = new THREE.MeshBasicMaterial({ color: 0xf2f2ee }), wood = new THREE.MeshLambertMaterial({ color: 0x5a4632 });

  function addTarget(x: number, z: number) {
    const y = env.groundHeight(x, z), group = new THREE.Group();
    const p = new THREE.Mesh(post, wood); p.position.y = 2.5;
    const a = new THREE.Mesh(board, white); a.position.y = 8.5;
    const b = new THREE.Mesh(inner, red); b.position.y = 8.5;
    const fine = gearGeometry('Zielscheibe');
    if (fine) { const m = new THREE.Mesh(fine, gearMat); m.castShadow = true; group.add(m); } else group.add(p, a, b);
    group.position.set(x, y, z);
    env.scene.add(group);
    const t = { group, down: false, mark: { x, z, y0: y, y1: y + 13, r: 4, hit: () => { if (!t.down) { t.down = true; group.rotation.z = Math.PI / 2.2; group.position.y -= 1; env.sound(); } } } };
    targets.push(t);
  }

  function placeTruck(v: Vehicle, x: number, speed: number) {
    v.x = x; v.z = HW_Z + 4; v.heading = -Math.PI / 2; v.vx = -speed; v.vz = 0;
    v.group.position.y = env.groundHeight(x, v.z);
    v.sync();
  }

  function removeAll() {
    for (const v of trucks) { const i = env.vehicles.indexOf(v); if (i >= 0) env.vehicles.splice(i, 1); env.scene.remove(v.group); }
    for (const t of targets) env.scene.remove(t.group);
    trucks = []; targets = []; cooldown = []; cleanupT = 0;
  }

  function start(kind: AirKind) {
    removeAll();
    mission = new AirMission(kind, record);
    env.clearance(true);
    if (kind === 'convoy') {
      for (let i = 0; i < CONVOY_TRUCKS; i++) {
        const v = new Vehicle(TRUCK, convoyX(i, 0), HW_Z + 4, -Math.PI / 2);
        v.anchored = true;
        env.scene.add(v.group); env.vehicles.push(v); trucks.push(v);
        placeTruck(v, convoyX(i, 0), CONVOY_SPEED);
        cooldown.push(FLAK_GAP * (1 + i / CONVOY_TRUCKS));
      }
      env.banner('KONVOI AUF DER AUTOBAHN IM OSTEN');
    } else {
      for (const s of RANGE_SPOTS) addTarget(s.x, s.z);
      env.banner('ZIELFLUG: 8 SCHEIBEN IN DER WÜSTE');
    }
  }

  function open() {
    env.choose('Fliegerhorst: Einsätze', record.best ? `Bestzeit im Zielflug: ${record.best.toFixed(1)} s · gestoppte Konvois: ${record.convoys}` : `Gestoppte Konvois: ${record.convoys}`, [
      { label: 'Konvoi stoppen', desc: `Drei bewaffnete Lastwagen auf der Autobahn, ${money(CONVOY_REWARD)}` },
      { label: 'Zielflug', desc: 'Acht Scheiben in der Wüste auf Zeit, bis 2.000 €' },
    ], (i) => {
      env.closeChoice();
      if (!env.pardon()) { env.banner('ERST DIE FAHNDUNG LOSWERDEN'); return; }
      start(i === 0 ? 'convoy' : 'range');
    }, () => env.closeChoice());
  }

  function finish(text: string) {
    env.banner(text);
    mission = null; cleanupT = CLEANUP;
    for (const v of trucks) { v.vx = 0; v.vz = 0; }
  }

  function flak(dt: number) {
    const a = env.aircraft();
    for (let i = 0; i < trucks.length; i++) {
      const v = trucks[i];
      if (v.wrecked || !a) continue;
      const d = Math.hypot(a.x - v.x, a.z - v.z), y = v.group.position.y + 4.2;
      if (d > FLAK_RANGE || a.y - y > FLAK_HEIGHT) continue;
      cooldown[i] -= dt;
      if (cooldown[i] > 0) continue;
      cooldown[i] = FLAK_GAP;
      const dx = a.x - v.x, dy = a.y - y, dz = a.z - v.z, len = Math.hypot(dx, dy, dz) || 1;
      env.bullets.fire(v.x, y, v.z, dx / len, dy / len, dz / len, 140, 0, 'enemy', len / 140); // nur Leuchtspur
      env.sound();
      if (rnd() < 0.6 - (0.4 * d) / FLAK_RANGE) env.hurt(FLAK_DAMAGE);
    }
  }

  function update(dt: number) {
    const a = env.aircraft();
    if (!mission) {
      if (!a || !onBase(a.x, a.z)) env.clearance(false); // wer nach dem Einsatz noch auf der Basis sitzt, bleibt freigegeben
      if (cleanupT > 0 && (cleanupT -= dt) <= 0) removeAll();
      const ready = !!a && env.playing() && onBase(a.x, a.z) && Math.abs(a.speed) < PARKED && a.y - env.groundHeight(a.x, a.z) < 6;
      if (ready && !hinted) env.banner('E: EINSÄTZE DES FLIEGERHORSTS');
      hinted = ready;
      if (ready && env.pressed('KeyE')) open();
    } else {
      for (let i = 0; i < trucks.length; i++) if (!trucks[i].wrecked) placeTruck(trucks[i], convoyX(i, mission.time), CONVOY_SPEED);
      flak(dt);
      const alive = trucks.filter((v) => !v.wrecked);
      const left = mission.kind === 'convoy' ? alive.length : targets.filter((t) => !t.down).length;
      const lead = alive.reduce((m, v) => Math.min(m, v.x), Infinity);
      const res = mission.update(dt, left, lead, !!a);
      if (res) {
        if (res.won) { env.earn(res.reward); finish(`EINSATZ ERFÜLLT: ${money(res.reward)}${res.record ? ' · NEUE BESTZEIT' : ''}`); }
        else finish(res.reason.toUpperCase());
      }
    }
    if (hud) {
      hud.textContent = !mission ? '' : mission.kind === 'convoy'
        ? `Konvoi: ${trucks.filter((v) => !v.wrecked).length}/${CONVOY_TRUCKS} Lastwagen · noch ${Math.max(0, Math.round(trucks.filter((v) => !v.wrecked).reduce((m, v) => Math.min(m, v.x), Infinity) - CONVOY_GOAL))} m`
        : `Zielflug: ${targets.filter((t) => t.down).length}/${RANGE_TARGETS} · ${mission.time.toFixed(0)} s`;
    }
  }

  return {
    record, update, start,
    get mission() { return mission; },
    get trucks() { return trucks; },
    get targets() { return targets; },
    /** Zielscheiben als Trefferkörper für die Geschosse des Spielers. */
    marks: (): Mark[] => targets.filter((t) => !t.down).map((t) => t.mark),
    /** Gehört das Fahrzeug zum Einsatz (keine Rettungskräfte zu seinem Wrack)? */
    owns: (v: Vehicle) => trucks.includes(v),
    /** Explosion am Einsatzziel: kein Fall für die Polizei. */
    sanctioned: (x: number, z: number) => trucks.some((v) => Math.hypot(v.x - x, v.z - z) < 40) || targets.some((t) => Math.hypot(t.mark.x - x, t.mark.z - z) < 40),
    mapDots: (): MapDot[] => [
      ...trucks.filter((v) => !v.wrecked).map((v) => ({ x: v.x, z: v.z, color: '#ff4a3a', r: 4, ring: '#ffffff' })),
      ...targets.filter((t) => !t.down).map((t) => ({ x: t.mark.x, z: t.mark.z, color: '#ff4a3a', r: 3, ring: '#ffffff' })),
    ],
    /** Tod, Festnahme, neues Spiel. */
    abort: () => { mission = null; env.clearance(false); removeAll(); if (hud) hud.textContent = ''; },
    load: (data: unknown) => { mission = null; env.clearance(false); removeAll(); Object.assign(record, parseAirRecord(data)); },
  };
}

export type AirOps = ReturnType<typeof createAirOps>;
