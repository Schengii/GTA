import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { CELL, groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { isCityChunk } from '../world/terrain';
import { isWild, onLand, wildSpawnSpot } from '../traffic/wildAccess';
import { DIRS, ROAD_CENTER, intersectionCenter, laneTo } from '../traffic/trafficAI';
import { LEAVE_WAIT, SCENE_R, driveRoute as driveTo, leaveSlow, sceneBusy, type RouteState as DriveState } from '../traffic/autodrive';
import { approachOpen } from '../world/network';
import { KERB_LIMIT, driveToKerb, kerbSpot, type KerbSpot } from '../traffic/kerbPark';
import { spawnView } from '../traffic/responder';
import type { InvestigationDesk } from './investigationDesk';
import { AID_REACH, AID_SPEED, FirstAid } from './firstAid';
import type { Cop, Officer, PoliceManager } from './police';
import type { CordonBuild, WalkFn } from '../traffic/cordon';

/** Die Absperrung (traffic/cordon.ts) wird nachgeladen; der erste Unfall kommt lange nach dem Start. */
let Cordon: typeof CordonBuild | null = null;
export const cordonReady = import('../traffic/cordon').then((m) => { Cordon = m.CordonBuild; }, () => {});

/** Sekunden, die die Beamten am Tatort ermitteln. */
export const INVESTIGATE_TIME = 25;
/** Nach getaner Arbeit halten die Beamten noch so lange (s) Wache und räumen dann ab; ohne Beamte bleibt die Absperrung so lange stehen. */
export const CORDON_LINGER = 5;
/** Spätestens nach so vielen Sekunden ist abgeräumt (Beamte hängen fest). */
export const PACK_LIMIT = 60;
/** Gleichzeitige Einsätze. */
export const MAX_INVESTIGATIONS = 2;
/** Dauer einer Zeugenbefragung (s), Abstand des Beamten zum Zeugen (m), Umkreis, in dem Zeugen zum Einsatz gehören (m). */
export const QUESTION_TIME = 7, QUESTION_GAP = 1.3, WITNESS_REACH = 45;
/** Abrücken: Ziel so weit voraus (m); spätestens nach AWAY_LIMIT s übernimmt die normale Streifen-KI. */
export const AWAY_DIST = 120, AWAY_LIMIT = 30;
/** Haltabstand zum Unfallpunkt (m), wenn dort (im Umkreis WRECK_NEAR) ein Wrack liegt. */
export const WRECK_STOP = 16, WRECK_NEAR = 10;
/** Ein gefallener Beamter wird nach so vielen Sekunden durch einen aus dem Streifenwagen ersetzt. */
export const REPLACE_AFTER = 7;

/** Zeugen am Ort (umgesetzt von `PedestrianManager`): finden, befragen (je Bild), Befragung beenden (`null`). */
export interface WitnessDesk<W extends { x: number; z: number } = { x: number; z: number }> {
  witnessesAt(x: number, z: number, r?: number): W[];
  question(w: W, at: { x: number; z: number } | null, done?: boolean): void;
}
const WALK = 1.9;

type Phase = 'drive' | 'work' | 'back' | 'leave';
export interface Investigation {
  x: number; z: number;
  /** Ziel beim Wegfahren vom Unfallort (Phase leave). */
  away?: { x: number; z: number };
  cop: Cop;
  phase: Phase;
  t: number;
  drive: DriveState;
  /** Halteplatz am Straßenrand (`null`: keiner frei) und Sekunden seit dem Einscheren. */
  park?: KerbSpot | null; parkT?: number;
  cops: Officer[];
  /** Position der Beamten am Tatort (je Beamter) */
  spots: { x: number; z: number }[];
  /** Unfallstelle (sonst Tatort eines Überfalls oder Mordes). */
  accident?: boolean;
  /** Absperrung, die die Beamten aufbauen (Kegel, Baken, Band). */
  cordon?: CordonBuild;
  /** Sekunden seit die Absperrung steht. */
  secured?: number;
  /** Ersatzbeamte (je Platz höchstens einer) und Wartezeit bis zu seinem Aussteigen. */
  repl?: number[]; replT?: number[];
  /** Zeuge, den der zweite Beamte gerade befragt, und Gesprächsdauer; Zahl der befragten Zeugen. */
  witness?: { x: number; z: number }; askT?: number; asked?: number;
  /** Erste Hilfe je Beamter, bis der Rettungsdienst übernimmt. */
  aid?: [FirstAid, FirstAid];
}

/**
 * Tatortarbeit: Nach einem Überfall oder Mord fährt ein Streifenwagen mit Blaulicht zum Tatort, zwei Beamte steigen aus,
 * sperren den Ort mit Kegeln, Baken und Flatterband ab (`traffic/cordon.ts`), einer untersucht ihn kniend, der andere
 * steht Wache und befragt die Zeugen, die am Ort gewartet haben (`WitnessDesk`); erst danach fahren sie zurück zur Wache.
 * Liegen Verletzte am Ort, geht Hilfe vor: Einer leistet Erste Hilfe (`firstAid.ts`), bis die Sanitäter da sind, der andere sperrt allein ab.
 * Die Beamten sind normale Polizisten (verwundbar).
 */
export class Investigations {
  private flash = 0;
  constructor(private desk: InvestigationDesk, private police: PoliceManager, private scene: THREE.Scene, private vehicles: Vehicle[]) {}
  private get list() { return this.desk.list; }
  private get witnesses() { return this.desk.witnesses; }

  /** Spieler übernimmt den Einsatzwagen: Einsatz endet, die Beamten bleiben zurück. */
  release(v: Vehicle): boolean {
    const i = this.list.findIndex((n) => n.cop.vehicle === v);
    if (i < 0) return false;
    const n = this.list[i];
    this.police.setBeaconPhase(n.cop, 0);
    v.aiControlled = false; v.disposable = false;
    this.endQuestion(n);
    this.dismiss(n);
    this.dropCones(n);
    this.list.splice(i, 1);
    return true;
  }

  /** Tat melden: schickt (wenn nötig) einen Streifenwagen zum Tatort. */
  report(x: number, z: number, accident = false): boolean {
    if (this.list.length >= MAX_INVESTIGATIONS || this.list.some((n) => Math.hypot(n.x - x, n.z - z) < 40) || this.desk.covered?.(x, z)) return false;
    const wild = isWild(x, z);
    if (wild && !onLand(x, z)) return false;
    let cop: Cop | null = null;
    if (wild) { // Umland: die Streife kommt über die Landstraße
      const s = wildSpawnSpot(x, z, [100, 130], (a, b) => !this.vehicles.some((w) => Math.hypot(w.x - a, w.z - b) < 12));
      if (s) { cop = this.police.makeCopCar(s.x, s.z, s.heading); cop.vehicle.group.position.y = groundHeight(s.x, s.z, s.y); cop.vehicle.sync(); }
    }
    const idle = wild ? null : this.police.dispatchIdle(x, z);
    if (idle) cop = this.police.makeCopCar(idle.x, idle.z, idle.heading, undefined, idle);
    else if (!wild) {
      for (let tries = 0; tries < 24 && !cop; tries++) { // keine Wache in der Nähe: Wagen taucht auf einer Straße in 130 m Abstand auf, möglichst außer Sicht
        const ang = Math.random() * Math.PI * 2, gx = x + Math.cos(ang) * 130, gz = z + Math.sin(ang) * 130;
        if (!isCityChunk(Math.floor(gx / CHUNK_SIZE), Math.floor(gz / CHUNK_SIZE))) continue;
        const ci = Math.round((gx - ROAD_CENTER) / CELL), cj = Math.round((gz - ROAD_CENTER) / CELL), c = intersectionCenter(ci, cj);
        const d = DIRS[Math.floor(Math.random() * 4)], o = laneTo(c, d);
        if (!approachOpen(ci, cj, d.dx, d.dz)) continue; // nicht in einer Sackgasse vor der Schranke starten
        const sx = c.x - d.dx * 40 + o.x, sz = c.z - d.dz * 40 + o.z;
        if (tries < 12 && spawnView.hidden && !spawnView.hidden(sx, sz)) continue;
        if (this.vehicles.some((w) => Math.hypot(w.x - sx, w.z - sz) < 12)) continue;
        cop = this.police.makeCopCar(sx, sz, Math.atan2(d.dx, d.dz));
      }
    }
    if (!cop) return false;
    cop.vehicle.aiControlled = true; cop.vehicle.careful = true;
    this.list.push({ x, z, cop, phase: 'drive', t: 0, drive: { side: 0, stuckT: 0, reverseT: 0 }, cops: [], spots: [], accident });
    return true;
  }

  private lingering: { c: CordonBuild; t: number }[] = [];
  private dropCones(n: Investigation, linger = false) {
    if (n.cordon && linger) this.lingering.push({ c: n.cordon, t: CORDON_LINGER });
    else n.cordon?.dispose();
    n.cordon = undefined;
  }

  /** Laufende Befragung beenden (der Zeuge geht weiter). */
  private endQuestion(n: Investigation) {
    if (n.witness) this.witnesses?.question(n.witness, null);
    n.witness = undefined; n.askT = 0;
  }

  /**
   * Zweiter Beamter: geht zum nächsten wartenden Zeugen, stellt sich vor ihn und befragt ihn `QUESTION_TIME` s.
   * Liefert true, solange er damit beschäftigt ist (sonst steht er an der Absperrung Wache).
   */
  private questionWitness(n: Investigation, o: Officer, dt: number, world: ChunkManager | null): boolean {
    if (!this.witnesses) return false;
    if (n.witness && !this.witnesses.witnessesAt(n.x, n.z, WITNESS_REACH).includes(n.witness)) { n.witness = undefined; n.askT = 0; } // weggelaufen
    if (!n.witness) {
      const list = this.witnesses.witnessesAt(n.x, n.z, WITNESS_REACH).sort((a, b) => Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z));
      if (!list.length) return false;
      n.witness = list[0]; n.askT = 0;
    }
    const w = n.witness;
    if (!w) return false;
    const dx = o.x - w.x, dz = o.z - w.z, d = Math.hypot(dx, dz) || 1;
    const tx = w.x + (dx / d) * QUESTION_GAP, tz = w.z + (dz / d) * QUESTION_GAP;
    if (d > QUESTION_GAP + 0.4 && !this.walk(o, tx, tz, dt, world)) return true;
    o.human.group.rotation.y = Math.atan2(w.x - o.x, w.z - o.z);
    o.human.animate(0, dt);
    this.witnesses.question(w, { x: o.x, z: o.z });
    n.askT = (n.askT ?? 0) + dt;
    if (n.askT >= QUESTION_TIME) { this.witnesses.question(w, null, true); n.witness = undefined; n.askT = 0; n.asked = (n.asked ?? 0) + 1; } // Aussage vollständig
    return true;
  }

  private dismiss(n: Investigation) {
    for (const o of n.cops) o.invest = false; // übrige Beamte verhalten sich wieder wie normale Polizisten (verschwinden ohne Fahndung)
  }

  private removeCop(o: Officer) {
    for (const n of this.list) { const k = n.cops.indexOf(o); if (k === 0 || k === 1) n.aid?.[k].stop(); }
    this.scene.remove(o.human.group);
    const k = this.police.officers.indexOf(o);
    if (k >= 0) this.police.officers.splice(k, 1);
  }

  /** Beamten Schritt zum Punkt führen; gibt true, wenn angekommen. */
  /** Aktuelles Gehtempo je Beamter (weich anlaufen und vor dem Ziel abbremsen, statt mit festem Tempo zu ruckeln). */
  private pace = new WeakMap<Officer, number>();
  private walk(o: Officer, tx: number, tz: number, dt: number, world: ChunkManager | null, max = WALK): boolean {
    const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
    if (d < 0.35) { this.pace.set(o, 0); o.human.animate(0, dt); return true; }
    const v0 = this.pace.get(o) ?? 0, goal = Math.min(max, 0.4 + Math.sqrt(2 * 3 * d));
    const v = v0 + Math.max(-6 * dt, Math.min(3.5 * dt, goal - v0));
    this.pace.set(o, v);
    // Körper dreht weich ein (höchstens 7 rad/s), gegangen wird nur in etwa Blickrichtung
    const want = Math.atan2(dx, dz); let diff = want - o.human.group.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    o.human.group.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), 7 * dt);
    const k = Math.abs(diff) > 1.2 ? 0.3 : 1, step = Math.min(d, v * k * dt);
    o.x += (dx / d) * step; o.z += (dz / d) * step;
    o.human.group.position.set(o.x, groundHeight(o.x, o.z), o.z);
    if (world) { world.resolveCollisions(o.human.group.position, 0.45); o.x = o.human.group.position.x; o.z = o.human.group.position.z; }
    o.human.animate(v * k, dt);
    return false;
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    for (let i = this.lingering.length - 1; i >= 0; i--) { const l = this.lingering[i]; l.c.update(dt); if ((l.t -= dt) <= 0) { l.c.dispose(); this.lingering.splice(i, 1); } }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i], v = n.cop.vehicle;
      n.t += dt;
      if (!this.vehicles.includes(v) || v.wrecked || Math.hypot(v.x - px, v.z - pz) > 420) { // Wagen weg, zerstört oder weit entfernt
        this.endQuestion(n);
        for (const o of n.cops) this.removeCop(o);
        this.dropCones(n);
        this.police.setBeaconPhase(n.cop, 0);
        n.cop.glowR?.removeFromParent(); n.cop.glowB?.removeFromParent();
        if (this.vehicles.includes(v) && !v.wrecked) { v.group.removeFromParent(); this.vehicles.splice(this.vehicles.indexOf(v), 1); }
        this.list.splice(i, 1);
        continue;
      }
      const lamp = Math.sin(this.flash * 12) > 0 ? 1 : 2;
      if (n.phase === 'drive') {
        this.police.setBeaconPhase(n.cop, lamp);
        // Liegt am Unfallort ein Wrack, weiter hinten halten: der Abschleppwagen braucht dort Platz zum Rangieren
        const stop = this.vehicles.some((o) => o.wrecked && Math.hypot(o.x - n.x, o.z - n.z) < WRECK_NEAR) ? WRECK_STOP : 9;
        // Die letzten Meter am rechten Rand ausrollen, damit neben dem Streifenwagen auch breite Wagen durchkommen
        const far = Math.hypot(n.x - v.x, n.z - v.z);
        if (!n.park && !n.parkT && far < stop + 30 && !isWild(n.x, n.z)) n.park = kerbSpot(v, n.x, n.z, stop, world, this.vehicles);
        let there = false;
        if (n.park && (n.parkT = (n.parkT ?? 0) + dt) < KERB_LIMIT) there = driveToKerb(v, n.drive, n.park, dt, world, this.vehicles);
        else there = driveTo(v, n.drive, n.x, n.z, stop, dt, world, this.vehicles) < stop + 2 && v.speed < 1.5;
        if (there || n.t > 120) {
          n.phase = 'work'; n.t = 0; v.anchored = true; v.vx = 0; v.vz = 0; // steht fest am Tatort
          const s = Math.sin(v.heading), c = Math.cos(v.heading);
          for (const k of [0, 1]) { // Beamte steigen auf der Beifahrerseite aus und gehen zum Tatort
            const o = this.police.spawnOfficerAt(v.x - c * 1.6 + s * (k * 1.2 - 0.6), v.z + s * 1.6 + c * (k * 1.2 - 0.6), true);
            o.invest = true;
            n.cops.push(o);
          }
          // Liegt ein Wrack am Unfallort, wird um dieses abgesperrt (Mitte, Größe und Richtung des Wracks)
          const wr = this.vehicles.filter((o) => o.wrecked && Math.hypot(o.x - n.x, o.z - n.z) < WRECK_NEAR + 6).sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z))[0];
          if (wr) { n.x = wr.x; n.z = wr.z; }
          n.spots = [{ x: n.x + 0.9, z: n.z + 0.4 }, { x: n.x - 1.4, z: n.z - 0.8 }];
          if (Cordon) {
            n.cordon = wr
              ? new Cordon(n.x, n.z, groundHeight(n.x, n.z), wr.spec.width / 2 + 4.4, wr.spec.length / 2 + 3.4, wr.heading, { x: v.x, z: v.z }, v)
              : new Cordon(n.x, n.z, groundHeight(n.x, n.z), 5, 5, 0, { x: v.x, z: v.z }, v);
            this.scene.add(n.cordon.group);
          }
        }
      } else if (n.phase === 'work') {
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.police.setBeaconPhase(n.cop, lamp);
        let alive = 0;
        const c = n.cordon;
        // Gefallener Beamter: nach kurzer Zeit steigt ein Ersatz aus dem Streifenwagen und baut die Absperrung weiter auf
        const repl = n.repl ??= [0, 0], replT = n.replT ??= [0, 0];
        let pending = false;
        for (const k of [0, 1]) {
          if (n.cops[k] && this.police.officers.includes(n.cops[k]) && n.cops[k].hp > 0) { replT[k] = 0; continue; }
          if (!n.cops[k] || repl[k] >= 1) continue;
          pending = true;
          if ((replT[k] += dt) >= REPLACE_AFTER) {
            const s = Math.sin(v.heading), cs = Math.cos(v.heading);
            const o = this.police.spawnOfficerAt(v.x - cs * 1.6 + s * (k * 1.2 - 0.6), v.z + s * 1.6 + cs * (k * 1.2 - 0.6), true);
            o.invest = true; n.cops[k] = o; repl[k]++; replT[k] = 0;
          }
        }
        const walk: WalkFn = (w, tx, tz, wdt) => this.walk(w as Officer, tx, tz, wdt, world);
        const run: WalkFn = (w, tx, tz, wdt) => this.walk(w as Officer, tx, tz, wdt, world, AID_SPEED);
        // Befragt wird vom zweiten Beamten; fällt er aus, übernimmt der erste
        const asker = [n.cops[1], n.cops[0]].find((o) => o && o.state === 'run' && this.police.officers.includes(o));
        const hurt = this.desk.casualties?.(n.x, n.z, AID_REACH) ?? [], aid = n.aid ??= [new FirstAid(), new FirstAid()];
        n.cops.forEach((o, k) => {
          if ((k === 0 || k === 1) && (o.hp <= 0 || o.state !== 'run')) aid[k].stop();
          if (!this.police.officers.includes(o) || o.hp <= 0) return;
          alive++;
          if (o.state !== 'run') return;
          if (k === 0 && aid[0].drive(o, dt, run, hurt)) return; // Verletzte gehen vor
          if (c && !c.done && k < 2) { c.driveFor(k as 0 | 1, o, dt, walk, k === 1 && !!aid[0].target); return; } // erst absperren
          if (k === 1 && !n.witness && aid[1].drive(o, dt, run, hurt)) return; // Ort gesichert: hilft beim nächsten Verletzten
          if (o === asker && c?.done && this.questionWitness(n, o, dt, world)) { o.human.crouch(0); return; } // befragt einen Zeugen
          if (k === 0) { // untersucht den Tatort kniend
            const here = this.walk(o, n.spots[0].x, n.spots[0].z, dt, world);
            if (here) {
              const fx = n.x - o.x, fz = n.z - o.z;
              if (Math.hypot(fx, fz) > 0.2) o.human.group.rotation.y = Math.atan2(fx, fz);
              o.human.crouch(0.85);
            }
          } else if (c) c.drive(1, o, dt, walk); // steht an der Absperrung Wache
        });
        if (c) {
          if (!c.done && ((alive < 2 && !pending) || n.t > 75)) c.placeAll(); // endgültig ausgefallen (kein Ersatz mehr) oder aufgehalten: Rest steht sofort
          c.update(dt);
          if (c.done) n.secured = (n.secured ?? 0) + dt;
        }
        const busy = aid.some((a) => a.target) || !!n.witness || (!!this.witnesses && this.witnesses.witnessesAt(n.x, n.z, WITNESS_REACH).length > 0); // erst alle Zeugen befragen
        if (((n.secured ?? 0) > INVESTIGATE_TIME * 0.6 && !busy) || (n.t > 120 && !n.witness) || n.t > 180 || (alive === 0 && !pending)) { this.endQuestion(n); n.phase = 'back'; n.t = 0; for (const [k, o] of n.cops.entries()) { o.human.crouch(0); if (k < 2) aid[k].stop(o); } }
      } else if (n.phase === 'back') {
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.police.setBeaconPhase(n.cop, lamp);
        if (n.cordon) { // Beamte sammeln Kegel, Ständer und Band ein und räumen alles in den Kofferraum
          const ws = n.cops.filter((o) => this.police.officers.includes(o) && o.hp > 0 && o.state === 'run');
          const packed = n.cordon.pack(ws, dt, (w, tx, tz, wdt) => this.walk(w as Officer, tx, tz, wdt, world));
          n.cordon.update(dt);
          if (!packed && n.t < PACK_LIMIT) continue;
          this.dropCones(n, !ws.length); // ohne Beamte bleibt alles noch kurz stehen
          for (const o of ws) { o.human.crouch(0); o.human.grip(0); }
          n.t = 0;
        }
        let waiting = 0;
        for (const o of n.cops) {
          if (!this.police.officers.includes(o) || o.state !== 'run') continue;
          if (this.walk(o, v.x, v.z, dt, world) || Math.hypot(o.x - v.x, o.z - v.z) < 2.2) { this.removeCop(o); } else waiting++;
        }
        if (waiting === 0 || n.t > 20) { for (const o of n.cops) if (this.police.officers.includes(o)) this.removeCop(o); n.phase = 'leave'; n.t = 0; }
      } else {
        if (!n.away) {
          // Abfahrt gestaffelt: rollen am Ort schon zwei Wagen (andere Einsatzwagen rücken ab oder kommen an), kurz warten
          if (n.t < LEAVE_WAIT && sceneBusy(v, n.x, n.z, this.vehicles)) { v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); continue; }
          this.police.setBeaconPhase(n.cop, 0); v.anchored = false;
          n.away = { x: v.x + Math.sin(v.heading) * AWAY_DIST, z: v.z + Math.cos(v.heading) * AWAY_DIST }; n.t = 0;
          n.drive = { side: 0, stuckT: 0, reverseT: 0 };
        }
        // Erst vom Unfallort wegfahren wie ein Einsatzwagen (um stehende Wagen herum, nie hineinschieben, langsam),
        // danach wie ein Streifenwagen ohne Fahndung (fährt zur Wache und parkt dort)
        if (Math.hypot(v.x - n.x, v.z - n.z) < SCENE_R + 30 && n.t < AWAY_LIMIT) {
          driveTo(v, n.drive, n.away.x, n.away.z, 4, dt, world, this.vehicles);
          leaveSlow(v, n.x, n.z);
          continue;
        }
        v.careful = false;
        this.police.cops.push(n.cop);
        this.list.splice(i, 1);
      }
    }
  }

  clear() {
    for (const n of this.list) { this.endQuestion(n); for (const o of n.cops) this.removeCop(o); this.dropCones(n); }
    this.list.length = 0;
    for (const l of this.lingering) l.c.dispose();
    this.lingering.length = 0;
  }
}
