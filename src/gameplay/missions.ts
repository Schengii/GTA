import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter } from '../traffic/trafficAI';
import { SEA_LEVEL, biomeWeights, isCityChunk, terrainHeight } from '../world/terrain';
import { CHUNK_SIZE } from '../world/dims';
import { bonnTown, inBonn } from '../bonn/region';

export interface Step { x: number; z: number; radius: number; needVehicle: boolean; label: string }
export interface MissionDef { title: string; steps: Step[]; timeLimit: number; reward: number; /** Straßenrennen mit Gegnern (gameplay/race.ts). */ race?: boolean; /** Gelände statt Straßennetz: Gegner fahren direkt (Wüstenrennen). */ offroad?: boolean }
export type MissionEvent = 'start' | 'step' | 'complete' | 'fail' | 'offer';

export const cellOf = (v: number) => Math.round((v - ROAD_CENTER) / CELL);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Treffpunkt für den Bankraub (`bankHeist.ts`). Aufträge starten dort nie: Sie beginnen beim Betreten und würden die Planung sperren. */
export const HEIST_CONTACT = { ci: 1, cj: -2 } as const;
/** Bonner Straßen sind da (Karte geladen): Dort gelten sie statt des Straßenrasters. */
const onBonn = (x: number, z: number) => bonnTown.map !== null && inBonn(x, z);
/** Zufällige Kreuzung im Abstand von minCells..maxCells Zellen (Rastermaß) um einen Punkt; in Bonn ein Punkt auf einer echten Straße. */
export function randomJunction(rand: () => number, x: number, z: number, minCells: number, maxCells: number) {
  const b = onBonn(x, z) ? bonnTown.spot!(bonnTown.map!, x, z, Math.max(0.5, minCells) * CELL, maxCells * CELL, rand) : null; if (b) return b;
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

/** In der Wüste (außerhalb der Stadt)? Dort gibt es Wüstenrennen. */
export const inDesert = (x: number, z: number) => !isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)) && biomeWeights(x, z).desert > 0.5;

/**
 * Checkpoints eines Wüstenrennens: fünf Punkte quer durchs Gelände, je 220 bis 380 m voneinander, die Richtung schwenkt
 * höchstens um 70° (keine Haarnadeln), alle auf festem Boden und außerhalb der Stadt; bevorzugt in der Wüste.
 */
export function desertCheckpoints(rand: () => number, x: number, z: number, n = 5): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  let cx = x, cz = z, dir = rand() * Math.PI * 2, flips = 0;
  for (let i = 0; i < n; i++) {
    let best: { x: number; z: number; a: number } | null = null;
    for (let k = 0; k < 12 && !best; k++) {
      const a = dir + (rand() - 0.5) * (Math.PI * 7 / 9), r = 220 + rand() * 160;
      const px = cx + Math.sin(a) * r, pz = cz + Math.cos(a) * r;
      if (terrainHeight(px, pz) < SEA_LEVEL + 1.5 || isCityChunk(Math.floor(px / CHUNK_SIZE), Math.floor(pz / CHUNK_SIZE))) continue;
      if (k < 8 && biomeWeights(px, pz).desert < 0.4) continue; // erst Wüste versuchen, dann jedes Umland
      best = { x: px, z: pz, a };
    }
    if (!best) { if (++flips > 3) break; dir += Math.PI / 2; i--; continue; } // abbiegen (Meer, Stadtrand); nach drei Versuchen aufgeben
    out.push({ x: best.x, z: best.z }); cx = best.x; cz = best.z; dir = best.a;
  }
  return out;
}

const inCity = (x: number, z: number) => isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));

/**
 * Abgabeort in der Stadt (für Aufträge, die im Umland beginnen): vom Punkt geradeaus zur Stadtmitte bis hinter den
 * Stadtrand, dann 150 bis 400 m weiter hinein, dort die nächste Kreuzung. Null, wenn der Weg keine Stadt trifft.
 */
export function cityDropoff(rand: () => number, x: number, z: number): { x: number; z: number } | null {
  const len = Math.hypot(x, z) || 1, dx = -x / len, dz = -z / len;
  let d = 0;
  while (d < len && !inCity(x + dx * d, z + dz * d)) d += 40;
  if (d >= len) return null;
  const extra = Math.min(150 + rand() * 250, len - d);
  const p = randomJunction(rand, x + dx * (d + extra), z + dz * (d + extra), 0, 1);
  return inCity(p.x, p.z) ? p : null;
}

/** Fester Boden außerhalb der Stadt im Abstand 60 bis 140 m (Abholort im Umland), sonst null. */
function wildPickup(rand: () => number, x: number, z: number): { x: number; z: number } | null {
  for (let k = 0; k < 8; k++) {
    const a = rand() * Math.PI * 2, r = 60 + rand() * 80, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
    if (!inCity(px, pz) && terrainHeight(px, pz) > SEA_LEVEL + 1.5) return { x: px, z: pz };
  }
  return null;
}

/** Startmarker im Umland: fester Boden nahe dem Spieler; auf dem Meer (Boot) das nächste Land Richtung Stadt. */
function wildOffer(rand: () => number, x: number, z: number): { x: number; z: number } | null {
  const len = Math.hypot(x, z) || 1;
  for (let d = 0; d < len; d += 60) {
    const cx = x - (x / len) * d, cz = z - (z / len) * d;
    if (inCity(cx, cz)) { const j = randomJunction(rand, cx, cz, 0, 1); return inCity(j.x, j.z) ? j : null; } // Stadtrand erreicht: dortige Kreuzung
    const p = wildPickup(rand, cx, cz);
    if (p) return p;
  }
  return null;
}

/**
 * Auftrag im Umland: Wüstenrennen (nur in der Wüste) oder Stadtlieferung (Ware draußen abholen, in die Stadt bringen).
 * Stadtmissionen gibt es hier nicht, weil sie Kreuzungen des Stadtrasters brauchen, die im Gelände nicht existieren.
 */
function wildMission(rand: () => number, px: number, pz: number): MissionDef | null {
  const start = { x: px, z: pz };
  if (inDesert(px, pz) && rand() < 0.6) { // Wüstenrennen: Gegner im Gelände, große Checkpoints
    const cps = desertCheckpoints(rand, px, pz);
    if (cps.length === 5) {
      let total = 0, p = start;
      for (const c of cps) { total += dist(p, c); p = c; }
      const steps = cps.map((c, i) => ({ ...c, radius: 14, needVehicle: true, label: `Wüsten-Checkpoint ${i + 1}/5` }));
      return { title: 'Wüstenrennen', steps, timeLimit: Math.round(total / 14 + 30), reward: Math.round(600 + total * 0.6), race: true, offroad: true };
    }
  }
  const a = wildPickup(rand, px, pz), b = a && cityDropoff(rand, a.x, a.z);
  if (!a || !b) return null;
  const total = dist(start, a) + dist(a, b);
  return {
    title: 'Stadtlieferung',
    steps: [
      { ...a, radius: 9, needVehicle: false, label: 'Ware abholen' },
      { ...b, radius: 9, needVehicle: true, label: 'Ware in die Stadt bringen' },
    ],
    timeLimit: Math.round(total / 13 + 45),
    reward: Math.round(400 + total * 0.7),
  };
}

/**
 * Zufallsmission; in der Stadt sechs Arten (Kurier, Rennen, Eilfahrt, Botengang zu Fuß, Landlieferung, Mehrfachlieferung),
 * im Umland `wildMission`.
 */
export function generateMission(rand: () => number, px: number, pz: number): MissionDef {
  const start = { x: px, z: pz }, bonn = onBonn(px, pz);
  if (!inCity(px, pz) && !bonn) { const w = wildMission(rand, px, pz); if (w) return w; }
  const roll = rand();
  if (bonn && roll >= 0.3 && roll < 0.55) { // Bonn: Rundkurs über echte Straßen (`bonn/rennen.ts`), solange der Verkehr noch lädt eine Kurierfahrt
    const s = bonnTown.rennen?.strecke(px, pz, rand);
    if (s) return { title: s.name === 'Straßenrennen' ? s.name : `Rennen ${s.name}`, steps: s.punkte.map((p, i) => ({ ...p, radius: 13, needVehicle: true, label: i < s.punkte.length - 1 ? `Checkpoint ${i + 1}/${s.punkte.length}` : 'Ziel' })), timeLimit: Math.round(s.lang / 11 + 40), reward: Math.round(300 + s.lang * 0.3), race: true };
  }
  if (roll < 0.3 || (bonn && roll < 0.55)) {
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
  if (roll < 0.93 && !bonn) { // Landlieferung: Ware in der Stadt abholen und hinaus ins Umland bringen (Hof, Wüste, Küste)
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
  /** Startmarker entstand in Bonn, bevor die Straßen geladen waren: noch einmal setzen. */
  private unmapped = false;

  constructor(private rand: () => number = Math.random) {}

  /** Neuen Startmarker in der Nähe des Spielers setzen. */
  offerNear(px: number, pz: number) {
    this.unmapped = inBonn(px, pz) && !bonnTown.map;
    const p = (!inCity(px, pz) && !onBonn(px, pz) && wildOffer(this.rand, px, pz)) || this.junction(px, pz); // Umland: fester Boden statt Rasterkreuzung
    this.offer = { x: p.x, z: p.z };
    this.phase = 'offer';
    this.def = null;
  }

  /** Auftrag erzwingen (SMS): Startmarker nahe dem Spieler, auch während der Pause nach einem Fehlschlag. */
  private junction(px: number, pz: number) {
    const p = randomJunction(this.rand, px, pz, 2, 4), h = intersectionCenter(HEIST_CONTACT.ci, HEIST_CONTACT.cj);
    return p.x === h.x && p.z === h.z ? intersectionCenter(HEIST_CONTACT.ci + 1, HEIST_CONTACT.cj) : p;
  }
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
      if (this.unmapped && bonnTown.map) this.offerNear(px, pz);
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
