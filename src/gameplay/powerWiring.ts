/**
 * E-Werk im Spiel (nachgeladen): Gebäude und Rauch, Sabotage an der Schaltanlage (E) und die Handwerker, die anrücken und
 * den Strom wieder einschalten.
 */
import * as THREE from 'three';
import { merge } from '../render/vcGeo';
import { RepairCrew, type CrewHooks } from '../traffic/repairCrew';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { CABINET, CHIMNEY, GATE, TOWERS, TRANSFORMERS } from '../world/powerPlant';
import { PLANT, plantY } from '../world/terrain';
import type { BlackoutState } from './blackout';
import { BELT, buildLights, buildPlant } from './powerPlantMesh';
import { createPowerStaff, type StaffEnv } from './powerStaff';

/** Dauer der Sabotage, Anfahrt der Handwerker (Wartezeit), Arbeitszeit und Notfrist, nach der der Strom sicher wiederkommt. */
export const SABOTAGE_TIME = 2.5, REPAIR_DELAY = 45, REPAIR_WORK = 30, REPAIR_LIMIT = 180;
/** Reichweite der Schaltanlage. */
const REACH = 3, SHOW = 1100;
/** So viele Treffer hält ein Trafo aus; Sirene nach der Tat (s); so nah hebt sich die Schranke. */
export const TRAFO_HITS = 4;
const SIREN_TIME = 12, GATE_REACH = 11, TRAFO_BLAST = 8;

export interface PowerEnv extends Partial<Omit<StaffEnv, 'scene' | 'vehicles' | 'player'>> {
  /** Nacht: Fenster und Flutlicht leuchten. */
  night?: () => boolean;
  /** Der Wachmann hat die Tat gesehen. */
  spotted?: () => void;
  siren?: (gain: number) => void;
  smoke?: (x: number, y: number, z: number) => void;
  scene: THREE.Scene;
  vehicles: Vehicle[];
  blackout: BlackoutState;
  hooks: CrewHooks;
  steam: (x: number, y: number, z: number) => void;
  /** Spielfigur, wenn sie zu Fuß unterwegs ist und handeln kann, sonst null. */
  foot: () => { x: number; z: number } | null;
  player: () => { x: number; z: number };
  pressed: () => boolean;
  hint: (text: string) => void;
  banner: (text: string) => void;
  /** Die Tat: kann von Zeugen gemeldet werden. */
  offense: (x: number, z: number) => void;
}

export function createPowerWorks(env: PowerEnv) {
  const mesh = new THREE.Mesh(merge(buildPlant()), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'e-werk';
  mesh.castShadow = true;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0x35d04a }));
  lamp.position.set(CABINET.x, plantY() + 2.35, CABINET.z);
  env.scene.add(mesh, lamp);
  const y0 = plantY();
  const staff = createPowerStaff({ scene: env.scene, vehicles: env.vehicles, player: env.player, isPlayerCar: env.isPlayerCar ?? (() => false), ranOver: env.ranOver ?? (() => {}), killed: env.killed ?? (() => {}) });
  // Fenster und Flutlicht: eigenes Material, das mit Strom nachts leuchtet
  const lights = new THREE.Mesh(merge(buildLights()), new THREE.MeshBasicMaterial({ color: 0x8fc4dc }));
  lights.name = 'e-werk-licht';
  // Warnblinker auf Schornstein und Türmen
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
  const beaconGeo = new THREE.SphereGeometry(0.45, 8, 6);
  const beacons = [CHIMNEY, ...TOWERS].map((b) => { const m = new THREE.Mesh(beaconGeo, beaconMat); m.position.set(b.x + (b === CHIMNEY ? 0 : b.r * 0.7), y0 + b.h + 0.9, b.z); return m; });
  // Schranke: Drehpunkt am östlichen Torpfosten
  const barrier = new THREE.Group();
  barrier.position.set(GATE.x1 - 0.4, y0 + 1.1, PLANT.z1 - 0.6);
  const armLen = GATE.x1 - GATE.x0 - 0.8;
  for (let k = 0; k < 8; k++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(armLen / 8, 0.16, 0.12), new THREE.MeshLambertMaterial({ color: k % 2 ? 0xffffff : 0xd0342c }));
    seg.position.x = -(k + 0.5) * (armLen / 8);
    barrier.add(seg);
  }
  // Kohle auf dem Förderband
  const lumpGeo = new THREE.DodecahedronGeometry(0.38), lumpMat = new THREE.MeshLambertMaterial({ color: 0x141416 });
  const lumps = Array.from({ length: 12 }, () => new THREE.Mesh(lumpGeo, lumpMat));
  // Statustafel neben dem Tor (ohne DOM nur die Fläche)
  const boardMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.6), boardMat);
  board.position.set(GATE.x1 + 3, y0 + 2.4, PLANT.z1 + 0.15);
  let shownState = '';
  function drawBoard(out: boolean) {
    const state = out ? 'aus' : 'an';
    if (state === shownState) return;
    shownState = state;
    boardMat.color.setHex(out ? 0xff6a5a : 0xffffff);
    if (typeof document === 'undefined') return;
    const c = document.createElement('canvas');
    c.width = 320; c.height = 128;
    const g = c.getContext('2d');
    if (!g) return;
    g.fillStyle = '#10151b'; g.fillRect(0, 0, 320, 128);
    g.textAlign = 'center'; g.fillStyle = '#e9ecef'; g.font = 'bold 30px system-ui, sans-serif'; g.fillText('STADTWERK OST', 160, 42);
    g.fillStyle = out ? '#ff5a4a' : '#4cff8a'; g.font = 'bold 38px system-ui, sans-serif'; g.fillText(out ? 'STÖRUNG' : 'NETZ 100 %', 160, 98);
    boardMat.map?.dispose();
    boardMat.map = new THREE.CanvasTexture(c);
    boardMat.color.setHex(0xffffff);
    boardMat.needsUpdate = true;
  }
  env.scene.add(lights, ...beacons, barrier, ...lumps, board);
  const parts = [mesh, lamp, lights, barrier, board, ...beacons, ...lumps];
  let clock = 0, siren = 0, sirenT = 0, warned = false;
  // Trafos: Treffer zählen, zerstört brennen sie bis zur Reparatur
  const trafoHits = TRANSFORMERS.map(() => 0);
  const trafoBroken = (i: number) => trafoHits[i] >= TRAFO_HITS;
  const crew = new RepairCrew(env.scene, env.vehicles, env.hooks, { delay: REPAIR_DELAY, work: REPAIR_WORK, stale: REPAIR_LIMIT, height: 1.4 });
  let working = 0, outFor = 0, steamT = 0;

  const repair = () => {
    trafoHits.fill(0);
    if (env.blackout.sabotaged) { env.blackout.repair(); env.banner('E-WERK REPARIERT · STROM WIEDER DA'); }
    warned = false;
  };
  /** Netz lahmlegen und die Handwerker rufen (Schaltanlage oder zerstörter Trafo). */
  function knockOut(x: number, z: number) {
    if (env.blackout.sabotaged) return;
    outFor = 0; siren = SIREN_TIME;
    env.blackout.sabotage();
    env.banner('STROMAUSFALL IN DER STADT');
    env.offense(x, z);
    crew.report(x, z + 2, repair);
  }
  function damageTrafo(i: number, hits: number) {
    if (trafoBroken(i)) return;
    trafoHits[i] += hits;
    const t = TRANSFORMERS[i];
    env.hooks.spark(t.x, y0 + 3.2, t.z);
    if (!trafoBroken(i)) return;
    const guard = staff.people[0]; // der Knall entgeht dem Wachmann nicht, egal wohin er schaut
    if (guard.hp > 0 && !guard.stun && !warned) { warned = true; env.banner('DER WACHMANN SCHLÄGT ALARM'); env.spotted?.(); }
    for (let k = 0; k < 6; k++) env.hooks.spark(t.x + (Math.random() - 0.5) * t.w, y0 + 1 + Math.random() * 3, t.z + (Math.random() - 0.5) * t.d);
    knockOut(t.x, t.z + t.d / 2 + 1);
  }
  const marks = TRANSFORMERS.map((t, i) => ({ x: t.x, z: t.z, r: 3.4, y0, y1: y0 + 4.2, hit: () => damageTrafo(i, 1) }));

  return {
    crew, staff, trafoBroken,
    foes: () => staff.foes(),
    /** Trafos als Trefferziele. */
    marks: () => marks.filter((_, i) => !trafoBroken(i)),
    /** Explosion in der Nähe zerstört Trafos. */
    blast(x: number, z: number) { TRANSFORMERS.forEach((t, i) => { if (Math.hypot(t.x - x, t.z - z) < TRAFO_BLAST) damageTrafo(i, TRAFO_HITS); }); },
    update(dt: number, world: ChunkManager | null) {
      clock += dt;
      const p = env.player(), near = Math.hypot(p.x - CABINET.x, p.z - CABINET.z) < SHOW;
      for (const o of parts) o.visible = near;
      const out = env.blackout.out;
      staff.update(dt, near, out);
      if (near) {
        drawBoard(out);
        const dark = env.night?.() ?? false;
        (lights.material as THREE.MeshBasicMaterial).color.setHex(out ? (dark ? 0x141a22 : 0x4d6470) : dark ? 0xffe29a : 0x8fc4dc);
        beaconMat.color.setHex(clock % 1.6 < 0.8 ? 0xff2a1a : 0x551009);
        // Schranke hebt sich für Fahrzeuge und Leute, solange Strom da ist
        const gx = (GATE.x0 + GATE.x1) / 2, atGate = (o: { x: number; z: number }) => Math.hypot(o.x - gx, o.z - PLANT.z1) < GATE_REACH;
        if (!out) barrier.rotation.z += ((atGate(p) || env.vehicles.some(atGate) ? -1.45 : 0) - barrier.rotation.z) * Math.min(1, dt * 2.5);
        lumps.forEach((m, k) => {
          const a = BELT.from, b = BELT.to, f = (k / lumps.length + (out ? 0 : clock * 0.06)) % 1;
          if (!out) m.position.set(a.x + (b.x - a.x) * f, y0 + a.y + (b.y - a.y) * f + 0.35, a.z + (b.z - a.z) * f);
        });
        TRANSFORMERS.forEach((t, i) => {
          if (!trafoBroken(i)) return;
          if (Math.random() < dt * 6) env.hooks.spark(t.x + (Math.random() - 0.5) * t.w, y0 + 2 + Math.random() * 2, t.z + (Math.random() - 0.5) * t.d);
          if (Math.random() < dt * 5) env.smoke?.(t.x, y0 + 3.4, t.z);
        });
        if (siren > 0) { siren -= dt; if ((sirenT -= dt) <= 0) { sirenT = 1.4; env.siren?.(Math.max(0, 1 - Math.hypot(p.x - CABINET.x, p.z - CABINET.z) / 120)); } }
      }
      const sabotaged = env.blackout.sabotaged;
      (lamp.material as THREE.MeshBasicMaterial).color.setHex(env.blackout.out ? 0xff2a1a : 0x35d04a);
      // Dampf aus den Kühltürmen und Rauch aus dem Schornstein, solange das Werk läuft
      if (near && !env.blackout.out && (steamT -= dt) <= 0) {
        steamT = 0.25;
        for (const t of [...TOWERS, CHIMNEY]) env.steam(t.x + (Math.random() - 0.5) * t.r, plantY() + t.h + 1, t.z + (Math.random() - 0.5) * t.r);
      }
      const foot = env.foot();
      const atCabinet = !!foot && !sabotaged && Math.hypot(foot.x - CABINET.x, foot.z - CABINET.z) < REACH;
      if (!atCabinet) working = 0;
      else if (working > 0) {
        working += dt;
        if (!warned && staff.guardSees(foot.x, foot.z)) { warned = true; env.banner('DER WACHMANN HAT DICH GESEHEN'); env.spotted?.(); }
        env.hint(`Schaltanlage wird manipuliert … ${Math.min(100, Math.round((working / SABOTAGE_TIME) * 100))} %  (nicht wegbewegen)`);
        if (Math.random() < 0.15) env.hooks.spark(CABINET.x, plantY() + 1.3, CABINET.z + 0.5);
        if (working >= SABOTAGE_TIME) {
          working = 0;
          for (let i = 0; i < 4; i++) env.hooks.spark(CABINET.x, plantY() + 1 + i * 0.4, CABINET.z + 0.5);
          knockOut(CABINET.x, CABINET.z);
        }
      } else {
        env.hint('E: Schaltanlage manipulieren');
        if (env.pressed()) working = 1e-3;
      }
      if (env.blackout.sabotaged) { outFor += dt; if (outFor > REPAIR_LIMIT) repair(); } // Sicherheitsnetz, falls der Wagen nie ankommt
      else if (crew.jobs.length || crew.active) { crew.clear(); trafoHits.fill(0); warned = false; } // Strom anderweitig zurück (neues Spiel): Trupp abräumen
      crew.update(dt, p.x, p.z, world);
    },
  };
}
export type PowerWorks = ReturnType<typeof createPowerWorks>;
