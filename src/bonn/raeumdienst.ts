/**
 * Bereitschaft der Stadt in Bonn (nachgeladen mit `werktag.ts`): Ist ein Wrack abgeschleppt, bleiben Öl und Splitter liegen. Der orange Wagen kommt, sobald
 * die Polizei ihn über Funk bestellt hat; einer streut Bindemittel, der andere fegt. Erst wenn sie fertig sind, baut die Streife die Absperrung ab.
 */
import * as THREE from 'three';
import { driveRoute, hitsVehicle } from '../traffic/autodrive';
import { spawnOnRoad, type Responder } from '../traffic/responder';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { EINSATZ } from './einsatz';
import { Arbeiter, Kruemel, greife, rundumMat } from './werkzeug';

/** Dauer (s): Streuen, Einwirken und Fegen; längste Anfahrt, bis ein Wagen näher startet, und bis abgebrochen wird. */
export const STREUEN = 7, FEGEN = 10, NAEHER = 40, AUFGABE = 90;
/** Höchstens so viele Einsätze zugleich; so lange (s) wartet ein Auftrag auf den Funkspruch. */
const ZUGLEICH = 2, OHNE_FUNK = 25;
export type RaeumPhase = 'bestellt' | 'fahrt' | 'hin' | 'arbeit' | 'zurueck' | 'ab';
export interface RaeumAuftrag {
  einsatz: object; x: number; z: number; phase: RaeumPhase; t: number; /** Bestellung ist durchgesprochen */ los: boolean; /** Fahrbahn ist sauber (auch, wenn abgebrochen wurde) */ sauber: boolean;
  r: Responder | null; leute: Arbeiter[]; lampen: THREE.Mesh[]; oel: THREE.Mesh; pulver: THREE.Mesh; kruemel: Kruemel | null; versuche: number; naeher: boolean;
}
/** So weit (m) hinter dem Wagen steigen sie aus und ein. */
const HINTEN = 0.9;
const rand = (a: number, s: number) => 1 + 0.16 * Math.sin(a * 3 + s) + 0.1 * Math.sin(a * 5 - s * 1.7);
const oelMat = new THREE.MeshLambertMaterial({ color: 0x0b0c0e, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
const pulverMat = new THREE.MeshLambertMaterial({ color: 0xc9b48e, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
/** Fleck mit unregelmäßigem Rand, liegt auf dem Gelände. */
function fleck(x: number, z: number, r: number, mat: THREE.Material, saat: number, hoch: number): THREE.Mesh {
  const n = 26, y0 = groundHeight(x, z), pos = [0, hoch, 0]; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, q = r * rand(a, saat), px = Math.cos(a) * q * 1.25, pz = Math.sin(a) * q; pos.push(px, groundHeight(x + px, z + pz, y0 + 0.5) - y0 + hoch, pz); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(Array.from({ length: n }, (_, k) => [0, ((k + 1) % n) + 1, k + 1]).flat()); g.computeVertexNormals();
  const m = new THREE.Mesh(g, (mat as THREE.MeshLambertMaterial).clone()); m.position.set(x, y0, z); return m;
}
/** Muster für das Vorbereiten der Shader. */
export function raeumMuster(): THREE.Group { const g = new THREE.Group(), b = new THREE.BoxGeometry(0.01, 0.01, 0.01); g.add(new THREE.Mesh(b, oelMat)); return g; }

export class Raeumdienst {
  readonly auftraege: RaeumAuftrag[] = []; private uhr = 0; private abfahrt: Responder[] = []; private p = new THREE.Vector3();
  constructor(private scene: THREE.Scene, private vehicles: Vehicle[]) {}
  /** Das Wrack ist weg: Öl und Splitter liegen da. `los` erst nach dem Funkspruch (`bestelle`). */
  verschmutzt(einsatz: object, x: number, z: number) {
    if (this.auftraege.some((a) => a.einsatz === einsatz)) return; const oel = fleck(x, z, 1.5, oelMat, x + z, 0.03), pulver = fleck(x, z, 1.75, pulverMat, x - z, 0.04); pulver.visible = false; this.scene.add(oel, pulver);
    this.auftraege.push({ einsatz, x, z, phase: 'bestellt', t: 0, los: false, sauber: false, r: null, leute: [], lampen: [], oel, pulver, kruemel: null, versuche: 0, naeher: false });
  }
  bestelle(einsatz: object) { const a = this.auftraege.find((q) => q.einsatz === einsatz); if (a) a.los = true; }
  auftrag(einsatz: object) { return this.auftraege.find((q) => q.einsatz === einsatz) ?? null; }

  private wagen(a: RaeumAuftrag, px: number, pz: number, nah: boolean) {
    const r = spawnOnRoad(this.scene, this.vehicles, EINSATZ.Bereitschaftswagen, a.x, a.z, px, pz, undefined, nah ? [45, 65] : [70, 110]); if (!r) return false;
    a.r = r; r.v.disposable = false; const s = EINSATZ.Bereitschaftswagen; a.lampen = [-1, 1].flatMap((k) => [s.length / 2 - 1.95, -s.length / 2 + 0.62].map((z) => { const m = new THREE.Mesh(LAMPE, rundumMat); m.position.set(k * 0.62, 2.47, z); r.v.group.add(m); return m; })); return true;
  }
  private entferne(r: Responder) { this.scene.remove(r.v.group); const i = this.vehicles.indexOf(r.v); if (i >= 0) this.vehicles.splice(i, 1); }
  private leuteWeg(a: RaeumAuftrag) { for (const l of a.leute) l.weg(); a.leute = []; if (a.kruemel) { this.scene.remove(a.kruemel.mesh); a.kruemel.mesh.dispose(); a.kruemel = null; } }
  private loesche(a: RaeumAuftrag) { this.leuteWeg(a); a.sauber = true; for (const m of [a.oel, a.pulver]) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } this.auftraege.splice(this.auftraege.indexOf(a), 1); }
  private ab(a: RaeumAuftrag) { if (a.r && this.vehicles.includes(a.r.v) && !a.r.v.wrecked && a.r.v.aiControlled) { a.r.v.anchored = false; a.r.age = 0; a.r.from = { x: a.x, z: a.z }; this.abfahrt.push(a.r); } for (const m of a.lampen) m.removeFromParent(); a.lampen = []; }
  /** Der Spieler übernimmt den Wagen. */
  release(v: Vehicle) { for (const a of [...this.auftraege]) if (a.r?.v === v) { v.aiControlled = v.disposable = v.anchored = false; a.r = null; for (const m of a.lampen) m.removeFromParent(); this.loesche(a); } const i = this.abfahrt.findIndex((r) => r.v === v); if (i >= 0) this.abfahrt.splice(i, 1); }
  neu() { for (const a of [...this.auftraege]) { if (a.r) this.entferne(a.r); this.loesche(a); } for (const r of this.abfahrt.splice(0)) this.entferne(r); }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.uhr += dt; const blink = this.uhr % 0.7 < 0.38;
    for (const a of [...this.auftraege]) {
      a.t += dt; const weit = Math.hypot(a.x - px, a.z - pz) > 320, v = a.r?.v; if (weit || (v && (!this.vehicles.includes(v) || v.wrecked))) { if (a.r && weit) this.entferne(a.r); this.loesche(a); continue; }
      a.lampen.forEach((m, i) => { m.visible = blink === (i % 2 === 0); });
      if (a.phase === 'bestellt') {
        if (!a.los && a.t < OHNE_FUNK) continue; if (this.auftraege.filter((q) => q.r).length >= ZUGLEICH) continue;
        if (this.wagen(a, px, pz, false)) { a.phase = 'fahrt'; a.t = 0; } else if (++a.versuche > 60) this.loesche(a); continue;
      }
      if (!v) { this.loesche(a); continue; }
      if (a.phase === 'fahrt') {
        const d = driveRoute(v, a.r!, a.x, a.z, 9, dt, world, this.vehicles);
        if (a.t > NAEHER && !a.naeher && d > 60) { a.naeher = true; const alt = a.r!; for (const m of a.lampen) m.removeFromParent(); if (this.wagen(a, px, pz, true)) this.entferne(alt); else for (const m of a.lampen) alt.v.group.add(m); continue; }
        if ((d < 16 && v.speed < 1) || (d < 45 && a.t > 25 && v.speed < 0.3) || a.t > AUFGABE) { if (d > 60) { this.entferne(a.r!); a.r = null; this.loesche(a); continue; } a.phase = 'hin'; a.t = 0; v.anchored = true; v.vx = v.vz = 0; this.steigAus(a, v); }
        continue;
      }
      v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); this.arbeite(a, v, dt, px, pz); a.kruemel?.update(dt);
      if (a.phase === 'ab') { this.ab(a); a.r = null; this.loesche(a); }
    }
    for (let i = this.abfahrt.length - 1; i >= 0; i--) { // zurück zum Bauhof; außer Sicht verschwindet er
      const r = this.abfahrt[i]; r.age += dt; const d = driveRoute(r.v, r, r.origin.x, r.origin.z, 4, dt, world, this.vehicles), fern = Math.hypot(r.v.x - px, r.v.z - pz);
      if (r.v.wrecked || !this.vehicles.includes(r.v)) { this.abfahrt.splice(i, 1); continue; } if ((d < 12 && fern > 60) || r.age > 45 || fern > 200) { this.entferne(r); this.abfahrt.splice(i, 1); }
    }
  }

  private steigAus(a: RaeumAuftrag, v: Vehicle) {
    const s = Math.sin(v.heading), c = Math.cos(v.heading), l = v.spec.length / 2 + HINTEN;
    a.leute = [new Arbeiter(this.scene, 'WT-schaufel', 'schaufeln', a.x + 1.3), new Arbeiter(this.scene, 'WT-besen', 'fegen', a.z + 2.7)]; a.leute.forEach((q, i) => { const o = i ? 0.55 : -0.55, x = v.x - s * l + c * o, z = v.z - c * l - s * o; q.stell(x, groundHeight(x, z), z, v.heading); });
    a.kruemel = new Kruemel(24, true); this.scene.add(a.kruemel.mesh);
  }
  /** Geht mit dem Werkzeug in der Hand; wahr am Ziel. */
  private geh(q: Arbeiter, x: number, z: number, dt: number, d: number): boolean {
    const dx = x - q.x, dz = z - q.z, l = Math.hypot(dx, dz); if (l < 0.12) return true; const st = Math.min(l, 1.5 * dt); let nx = q.x + (dx / l) * st, nz = q.z + (dz / l) * st;
    if (hitsVehicle(nx, nz, 0.3, this.vehicles)) { const w = 1.7 * dt; nx = q.x - (dz / l) * w + (dx / l) * st * 0.3; nz = q.z + (dx / l) * w + (dz / l) * st * 0.3; } // um den Wagen herum
    q.stell(nx, groundHeight(nx, nz, q.y + 0.5), nz, Math.atan2(dx, dz)); const { h, werk } = q; h.setFar(d > 24); h.crouch(0); h.animate(1.5, dt); werk.visible = true; werk.position.set(-0.34, 0.28, 0.1); werk.rotation.set(0.32, 0, 0.06); if (d < 60) { werk.updateWorldMatrix(true, false); greife(h, 'R', werk.localToWorld(this.p.set(0, 0.62, 0))); } return false;
  }
  private arbeite(a: RaeumAuftrag, v: Vehicle, dt: number, px: number, pz: number) {
    const d = Math.hypot(a.x - px, a.z - pz), h = v.heading, vx = Math.sin(h), vz = Math.cos(h), [streuer, feger] = a.leute;
    if (a.phase === 'hin') { const p = streuer && this.geh(streuer, a.x - vx * 1.9, a.z - vz * 1.9, dt, d), q = feger && this.geh(feger, a.x + vz * 2.3 - vx * 0.4, a.z - vx * 2.3 - vz * 0.4, dt, d); if ((p && q) || a.t > 25) { a.phase = 'arbeit'; a.t = 0; a.pulver.visible = true; streuer.ry = h; feger.ry = h - Math.PI / 2; } }
    else if (a.phase === 'arbeit') {
      const deck = Math.min(1, a.t / STREUEN), weg = Math.max(0, Math.min(1, (a.t - STREUEN) / FEGEN)); (a.pulver.material as THREE.MeshLambertMaterial).opacity = 0.95 * deck * (1 - weg); a.pulver.scale.setScalar(0.35 + 0.65 * deck); (a.oel.material as THREE.MeshLambertMaterial).opacity = 0.8 * (1 - weg * 0.92);
      const seit = Math.sin(a.t * 0.5) * 0.9; streuer.stell(a.x - vx * 1.9 + vz * seit, groundHeight(streuer.x, streuer.z, streuer.y + 0.5), a.z - vz * 1.9 - vx * seit, h); feger.stell(a.x + vz * (2.3 - weg * 1.4) + vx * seit, groundHeight(feger.x, feger.z, feger.y + 0.5), a.z - vx * (2.3 - weg * 1.4) + vz * seit, h - Math.PI / 2); streuer.tempo = feger.tempo = 0.4;
      for (const q of a.leute) q.update(dt, this.uhr, d);
      if (d < 60 && a.kruemel) { const n = Math.floor(this.uhr * 60) % 4; if (deck < 1 && n === 0) a.kruemel.wirf(a.x - vx, a.oel.position.y + 0.7, a.z - vz, vx * 1.4, 0.4, vz * 1.4, { farbe: 0xc9b48e, streu: 0.9, l: 0.6, s: 0.5, boden: a.oel.position.y + 0.02 }); if (weg > 0 && weg < 1 && n === 0) { feger.spitze(this.p); a.kruemel.wirf(this.p.x, feger.y + 0.04, this.p.z, -vz * 1.2, 0.4, vx * 1.2, { farbe: 0xb09a74, streu: 0.6, g: 5, l: 0.6, s: 0.6, boden: feger.y + 0.01 }); } }
      if (a.t > STREUEN + FEGEN) { a.phase = 'zurueck'; a.t = 0; a.sauber = true; a.oel.visible = a.pulver.visible = false; }
    } else if (a.phase === 'zurueck') { const l = v.spec.length / 2 + HINTEN; const da = a.leute.map((q, i) => { const o = i ? 0.55 : -0.55; return this.geh(q, v.x - vx * l + vz * o, v.z - vz * l - vx * o, dt, d); }); a.kruemel?.update(0); if (da.every(Boolean) || a.t > 20) { this.leuteWeg(a); a.phase = 'ab'; } }
  }
}
const LAMPE = new THREE.SphereGeometry(0.1, 10, 6);
