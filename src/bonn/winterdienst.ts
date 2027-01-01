/**
 * Winterdienst in Bonn (geladen mit `werktagStart.ts`): Räumfahrzeuge mit Pflug und Streuteller halten die wichtigen Straßen frei, Nebenstraßen bleiben länger weiß; nach dem Schneefall fegen Anlieger den Gehweg
 * (Räumpflicht werktags ab 7, sonntags ab 9 Uhr). Karte und Dringlichkeit in `raeumkarte.ts`, Wagen `Streufahrzeug`, Teile `WD-…` in `einsatz.bin`.
 */
import * as THREE from 'three';
import { strollLook } from '../npc/human';
import { ownRandom } from '../ownRandom';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { schneedecke } from '../world/jahreszeit';
import { SONNTAG, kalender } from '../world/wochentag';
import { Way, WayFlag } from './mapFormat';
import { Raeumkarte, Raeumstand, winterGriff } from './raeumkarte';
import { bonnBelag, bonnHeight } from './region';
import type { BonnTraffic } from './traffic';
import { Arbeiter, Kruemel, rundumMat, stueck } from './werkzeug';

/** Arbeitstempo des Räumfahrzeugs (m/s). */
export const RAEUMEN = { tempo: 9, rechts: 0 } as const;
/** Ab dieser Schneedecke (oder bei Schneefall) fährt der Winterdienst. */
export const AB_DECKE = 0.2;
/** Fegen Anlieger um diese Zeit? Die Pflicht beginnt nach Ende des Schneefalls. */
export const fegezeit = (stunde: number, tag: number, fall: number) => { const ab = tag === SONNTAG ? 9 : 7; return fall < 0.05 && stunde >= ab && stunde < ab + 3; };
const LEUTE = 3, NAH = 38, WEIT = 100, FORT = 140;

class Raeumbild {
  private g = new THREE.Group(); private pflug = stueck('WD-pflug'); private teller = stueck('WD-teller', false); private licht: THREE.Mesh[]; private schnee = new Kruemel(48); private salz = new Kruemel(24); private hoch = 0.34; private rest = 0; private p = new THREE.Vector3(); ax: number; az: number;
  constructor(private scene: THREE.Object3D, readonly v: Vehicle) {
    const l = v.spec.length / 2; this.pflug.position.set(0, 0.96, l + 0.04); this.teller.position.set(0, 0.42, -l + 0.16); this.licht = [-0.9, 0.9].map((x) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 6), rundumMat); m.position.set(x, 2.75, -l + 0.8); return m; });
    this.g.add(this.pflug, this.teller, ...this.licht); v.group.add(this.g); scene.add(this.schnee.mesh, this.salz.mesh); this.ax = v.x; this.az = v.z;
  }
  /** @returns räumt er gerade? */
  update(dt: number, uhr: number, arbeitet: boolean): boolean {
    const { v, p } = this, an = arbeitet && !v.wrecked, rollt = an && v.speed > 1, l = v.spec.length / 2; this.licht.forEach((m, i) => { m.visible = an && (uhr + i * 0.35) % 0.7 < 0.35; });
    this.hoch += Math.max(-dt * 0.3, Math.min(dt * 0.3, (an ? 0 : 0.34) - this.hoch)); this.pflug.position.y = 0.62 + this.hoch; if (an) this.teller.rotation.y += dt * 14; this.schnee.update(dt); this.salz.update(dt);
    if (rollt && this.hoch < 0.05 && (this.rest -= dt) <= 0) {
      this.rest = 0.035; const y = v.group.position.y + 0.02, rx = -Math.cos(v.heading), rz = Math.sin(v.heading); this.g.localToWorld(p.set(-1.35, 0.25, l + 0.3)); this.schnee.wirf(p.x, p.y, p.z, rx * 2.6 + v.vx * 0.5, 1.5, rz * 2.6 + v.vz * 0.5, { farbe: 0xe9eff6, streu: 0.9, g: 7, l: 0.7, s: 2.2, boden: y });
      this.g.localToWorld(p.set(0, 0.45, -l + 0.05)); const a = Math.sin(uhr * 91) * 3; this.salz.wirf(p.x, p.y, p.z, rx * a - v.vx * 0.1, 0.3, rz * a - v.vz * 0.1, { farbe: 0xdfe4e6, streu: 0.8, g: 8, l: 0.5, s: 0.4, boden: y });
    }
    return rollt;
  }
  weg() { this.g.removeFromParent(); for (const k of [this.schnee, this.salz]) { this.scene.remove(k.mesh); k.mesh.dispose(); } }
}

export interface WinterLage { px: number; pz: number; stunde: number; fall: number; fahrzeuge: readonly Vehicle[]; eigener: Vehicle | null }
export class Winterdienst {
  readonly stand = new Raeumstand(); readonly karte: Raeumkarte; readonly leute: Arbeiter[] = []; readonly wagen = new Map<Vehicle, Raeumbild>(); private schnee: Kruemel | null = null; private takt = 0; private uhr = 0; private saat = 1; private an = false;
  constructor(private scene: THREE.Object3D, private city: Pick<ChunkManager, 'pushOutCircle'>, private traffic: BonnTraffic) { this.karte = new Raeumkarte(traffic.roads.graph, bonnHeight); }
  /** Haftung für alle Wagen nach der Stelle des Spielers; `null` ohne Schnee. */
  griff(x: number, z: number, fall: number): number | null { const d = schneedecke(); return this.an && d > 0 ? winterGriff(fall, d, this.karte.frei(x, z)) : null; }
  update(dt: number, u: WinterLage) {
    const decke = schneedecke(), an = decke > 0; if (!an) { if (this.an) this.ende(); return; } this.an = true; this.uhr += dt; const dienst = decke > AB_DECKE || u.fall > 0.05; this.traffic.winter = dienst;
    this.stand.update(dt, u.fall);
    for (const [v, b] of this.wagen) { if (b.update(dt, this.uhr, dienst && (v.aiControlled || v === u.eigener)) && Math.hypot(v.x - b.ax, v.z - b.az) > 1.5) { if (Math.hypot(v.x - b.ax, v.z - b.az) < 20) this.karte.raeume(b.ax, b.az, v.x, v.z); b.ax = v.x; b.az = v.z; } }
    this.fege(dt, u); if ((this.takt -= dt) > 0) return; this.takt = 0.25; this.karte.update(0.25, u.px, u.pz, this.stand.k, u.fall);
    for (const d of this.traffic.drivers) if (d.vehicle.spec.name === 'Streufahrzeug') d.arbeit = dienst ? RAEUMEN : null;
    const da = new Set(u.fahrzeuge.filter((v) => v.spec.name === 'Streufahrzeug' && Math.hypot(v.x - u.px, v.z - u.pz) < 190)); for (const v of da) if (!this.wagen.has(v)) this.wagen.set(v, new Raeumbild(this.scene, v)); for (const [v, b] of this.wagen) if (!da.has(v)) { b.weg(); this.wagen.delete(v); }
    if (dienst && fegezeit(u.stunde, kalender.tag, u.fall)) { if (this.leute.length < LEUTE) this.stelle(u); } else for (const a of this.leute) if (Math.hypot(a.x - u.px, a.z - u.pz) > NAH) this.schicke(a);
  }
  /** Ein Anlieger tritt außer Nähe vors Haus. */
  private stelle(u: WinterLage) {
    const net = this.traffic.roads, l = net.graph.near(u.px, u.pz, WEIT); if (!l.length) return; const e = l[Math.floor(((this.saat++ * 0.7548) % 1) * l.length)];
    const w = net.graph.ways[net.graph.edges[e].way], len = net.graph.edges[e].len; if (w.cls < Way.bundes || w.cls > Way.wohn || len < 24 || w.flags & (WayFlag.bruecke | WayFlag.tunnel | WayFlag.rampe)) return;
    for (const lane of [e * 2, e * 2 + 1]) {
      const p = net.at(lane, 8 + (len - 16) * ((this.saat * 0.618) % 1)), rand = w.w / 20 + 1.3, x = p.x - p.tz * rand, z = p.z + p.tx * rand, d = Math.hypot(x - u.px, z - u.pz); if (d < NAH || d > WEIT || bonnBelag(x, z) !== 1 || this.city.pushOutCircle(x, z, 0.5) || this.leute.some((a) => Math.hypot(a.x - x, a.z - z) < 14)) continue;
      const a = new Arbeiter(this.scene, 'WT-besen', 'fegen', this.saat * 1.7, { vest: undefined, ...ownRandom(() => strollLook()), shorts: false, shortSleeves: false }); a.stell(x, groundHeight(x, z), z, Math.atan2(p.tx, p.tz)); this.leute.push(a); return;
    }
  }
  private schicke(a: Arbeiter) { a.weg(); this.leute.splice(this.leute.indexOf(a), 1); }
  private fege(dt: number, u: WinterLage) {
    const w = u.eigener; if (this.leute.length && !this.schnee) { this.schnee = new Kruemel(20, true); this.scene.add(this.schnee.mesh); } this.schnee?.update(dt);
    for (const a of [...this.leute]) {
      const d = Math.hypot(a.x - u.px, a.z - u.pz); if (d > FORT) { this.schicke(a); continue; } if (w && w.speed > 5 && Math.hypot(a.x - w.x, a.z - w.z) < 5 && !a.flucht) this.flieht(a, w.x, w.z);
      const f = a.flucht; if (f) { f.rest -= dt; const nx = a.x + f.x * 4.4 * dt, nz = a.z + f.z * 4.4 * dt; if (f.rest <= 0) { this.schicke(a); continue; } if (!this.city.pushOutCircle(nx, nz, 0.35)) a.stell(nx, groundHeight(nx, nz, a.y + 1), nz, Math.atan2(f.x, f.z)); }
      else if (d < 40 && a.t % 1.5 < 0.05) { const s = Math.sin(a.ry), c = Math.cos(a.ry); this.schnee!.wirf(a.x + s * 0.8, a.y + 0.05, a.z + c * 0.8, s * 1.6, 0.6, c * 1.6, { farbe: 0xe9eff6, streu: 0.6, g: 5, l: 0.7, s: 0.9, boden: a.y + 0.01 }); }
      a.update(dt, this.uhr, d);
    }
  }
  private flieht(a: Arbeiter, x: number, z: number) { const l = Math.hypot(a.x - x, a.z - z) || 1; a.flucht = { x: (a.x - x) / l, z: (a.z - z) / l, rest: 7 }; }
  schreck(x: number, z: number, r = 40) { for (const a of this.leute) if (!a.flucht && Math.hypot(a.x - x, a.z - z) < r) this.flieht(a, x, z); }
  private ende() { this.an = false; this.traffic.winter = false; for (const a of [...this.leute]) this.schicke(a); for (const b of this.wagen.values()) b.weg(); this.wagen.clear(); for (const d of this.traffic.drivers) if (d.vehicle.spec.name === 'Streufahrzeug') d.arbeit = null; this.karte.aus(); }
  neu() { for (const a of [...this.leute]) this.schicke(a); }
}
