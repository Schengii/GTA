/**
 * Bankraub in Bonn (nachgeladen mit `gameplay/bankHeist.ts`): feste Orte statt der Kreuzungen der alten Stadt und die Belagerung. Solange der Spieler
 * im überfallenen Haus ist, umstellen SEK und Streifen die Tür (`Zugriff.belagert`), niemand stürmt. Freigelassene Geiseln laufen zur Absperrung.
 */
import * as THREE from 'three';
import type { HeistOrte, HeistTarget } from '../gameplay/bankHeist';
import type { Objective } from '../gameplay/story';
import { createHuman, randomLook, type Human } from '../npc/human';
import { Way, WayFlag } from './mapFormat';
import { bonnTown } from './region';
import type { Belagert, Zugriff } from './zugriff';

interface P2 { x: number; z: number }
/** Überfallenes Haus: Tür und Richtung nach draußen. */
export interface Tatort extends P2 { nx: number; nz: number }
/** Ziele je Art, bei jeder Runde das nächste; `raub.test.ts` prüft sie an den Kacheln. */
export const ZIELE: Record<'bank' | 'jewelry', readonly Tatort[]> = {
  bank: [{ x: -9888.19, z: -619.98, nx: 1, nz: 0.06 }, { x: -8549.75, z: -845.98, nx: -0.33, nz: -0.95 }, { x: -10099.77, z: -637.32, nx: 0.11, nz: -0.99 }],
  jewelry: [{ x: -9958.34, z: -408.19, nx: 0.85, nz: 0.52 }, { x: -9790.04, z: -314.27, nx: 0.28, nz: 0.96 }],
};
/** Abstellplatz: die nächste Straße vor der Tür (Busspuren, Tunnel und Brücken zählen nicht). */
export function abstellplatz(b: P2): P2 {
  const s = bonnTown.map?.drive.snap(b.x, b.z, 200, (w) => w.cls >= Way.bundes && w.cls <= Way.zufahrt && !(w.flags & (WayFlag.tunnel | WayFlag.bruecke | WayFlag.bus | WayFlag.privat))); return s ? { x: s.x, z: s.z } : { x: b.x, z: b.z };
}
export const BONN_RAUB: HeistOrte = {
  contact: { x: -10543, z: -812 }, hideout: { x: -11903, z: -895 }, car: { x: -10537.5, z: -815, h: 0 }, van: { x: -9884, z: -629, h: Math.PI / 2 }, drop: abstellplatz, belagerung: true,
  ziel: (t: HeistTarget, runde: number) => (t === 'convoy' ? null : ZIELE[t][runde % ZIELE[t].length]),
};
/** Ausgang des Kellers: Gehweg hinter dem Häuserblock, ohne Sicht auf die Tür. */
export function kellerausgang(b: Tatort, gehweg: (x: number, z: number) => P2, frei: (x: number, z: number) => boolean, sicht: (ax: number, az: number, bx: number, bz: number) => boolean): P2 | null {
  const a0 = Math.atan2(-b.nx, -b.nz); let ersatz: P2 | null = null;
  for (const r of [75, 95, 60, 120]) for (const w of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35]) {
    const p = gehweg(b.x + Math.sin(a0 + w) * r, b.z + Math.cos(a0 + w) * r), d = Math.hypot(p.x - b.x, p.z - b.z); if (d < 45 || d > 160 || !frei(p.x, p.z)) continue;
    if (!sicht(b.x + b.nx * 6, b.z + b.nz * 6, p.x, p.z)) return p; ersatz ??= p;
  }
  return ersatz;
}

export interface BelagerungEnv {
  scene: THREE.Object3D; boden(x: number, z: number): number; frei(x: number, z: number, r: number): boolean;
  zugriff(): Zugriff | null;
  /** Fahndung wach halten: Die Polizei weiß, wo der Spieler ist. */ halten(x: number, z: number): void;
}
interface Geisel { h: Human; x: number; z: number; weg: P2; t: number; warten: number }
/** So lange (s) schweigen nach der Freilassung die Waffen. */
export const WAFFENRUHE = 14;

export class Belagerung {
  /** Geiseln auf dem Weg zur Absperrung. */ readonly geiseln: Geisel[] = [];
  private ort: Belagert | null = null; private ruhe = 0;
  constructor(private env: BelagerungEnv) {}
  get aktiv() { return this.ort !== null; }
  /** Je Bild: `ziel` ist das laufende Ziel des Raubs, `drin`: Spieler im Gebäude. */
  update(dt: number, ziel: Objective | null, tatort: Tatort | null, drin: boolean, stars: number) {
    const z = this.env.zugriff(), steht = !!tatort && drin && stars > 0 && (!!this.ort || ziel?.type === 'hold' || ziel?.type === 'choice'); /* bis er durch die Tür geht */ this.ruhe = stars ? Math.max(0, this.ruhe - dt) : 0;
    if (steht) { this.ort ??= { ...tatort!, frei: (x, q) => this.env.frei(x, q, 0.6) }; this.env.halten(tatort!.x, tatort!.z); } else if (!this.ruhe) this.ort = null;
    if (z) z.belagert = this.ort;
    for (let i = this.geiseln.length - 1; i >= 0; i--) {
      const g = this.geiseln[i], dx = g.weg.x - g.x, dz = g.weg.z - g.z, d = Math.hypot(dx, dz); g.t += dt; if (g.t < g.warten) continue;
      const v = d > 1 ? 2.6 : 0; if (v) { g.x += (dx / d) * v * dt; g.z += (dz / d) * v * dt; g.h.group.rotation.y = Math.atan2(dx, dz); }
      g.h.group.visible = true; g.h.group.position.set(g.x, this.env.boden(g.x, g.z), g.z); g.h.handsUp(v ? 1 : 0); g.h.animate(v, dt);
      if (g.t > 30) { this.env.scene.remove(g.h.group); this.geiseln.splice(i, 1); }
    }
  }
  /** Durch den Keller entkommen: Draußen merkt es eine Weile niemand. */
  entwischt() { this.ruhe = WAFFENRUHE; }
  /** Vier Geiseln kommen nacheinander heraus; bis sie in Sicherheit sind, schießt niemand. */
  freilassen(o: Tatort) {
    this.ruhe = WAFFENRUHE;
    for (let i = 0; i < 4; i++) {
      const h = createHuman(randomLook()), s = i % 2 ? 1 : -1, weite = 13 + i * 1.5; h.group.visible = false; this.env.scene.add(h.group); let weg = { x: o.x + o.nx * weite, z: o.z + o.nz * weite };
      for (const q of [9, 6, 3, 0]) { const p = { x: o.x + o.nx * weite - o.nz * s * q, z: o.z + o.nz * weite + o.nx * s * q }; if (this.env.frei(p.x, p.z, 0.5)) { weg = p; break; } }
      this.geiseln.push({ h, x: o.x + o.nx * 1.2, z: o.z + o.nz * 1.2, weg, t: 0, warten: i * 1.1 });
    }
  }
}
