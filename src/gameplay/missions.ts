import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter } from '../traffic/trafficAI';
import { SEA_LEVEL, isCityChunk, terrainHeight } from '../world/terrain';
import { CHUNK_SIZE } from '../world/dims';

export interface Step { x: number; z: number; radius: number; needVehicle: boolean; label: string }
export interface MissionDef { title: string; steps: Step[]; timeLimit: number; reward: number; /** Straßenrennen mit Gegnern (gameplay/race.ts). */ race?: boolean }
export type MissionEvent = 'start' | 'step' | 'complete' | 'fail' | 'offer';

const cellOf = (v: number) => Math.round((v - ROAD_CENTER) / CELL);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Zufällige Kreuzung im Abstand von minCells..maxCells Zellen (Rastermaß) um einen Punkt. */
export function randomJunction(rand: () => number, x: number, z: number, minCells: number, maxCells: number) {
  const r = minCells + rand() * (maxCells - minCells), a = rand() * Math.PI * 2;
  return intersectionCenter(cellOf(x) + Math.round(Math.cos(a) * r), cellOf(z) + Math.round(Math.sin(a) * r));
}

/** Kette von Kreuzungen ab dem Start (Abstand je Etappe in Zellen), liefert Schritte und Gesamtlänge. */
function chain(rand: () => number, start: { x: number; z: number }, n: number, minC: number, maxC: number, mk: (i: number) => Omit<Step, 'x' | 'z'>) {
  const steps: Step[] = [];
  let cur = start, total = 0;
  for (let i = 0; i < n; i++) {
    const p = randomJunction(rand, cur.x, cur.z, minC, maxC);
    steps.push({ x: p.x, z: p.z, ...mk(i) });
    total += dist(cur, p);
    cur = p;
  }
  return { steps, total };
}

/**
 * Abgabeort im Umland: vom Punkt aus in einer zufälligen Richtung bis hinter den Stadtrand, dann 250 bis 600 m weiter,
 * auf festem Boden (nicht im Meer). Höchstens acht Richtungen; findet keine passt, null.
 */
export function wildDropoff(rand: () => number, x: number, z: number): { x: number; z: number } | null {
  for (let tries = 0; tries < 8; tries++) {
    const a = rand() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), extra = 250 + rand() * 350;
    let d = 0;
    while (d < 6000 && isCityChunk(Math.floor((x + dx * d) / CHUNK_SIZE), Math.floor((z + dz * d) / CHUNK_SIZE))) d += 40;
    const px = x + dx * (d + extra), pz = z + dz * (d + extra);
    if (terrainHeight(px, pz) > SEA_LEVEL + 1.5) return { x: px, z: pz };
  }
  return null;
}

/** Zufallsmission; Abwechslung durch sechs Arten (Kurier, Rennen, Eilfahrt, Botengang zu Fuß, Landlieferung, Mehrfachlieferung). */
export function generateMission(rand: () => number, px: number, pz: number): MissionDef {
  const start = { x: px, z: pz };
  const roll = rand();
  if (roll < 0.3) {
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
  if (roll < 0.55) {
    const { steps, total } = chain(rand, start, 5, 2, 4, (i) => ({ radius: 9, needVehicle: true, label: `Checkpoint ${i + 1}/5` }));
    return { title: 'Straßenrennen', steps, timeLimit: Math.round(total / 12 + 25), reward: Math.round(300 + total * 0.5), race: true }; // mit Gegnern zählt der Platz, die Uhr nur als Obergrenze
  }
  if (roll < 0.7) { // Eilfahrt: kurze Abholung, weite Strecke, knappe Zeit, gute Bezahlung
    const a = randomJunction(rand, px, pz, 1, 2);
    const b = randomJunction(rand, a.x, a.z, 6, 9);
    const total = dist(start, a) + dist(a, b);
    return {
      title: 'Eilfahrt',
      steps: [
        { ...a, radius: 5, needVehicle: false, label: 'Eilpaket abholen' },
        { ...b, radius: 7, needVehicle: true, label: 'Eilpaket schnell ausliefern' },
      ],
      timeLimit: Math.round(total / 12 + 25),
      reward: Math.round(250 + total * 0.85),
    };
  }
  if (roll < 0.85) { // Botengang: drei Stationen zu Fuß, kein Auto nötig
    const { steps, total } = chain(rand, start, 3, 1, 2, (i) => ({ radius: 6, needVehicle: false, label: `Botengang ${i + 1}/3` }));
    return { title: 'Botengang zu Fuß', steps, timeLimit: Math.round(total / 5 + 40), reward: Math.round(120 + total * 0.8) };
  }
  if (roll < 0.93) { // Landlieferung: Ware in der Stadt abholen und hinaus ins Umland bringen (Hof, Wüste, Küste)
    const a = randomJunction(rand, px, pz, 1, 3);
    const b = wildDropoff(rand, a.x, a.z);
    if (b) {
      const total = dist(start, a) + dist(a, b);
      return {
        title: 'Landlieferung',
        steps: [
          { ...a, radius: 5, needVehicle: false, label: 'Ware abholen' },
          { ...b, radius: 9, needVehicle: true, label: 'Ware ins Umland bringen' },
        ],
        timeLimit: Math.round(total / 13 + 45),
        reward: Math.round(400 + total * 0.7),
      };
    }
  }
  const { steps, total } = chain(rand, start, 3, 2, 4, (i) => ({ radius: 7, needVehicle: true, label: `Lieferung ${i + 1}/3` })); // Mehrfachlieferung
  return { title: 'Mehrfachlieferung', steps, timeLimit: Math.round(total / 9 + 40), reward: Math.round(200 + total * 0.7) };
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

  /** Auftrag erzwingen (SMS): Startmarker nahe dem Spieler, auch während der Pause nach einem Fehlschlag. */
  forceOffer(px: number, pz: number) { this.pending = false; this.offerNear(px, pz); }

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
