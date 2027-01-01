/**
 * Stadtreinigung in Bonn (nachgeladen mit `werktag.ts`): Vor jedem Müllsammelfahrzeug stehen Tonnen am Bordstein; seine Mannschaft leert sie wie in der
 * Spielstadt (`traffic/refuse.ts`). Kehrmaschinen fahren langsam am rechten Rand, Tellerbesen, Wassernebel und Rundumlicht laufen mit.
 */
import * as THREE from 'three';
import { RefuseRounds, wheelieBin } from '../traffic/refuse';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { type Collider, groundHeight } from '../world/city';
import { werktags } from '../world/wochentag';
import { Way, WayFlag } from './mapFormat';
import { bonnBelag } from './region';
import type { BonnDriver } from './traffic';
import type { TrafficNet } from './trafficNet';
import { Kruemel, rundumMat, stueck } from './werkzeug';

/** Deckel je Abfuhr: Restmüll, Bio, Papier, gelbe Tonne (übliche Farben); je Straße kommt eine Sorte dran. */
const SORTEN = [0x4a4f55, 0x6b4326, 0x2b5a9c, 0xd9ab00] as const;
/** Abstand der Tonnenreihen (m), Reihen höchstens, Mindestabstand zum Spieler beim Aufstellen, Entfernen. */
const ALLE = 36, REIHEN = 9, WEIT = 42, FORT = 230;
/** Arbeitstempo der Kehrmaschine (m/s) und wie weit sie nach rechts rückt. */
export const KEHREN = { tempo: 2.8, rechts: 0.9 } as const;
type Stadt = Pick<ChunkManager, 'extraColliders' | 'pushOutCircle'>;
interface Reihe { x: number; z: number; ry: number; lids: number[]; group: THREE.Group; cols: Collider[]; key: string }
const farbe = (name: string) => { let h = 7; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0; return SORTEN[h % SORTEN.length]; };

/** Plätze für Tonnen entlang eines Straßenstücks (rein, testbar): Weg in Fahrtrichtung und Lage am rechten Bordstein. */
export function tonnenPlaetze(net: TrafficNet, lane: number): { s: number; x: number; z: number; ry: number; tx: number; tz: number }[] {
  const e = net.graph.edges[lane >> 1], w = net.way(lane), out: ReturnType<typeof tonnenPlaetze> = []; if (w.cls < Way.haupt || w.cls > Way.wohn || w.flags & (WayFlag.bruecke | WayFlag.tunnel | WayFlag.kreisel | WayFlag.rampe) || e.len < 40) return out;
  const rand = w.w / 20 + 0.6; for (let s = 20; s < e.len - 18; s += ALLE) { const p = net.at(lane, s); out.push({ s, x: p.x - p.tz * rand, z: p.z + p.tx * rand, ry: Math.atan2(p.tz, -p.tx), tx: p.tx, tz: p.tz }); } return out;
}

class Kehrbild {
  private g = new THREE.Group(); private teller = [stueck('WT-teller', false), stueck('WT-teller', false)]; private licht: THREE.Mesh; private nebel = new Kruemel(16, true); private w = 0; private rest = 0; private p = new THREE.Vector3();
  constructor(private scene: THREE.Object3D, readonly v: Vehicle) { this.teller.forEach((t, i) => { t.position.set(i ? 0.5 : -0.5, 0.14, 2.0); this.g.add(t); }); this.licht = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 6), rundumMat); this.licht.position.set(0, 2.11, 0.36); this.g.add(this.licht); v.group.add(this.g); scene.add(this.nebel.mesh); }
  update(dt: number, uhr: number) {
    const { v } = this, an = !v.wrecked && (v.aiControlled || v.speed > 0.4); this.licht.visible = an && uhr % 0.8 < 0.4; if (an) this.w += dt * 7.5; this.teller[0].rotation.y = this.w; this.teller[1].rotation.y = -this.w; this.nebel.update(dt);
    if (an && v.speed > 0.3 && (this.rest -= dt) <= 0) { this.rest = 0.09; for (const s of [-0.75, 0.75]) { this.g.localToWorld(this.p.set(s, 0.32, 2.35)); this.nebel.wirf(this.p.x, this.p.y, this.p.z, v.vx * 0.8, 0.5, v.vz * 0.8, { farbe: 0xc4d2d8, streu: 0.6, g: 3, l: 0.4, s: 0.4, boden: v.group.position.y + 0.02 }); } }
  }
  weg() { this.g.removeFromParent(); this.scene.remove(this.nebel.mesh); this.nebel.mesh.dispose(); }
}

export interface ReinigungsLage { px: number; pz: number; stunde: number; fahrer: readonly BonnDriver[]; eigener: Vehicle | null }
export class Stadtreinigung {
  readonly reihen: Reihe[] = []; private runden: RefuseRounds; private leer = new Set<string>(); private kehrer = new Map<Vehicle, Kehrbild>(); private takt = 0; private uhr = 0;
  constructor(private scene: THREE.Object3D, private city: Stadt, private net: TrafficNet) { this.runden = new RefuseRounds(scene, (x, z) => groundHeight(x, z)); }
  get mannschaften() { return this.runden.rounds; }
  /** Dieselbe Auskunft wie `ChunkManager` in der Spielstadt. */
  private leihe = {
    furnitureNear: (x: number, z: number, r: number) => this.reihen.filter((q) => !this.leer.has(q.key) && Math.hypot(q.x - x, q.z - z) < r),
    lendFurniture: (x: number, z: number) => { const q = this.reihen.find((o) => Math.hypot(o.x - x, o.z - z) < 0.1); if (!q) return null; q.group.visible = false; this.hart(q, false); return () => { q.group.visible = true; this.hart(q, true); this.leer.add(q.key); }; },
  };
  private hart(q: Reihe, an: boolean) { const l = this.city.extraColliders; if (an) l.push(...q.cols); else for (const c of q.cols) { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); } }
  private stelle(lane: number, nr: number, p: ReturnType<typeof tonnenPlaetze>[number]) {
    const key = `${lane}:${nr}`, n = 3 + ((lane + nr) % 2), plaetze = Array.from({ length: n }, (_, k) => { const o = (k - (n - 1) / 2) * 0.68; return { x: p.x + p.tx * o, z: p.z + p.tz * o }; }); if (plaetze.some((q) => bonnBelag(q.x, q.z) !== 1 || this.city.pushOutCircle(q.x, q.z, 0.3))) { this.leer.add(key); return; }
    const lid = farbe(this.net.way(lane).name), group = new THREE.Group(), cols: Collider[] = []; for (const q of plaetze) { const b = wheelieBin(lid), y = groundHeight(q.x, q.z); b.group.position.set(q.x, y, q.z); b.group.rotation.y = p.ry; group.add(b.group); cols.push({ x: q.x, z: q.z, r: 0.3, h: 1, y } as Collider); }
    this.scene.add(group); const r: Reihe = { x: p.x, z: p.z, ry: p.ry, lids: plaetze.map(() => lid), group, cols, key }; this.reihen.push(r); this.hart(r, true);
  }
  private raeume(q: Reihe) { this.scene.remove(q.group); this.hart(q, false); this.reihen.splice(this.reihen.indexOf(q), 1); }

  update(dt: number, u: ReinigungsLage) {
    this.uhr += dt; const muell = u.fahrer.filter((d) => d.vehicle.spec.name === 'Müllsammelfahrzeug' && !d.vehicle.wrecked);
    if ((this.takt -= dt) <= 0) {
      this.takt = 0.5; const da = new Set<Vehicle>(); for (const d of u.fahrer) if (d.vehicle.spec.name === 'Kehrmaschine') { d.arbeit = u.stunde >= 5 && u.stunde < 21 ? KEHREN : null; if (Math.hypot(d.vehicle.x - u.px, d.vehicle.z - u.pz) < 150) da.add(d.vehicle); } if (u.eigener?.spec.name === 'Kehrmaschine') da.add(u.eigener);
      for (const v of da) if (!this.kehrer.has(v)) this.kehrer.set(v, new Kehrbild(this.scene, v)); for (const [v, k] of this.kehrer) if (!da.has(v)) { k.weg(); this.kehrer.delete(v); }
      for (const q of [...this.reihen]) if (q.group.visible && Math.hypot(q.x - u.px, q.z - u.pz) > FORT) this.raeume(q);
      if (werktags() && u.stunde >= 6 && u.stunde < 16) for (const d of muell) { if (Math.hypot(d.vehicle.x - u.px, d.vehicle.z - u.pz) > 200) continue; for (const l of d.route.legs) { if (l.s0 === Infinity || l.s0 > d.s + 130) break; tonnenPlaetze(this.net, l.lane).forEach((p, nr) => { const vor = l.s0 + p.s - d.s, key = `${l.lane}:${nr}`; if (vor < 22 || vor > 130 || this.reihen.length >= REIHEN || this.leer.has(key) || Math.hypot(p.x - u.px, p.z - u.pz) < WEIT || this.reihen.some((q) => q.key === key)) return; this.stelle(l.lane, nr, p); }); } }
      if (this.leer.size > 400) this.leer.clear();
    }
    this.runden.update(dt, u.px, u.pz, muell, this.leihe); for (const k of this.kehrer.values()) k.update(dt, this.uhr);
  }
  neu() { this.runden.clear(); for (const q of [...this.reihen]) this.raeume(q); }
}
