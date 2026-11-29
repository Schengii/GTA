import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter } from '../traffic/trafficAI';

export interface Step { x: number; z: number; radius: number; needVehicle: boolean; label: string }
export interface MissionDef { title: string; steps: Step[]; timeLimit: number; reward: number }
export type MissionEvent = 'start' | 'step' | 'complete' | 'fail' | 'offer';

const cellOf = (v: number) => Math.round((v - ROAD_CENTER) / CELL);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Zufällige Kreuzung im Abstand von minCells..maxCells Zellen (Rastermaß) um einen Punkt. */
export function randomJunction(rand: () => number, x: number, z: number, minCells: number, maxCells: number) {
  const r = minCells + rand() * (maxCells - minCells), a = rand() * Math.PI * 2;
  return intersectionCenter(cellOf(x) + Math.round(Math.cos(a) * r), cellOf(z) + Math.round(Math.sin(a) * r));
}

export function generateMission(rand: () => number, px: number, pz: number): MissionDef {
  const start = { x: px, z: pz };
  if (rand() < 0.5) {
    const a = randomJunction(rand, px, pz, 1, 3);
    const b = randomJunction(rand, a.x, a.z, 3, 6);
    const total = dist(start, a) + dist(a, b);
    return {
      title: 'Kurierfahrt',
      steps: [
        { ...a, radius: 5, needVehicle: false, label: 'Paket abholen' },
        { ...b, radius: 6, needVehicle: true, label: 'Paket im Auto ausliefern' },
      ],
      timeLimit: Math.round(total / 8 + 35),
      reward: Math.round(150 + total * 0.6),
    };
  }
  const steps: Step[] = [];
  let cur = start, total = 0;
  for (let i = 0; i < 5; i++) {
    const p = randomJunction(rand, cur.x, cur.z, 2, 4);
    steps.push({ ...p, radius: 9, needVehicle: true, label: `Checkpoint ${i + 1}/5` });
    total += dist(cur, p);
    cur = p;
  }
  return { title: 'Straßenrennen', steps, timeLimit: Math.round(total / 15 + 20), reward: Math.round(300 + total * 0.5) };
}

export class MissionManager {
  /** 'offer': Startmarker wartet, 'active': Mission läuft. */
  phase: 'offer' | 'active' = 'offer';
  offer: { x: number; z: number } = { x: 0, z: 0 };
  def: MissionDef | null = null;
  step = 0;
  timeLeft = 0;
  completed = 0;
  /** Sekunden bis das nächste Angebot erscheint. */
  private cooldown = 0;
  private pending = false;

  constructor(private rand: () => number = Math.random) {}

  /** Neuen Startmarker in der Nähe des Spielers setzen. */
  offerNear(px: number, pz: number) {
    const p = randomJunction(this.rand, px, pz, 2, 4);
    this.offer = { x: p.x, z: p.z };
    this.phase = 'offer';
    this.def = null;
  }

  get target(): Step | { x: number; z: number; radius: number; needVehicle: boolean; label: string } | null {
    if (this.phase === 'offer') return this.pending ? null : { ...this.offer, radius: 4, needVehicle: false, label: 'Mission starten' };
    return this.def ? this.def.steps[this.step] : null;
  }

  /** Noch ausstehende Checkpoints der laufenden Mission (erster = aktuelles Ziel), sonst leer. */
  get remaining(): Step[] { return this.phase === 'active' && this.def ? this.def.steps.slice(this.step) : []; }

  fail(): MissionEvent | null {
    if (this.phase !== 'active') return null;
    this.def = null;
    this.phase = 'offer';
    this.pending = true;
    this.cooldown = 6;
    return 'fail';
  }

  update(dt: number, px: number, pz: number, inVehicle: boolean): MissionEvent | null {
    if (this.pending) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) { this.pending = false; this.offerNear(px, pz); return 'offer'; }
      return null;
    }
    if (this.phase === 'offer') {
      if (dist(this.offer, { x: px, z: pz }) < 4) {
        this.def = generateMission(this.rand, px, pz);
        this.phase = 'active';
        this.step = 0;
        this.timeLeft = this.def.timeLimit;
        return 'start';
      }
      return null;
    }
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) return this.fail();
    const s = this.def!.steps[this.step];
    if (dist(s, { x: px, z: pz }) < s.radius && (!s.needVehicle || inVehicle)) {
      this.step++;
      if (this.step >= this.def!.steps.length) {
        this.completed++;
        this.phase = 'offer';
        this.pending = true;
        this.cooldown = 6;
        return 'complete';
      }
      return 'step';
    }
    return null;
  }
}
