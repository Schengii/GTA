/**
 * GSG 9 kommt ab 5 Sternen mit dem Hubschrauber: Er schwebt über einer freien Stelle nahe dem Gesuchten, zwei Taue fallen, vier Beamte
 * rutschen nacheinander herunter (Fast-Rope), landen in der Hocke und bilden einen Trupp (`zugriff.ts`); dann dreht er ab.
 */
import * as THREE from 'three';
import type { PoliceHeli } from '../npc/helicopter';
import type { Human } from '../npc/human';
import type { Officer, PoliceManager } from '../npc/police';
import { pose, type Arm } from '../npc/pose';
import { gearGeometry, gearMat } from '../traffic/gearModels';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { bonnTown } from './region';

/** Schwebehöhe über Grund (m), Tempo am Tau (m/s), Abstand zweier Beamter (s), Leute, Wartezeit nach dem fünften Stern und zwischen zwei Anflügen (s). */
export const SCHWEBE = 17, RUTSCH = 5.2, FOLGE = 0.95, LEUTE = 4, WARTEN = 7, PAUSE = 75;
/** Höhe am Tau nach `t` Sekunden: anlaufen, gleiten, kurz vor dem Boden mit Händen und Füßen bremsen. */
export function amTau(t: number, hoehe: number): number { const an = 0.5, s = t < an ? (RUTSCH * t * t) / (2 * an) : RUTSCH * (t - an / 2), rest = hoehe - s; return rest > 1.6 ? rest : Math.max(0, 1.72 * Math.exp(-(1.6 - rest) / 1.72) - 0.12); }

const GRIFF_O: Arm = [-2.45, -0.18, -0.75], GRIFF_U: Arm = [-1.7, -0.22, -1.1];
interface Rutscher { h: Human; o: Officer; seil: 0 | 1; t: number; ab: number }
type Phase = 'anflug' | 'seil' | 'ab';

export class Abseilen {
  phase: Phase | null = null; heli: PoliceHeli | null = null;
  private zeit = 0; private pause = 0; private t = 0; private ort = { x: 0, z: 0, y: 0 }; private kurs = 0; private taue: THREE.Mesh[] = []; private leute: Rutscher[] = []; private los = 0; private trupp: object = {}; private lang = 0;
  /** Meldungen für den Funk. */
  readonly meldungen: ('anflug' | 'abseilen' | 'gelandet')[] = [];
  private neu: typeof PoliceHeli | null = null; private laedt = false;

  update(p: PoliceManager, dt: number, stars: number, x: number, z: number, speed: number, world: ChunkManager | null) {
    this.zeit = stars >= 5 ? this.zeit + dt : 0; this.pause -= dt;
    if (!this.phase) {
      if (stars < 5 || this.zeit < WARTEN || this.pause > 0 || speed > 7 || p.playerHidden || p.searching || p.armyHeli || p.armyCd > 0 || p.officers.filter((o) => o.kraft).length > 8) return;
      if (!this.neu) { if (!this.laedt) { this.laedt = true; void import('../npc/helicopter').then((m) => { this.neu = m.PoliceHeli; }).catch(() => { this.laedt = false; }); } return; }
      const s = this.stelle(x, z, world); if (!s) { this.pause = 4; return; }
      const a = Math.random() * Math.PI * 2, h = this.heli = new this.neu(x + Math.cos(a) * 300, z + Math.sin(a) * 300, true, s.y + 60, 0x1d3a78); h.gast = true; h.onImpact = () => { p.armyCd = 120; p.onHeliCrash.forEach((f) => f(h.x, h.y, h.z, true)); };
      p.armyHeli = h; const szene = p.szene; szene.add(h.group); this.ort = s; this.kurs = Math.atan2(x - s.x, z - s.z) + Math.PI / 2; this.phase = 'anflug'; this.t = 0; this.los = 0; this.trupp = {}; this.meldungen.push('anflug');
      return;
    }
    const h = this.heli; if (!h) { this.ende(); return; } this.t += dt;
    if (h.crashing || !h.alive || p.armyHeli !== h) { this.sturz(); this.ende(); return; }
    const d = h.schwebe(dt, this.ort.x, this.ort.z, this.ort.y + SCHWEBE + (this.phase === 'anflug' ? 3 * Math.min(1, h.distTo(this.ort.x, this.ort.z) / 60) : 0), this.kurs);
    if (this.phase === 'anflug') {
      if (!stars || this.t > 40) { this.abflug(); return; }
      if (d < 1.6) { this.phase = 'seil'; this.t = 0; this.werfen(p); this.meldungen.push('abseilen'); }
    } else if (this.phase === 'seil') {
      this.lang = h.y - 0.6 - this.ort.y; const f = Math.min(1, this.t / 0.9);
      this.taue.forEach((m, i) => { const q = this.seilOrt(i as 0 | 1); m.position.set(q.x, h.y - 0.6, q.z); m.scale.set(1, Math.max(0.01, this.lang * f * f), 1); m.rotation.set(Math.sin(this.t * 1.7 + i) * 0.012, 0, Math.sin(this.t * 1.3 + i * 2) * 0.012); });
      if (this.t > 1.2 && this.los < LEUTE && this.t > 1.2 + this.los * FOLGE) this.springt(p);
      let unten = 0; for (const r of this.leute) if (this.rutscht(r, dt)) unten++;
      if (this.los >= LEUTE && unten === LEUTE) { this.meldungen.push('gelandet'); this.abflug(); }
    }
  }
  private seilOrt(i: 0 | 1) { const h = this.heli!, s = i ? 1 : -1; return { x: h.x + Math.cos(h.heading) * 1.35 * s, z: h.z - Math.sin(h.heading) * 1.35 * s }; }
  /** Freie Fläche 14 bis 26 m vom Gesuchten: Straße, Platz oder Wiese ohne Mauern im Umkreis. */
  private stelle(x: number, z: number, world: ChunkManager | null) {
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, r = 14 + Math.random() * (i < 15 ? 8 : 16), g = bonnTown.map?.drive.snap(x + Math.sin(a) * r, z + Math.cos(a) * r, i < 15 ? 12 : 0.1), q = g ?? { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }, d = Math.hypot(q.x - x, q.z - z);
      if (d < 11 || d > 32 || (world && [0, 1, 2, 3, 4].some((k) => world.pushOutCircle(q.x + (k ? Math.sin(k * 1.57) * 2.2 : 0), q.z + (k ? Math.cos(k * 1.57) * 2.2 : 0), 1)))) continue; return { x: q.x, z: q.z, y: groundHeight(q.x, q.z) };
    }
    return null;
  }
  private werfen(p: PoliceManager) { const g = gearGeometry('Abseiltau') ?? new THREE.CylinderGeometry(0.02, 0.02, 1, 6).translate(0, -0.5, 0); this.taue = [0, 1].map(() => { const m = new THREE.Mesh(g, gearMat); m.frustumCulled = false; p.szene.add(m); return m; }); }
  private springt(p: PoliceManager) {
    const seil = (this.los % 2) as 0 | 1, q = this.seilOrt(seil), o = p.spawnOfficerAt(q.x, q.z, true, false, Infinity, false, 'gsg9'); o.post = false; o.trupp = this.trupp; o.invest = true; // solange er am Tau hängt, führt ihn diese Klasse
    this.leute.push({ h: o.human, o, seil, t: 0, ab: 0 }); this.los++;
  }
  /** Ein Schritt am Tau; wahr, sobald er steht und dem Trupp gehört. */
  private rutscht(r: Rutscher, dt: number): boolean {
    if (!r.o.invest) return true; if (r.o.state !== 'run') { r.h.group.position.y = this.ort.y; r.o.invest = false; return true; }
    r.t += dt; const q = this.seilOrt(r.seil), y = amTau(r.t, this.lang), g = r.h.group, unten = y < 0.06, a = Math.atan2(q.x - this.heli!.x, q.z - this.heli!.z);
    if (!unten) {
      g.position.set(q.x - Math.sin(a) * 0.3, this.ort.y + y, q.z - Math.cos(a) * 0.3); g.rotation.y = a; r.o.x = g.position.x; r.o.z = g.position.z; r.h.crouch(0.16); r.h.animate(0, dt);
      pose(r.h, GRIFF_O, 1, 'L'); pose(r.h, GRIFF_U, 1, 'R'); const n = (s: string) => g.getObjectByName(s); for (const s of ['L', 'R']) { const b = n(`leg${s}`), k = n(`knee${s}`), f = n(`foot${s}`); if (b) b.rotation.x = -0.5; if (k) k.rotation.x = 0.55; if (f) f.rotation.x = 0.5; } return false;
    }
    r.ab += dt; g.position.y = this.ort.y; r.h.crouch(Math.max(0, 0.85 * (1 - r.ab / 0.55))); // federt ab und tritt vom Tau weg
    if (r.ab > 0.4) { const s = Math.min(1, (r.ab - 0.4) / 0.7) * 1.8 * dt * 1.6; g.position.x += Math.sin(a) * s; g.position.z += Math.cos(a) * s; r.o.x = g.position.x; r.o.z = g.position.z; r.h.animate(2, dt); } else { r.h.animate(0, dt); pose(r.h, GRIFF_U, 1 - r.ab / 0.4); }
    if (r.ab > 1) { r.h.crouch(0); r.o.invest = false; return true; } return false;
  }
  private sturz() { for (const r of this.leute) if (r.o.invest) { r.o.invest = false; if (r.h.group.position.y > this.ort.y + 1) { r.o.hp = 0; r.o.state = 'down'; r.o.downT = 0; } r.h.group.position.y = this.ort.y; } }
  private abflug() { if (this.heli) { this.heli.gast = false; this.heli.leaving = true; } this.ende(); }
  private ende() { for (const m of this.taue) m.removeFromParent(); this.taue = []; for (const r of this.leute) r.o.invest = false; this.leute = []; this.heli = null; this.phase = null; this.pause = PAUSE; }
}
