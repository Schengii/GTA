import * as THREE from 'three';
import { CELL, groundHeight } from '../world/city';
import type { Vehicle } from '../vehicles/vehicle';
import { createHuman, randomLook, type Human } from './human';
import { pedMayCross } from '../traffic/signals';
import { NEIGHBORS, isCrossing, nodeCoord } from './pedGraph';

type State = 'walk' | 'down';

interface Ped {
  human: Human;
  ni: number; nj: number;     // Startknoten der aktuellen Kante
  ti: number; tj: number;     // Zielknoten
  pi: number; pj: number;     // vorheriger Knoten
  t: number;                  // Fortschritt 0..1
  len: number;
  speed: number;
  panic: number;
  state: State;
  downT: number;
  x: number; z: number;
  vx: number; vz: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class PedestrianManager {
  readonly peds: Ped[] = [];
  /** Wird aufgerufen, wenn ein Fahrzeug einen Fußgänger erfasst (Hook für Wanted-System). */
  onHit: Array<(v: Vehicle) => void> = [];

  constructor(private scene: THREE.Scene, private target = 40) {}

  positions(): { x: number; z: number }[] {
    return this.peds.filter((p) => p.state === 'walk');
  }

  /** Schuss entlang eines Strahls (Richtung normiert). Trifft den nächsten stehenden Fußgänger. */
  shoot(ox: number, oz: number, dx: number, dz: number, range: number): boolean {
    let best: Ped | null = null, bestT = range;
    for (const p of this.peds) {
      if (p.state !== 'walk') continue;
      const rx = p.x - ox, rz = p.z - oz;
      const t = rx * dx + rz * dz;
      if (t < 0 || t > bestT) continue;
      if (Math.abs(rx * dz - rz * dx) < 0.6) { best = p; bestT = t; }
    }
    if (!best) return false;
    best.state = 'down';
    best.downT = 0;
    best.vx = dx * 2; best.vz = dz * 2;
    return true;
  }

  /** Explosion: alle Fußgänger im Radius gehen zu Boden. Gibt die Zahl der Opfer zurück. */
  blast(x: number, z: number, r: number): number {
    let n = 0;
    for (const p of this.peds) {
      if (p.state !== 'walk') continue;
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      if (d > r) continue;
      p.state = 'down';
      p.downT = 0;
      p.vx = (dx / (d || 1)) * 6; p.vz = (dz / (d || 1)) * 6;
      n++;
    }
    return n;
  }

  private pickNext(p: Ped) {
    const opts: { i: number; j: number; w: number }[] = [];
    for (const [di, dj] of NEIGHBORS) {
      const i = p.ti + di, j = p.tj + dj;
      if (i === p.ni && j === p.nj) continue; // nicht zurücklaufen
      const crossing = di !== 0 ? isCrossing(p.ti, di as 1 | -1) : isCrossing(p.tj, dj as 1 | -1);
      opts.push({ i, j, w: crossing ? 0.5 : 1 });
    }
    let r = Math.random() * opts.reduce((s, o) => s + o.w, 0);
    let ch = opts[0];
    for (const o of opts) { r -= o.w; if (r <= 0) { ch = o; break; } }
    p.pi = p.ni; p.pj = p.nj;
    p.ni = p.ti; p.nj = p.tj;
    p.ti = ch.i; p.tj = ch.j;
    p.t = 0;
    p.len = Math.hypot(nodeCoord(p.ti) - nodeCoord(p.ni), nodeCoord(p.tj) - nodeCoord(p.nj));
  }

  private spawn(px: number, pz: number) {
    for (let tries = 0; tries < 12; tries++) {
      const bi = Math.floor(px / CELL), bj = Math.floor(pz / CELL);
      const ni = 2 * bi + Math.floor(rand(-5, 7));
      const nj = 2 * bj + Math.floor(rand(-5, 7));
      const x = nodeCoord(ni), z = nodeCoord(nj);
      const d = Math.hypot(x - px, z - pz);
      if (d < 25 || d > 120) continue;
      const [di, dj] = NEIGHBORS[Math.floor(Math.random() * 4)];
      const human = createHuman(randomLook());
      const p: Ped = {
        human, ni: ni - di, nj: nj - dj, ti: ni, tj: nj, pi: ni - di, pj: nj - dj,
        t: 0, len: 1, speed: rand(1.2, 1.8), panic: 0, state: 'walk', downT: 0, x, z, vx: 0, vz: 0,
      };
      this.pickNext(p); // setzt ni,nj = Spawnknoten und wählt das Ziel
      // Auf Überwegen immer am Rand starten, damit die Ampelregel greift
      const sdi = p.ti - p.ni, sdj = p.tj - p.nj;
      const crossing = sdi !== 0 ? isCrossing(p.ni, sdi as 1 | -1) : isCrossing(p.nj, sdj as 1 | -1);
      p.t = crossing ? 0 : Math.random();
      this.place(p);
      this.scene.add(human.group);
      this.peds.push(p);
      return;
    }
  }

  private place(p: Ped) {
    const x0 = nodeCoord(p.ni), z0 = nodeCoord(p.nj), x1 = nodeCoord(p.ti), z1 = nodeCoord(p.tj);
    p.x = x0 + (x1 - x0) * p.t;
    p.z = z0 + (z1 - z0) * p.t;
    p.human.group.position.set(p.x, p.state === 'walk' ? groundHeight(p.x, p.z) : p.human.group.position.y, p.z);
  }

  private remove(i: number) {
    this.scene.remove(this.peds[i].human.group);
    this.peds.splice(i, 1);
  }

  update(dt: number, px: number, pz: number, vehicles: Vehicle[], time = Infinity) {
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      if (Math.hypot(p.x - px, p.z - pz) > 160) { this.remove(i); continue; }

      if (p.state === 'down') {
        p.downT += dt;
        p.x += p.vx * dt; p.z += p.vz * dt;
        p.vx *= Math.exp(-3 * dt); p.vz *= Math.exp(-3 * dt);
        p.human.fall(Math.min(1, p.downT / 0.35));
        p.human.group.position.set(p.x, groundHeight(p.x, p.z), p.z);
        p.human.animate(0, dt);
        if (p.downT > 6) this.remove(i);
        continue;
      }

      // Panik bei schnellen Fahrzeugen in der Nähe, Treffer bei Kontakt
      for (const v of vehicles) {
        const sp = v.speed;
        if (sp < 3) continue;
        const dx = p.x - v.x, dz = p.z - v.z;
        const d = Math.hypot(dx, dz);
        if (d > 12) continue;
        const s = Math.sin(v.heading), c = Math.cos(v.heading);
        const lx = dx * -c + dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) < v.spec.width / 2 + 0.3 && Math.abs(lz) < v.spec.length / 2 + 0.3) {
          p.state = 'down';
          p.downT = 0;
          p.vx = v.vx * 0.8; p.vz = v.vz * 0.8;
          this.onHit.forEach((f) => f(v));
          break;
        }
        if (sp > 8 && d < 8) p.panic = 3;
      }
      if (p.state === 'down') continue;

      p.panic = Math.max(0, p.panic - dt);
      const spd = p.speed * (p.panic > 0 ? 2.4 : 1);
      // Vor dem Überweg warten, bis die Ampel für den Querverkehr rot ist
      if (p.t < 0.02 && p.panic <= 0 && Number.isFinite(time)) {
        const di = p.ti - p.ni, dj = p.tj - p.nj;
        const crossing = di !== 0 ? isCrossing(p.ni, di as 1 | -1) : isCrossing(p.nj, dj as 1 | -1);
        if (crossing && !pedMayCross(time, di !== 0 ? 'z' : 'x', p.len / p.speed + 1)) {
          p.human.animate(0, dt);
          continue;
        }
      }
      p.t += (spd * dt) / p.len;
      if (p.t >= 1) {
        this.pickNext(p);
        p.t = Math.max(0, p.t - 1);
      }
      this.place(p);
      const dx = nodeCoord(p.ti) - nodeCoord(p.ni), dz = nodeCoord(p.tj) - nodeCoord(p.nj);
      p.human.group.rotation.y = Math.atan2(dx, dz);
      p.human.animate(spd, dt);
    }

    if (this.peds.length < this.target) this.spawn(px, pz);
  }
}
