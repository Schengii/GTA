import { RAIL_Z, RAIL_SPAN, gapX, pedMustWaitForTrain, railState } from '../world/rail';
import { ROAD } from '../world/dims';
import * as THREE from 'three';
import { CELL, CHUNK_SIZE, groundHeight, type Seat } from '../world/city';
import { isCityChunk } from '../world/terrain';
import { OP_REACH } from '../world/overpass';
import type { Vehicle } from '../vehicles/vehicle';
import { createHuman, strollLook, type Human } from './human';
import type { ChunkManager } from '../world/chunkManager';
import { pedMayCross } from '../traffic/signals';
import { NEIGHBORS, isCrossing, nearestNode, nodeCoord } from './pedGraph';
import { inAue } from '../bonn/auwiese';
import { bonnTown, inBonn } from '../bonn/region';
import type { Track } from '../bonn/walkers';
import { EDGE_LEN, boardS, bridgeAt, bridgePlanFor, bridgePlanOn, bridgePos, bridgesNear, type BridgePlan } from './pedBridge';

type State = 'walk' | 'down';

/** So lange stehen Überfallene mit erhobenen Händen da. */
export const ROB_FREEZE = 1.4;
/** Überfall: Passanten bis zu diesem Abstand (m) heben die Hände, bevor sie fliehen. */
export const HANDS_RANGE = 9;
/** Überfall: der Zeuge, der die Polizei ruft, steht in diesem Abstand (m). Außerhalb der Fluchtwege-Schüsse, noch als Figur sichtbar. */
export const CALLER_RANGE: readonly [number, number] = [16, 40];
/** So lange dauert der Anruf (s): Zeit, den Zeugen zu verscheuchen. */
export const CALL_TIME = 6;
/** Zeuge nach dem Anruf: wartet so lange am Ort auf die Polizei (s) und steht so weit vom Geschehen weg (m). */
export const WITNESS_WAIT = 150, WITNESS_STAND = 4;
/** Beim Überfall bleibt der Zeuge auf Abstand, kommt aber bis hierher näher (m). */
export const WITNESS_STAND_FAR = 9;
/** Einschüchtern: Reichweite (m) und Zielkegel (Kosinus) beim Zielen auf einen wartenden Zeugen. */
export const INTIMIDATE_RANGE = 14, INTIMIDATE_COS = 0.85;
/** Näher als dieser Abstand (m) ruft niemand an: wer so dicht dran ist, flieht. */
export const WITNESS_MIN = 4;
/** Eine Gefahr näher als so (m) bricht den Anruf ab. */
export const CALL_SCARE = 14;

/** Schaulustige am Wrack: höchstens so viele je Ort, angeworben aus diesem Umkreis (m), Abstand zum Wrack (m). */
export const GAWK_MAX = 4, GAWK_RECRUIT = 30, GAWK_STAND = 8;

export interface Ped {
  human: Human;
  /** Lebenspunkte (Pistole 25, Kopftreffer tötet sofort, Faust 12 bis 24). */
  hp: number;
  /** Sekunden, die der Passant nach einem Niederschlag liegen bleibt (nur bei hp > 0). */
  stun: number;
  /** Überfallen: steht so lange mit erhobenen Händen da (Sekunden), bevor er flieht. */
  freezeT?: number;
  /** Wütend: läuft auf den Spieler zu und schlägt zu. */
  angry: boolean;
  atkCd: number;
  punchT: number;
  punchVar: 0 | 1;
  ni: number; nj: number;     // Startknoten der aktuellen Kante
  ti: number; tj: number;     // Zielknoten
  pi: number; pj: number;     // vorheriger Knoten
  t: number;                  // Fortschritt 0..1
  len: number;
  speed: number;
  panic: number;
  /** Flieht vor einer Gefahr (Feuer, Schüsse, Explosion): läuft vom Punkt weg. */
  flee?: { x: number; z: number };
  /** Hilft einem Verletzten ('aid') oder ruft die Polizei ('call'): geht zum Opfer und bleibt t Sekunden. 'report': bleibt stehen und meldet einen Überfall bei (x, z). */
  help?: { x: number; z: number; mode: 'aid' | 'call' | 'report' | 'spot' | 'witness' | 'gawk'; t: number; done?: boolean;
    /** Zeuge: Standplatz, Beamter, der ihn gerade befragt (Blickrichtung), Befragung beendet. */
    stand?: { x: number; z: number }; asker?: { x: number; z: number }; asked?: boolean;
    /** Hat eine Tat des Spielers gesehen (Überfall, Straftat): seine Aussage liefert der Polizei eine Täterbeschreibung. */
    culprit?: boolean };
  /** Opfer: wurde von jemandem bemerkt (Hilfe, Anruf). */
  aided?: boolean; called?: boolean;
  /** Tot und vom Rettungsdienst übernommen (`traffic/medics.ts`): Passanten-Logik bewegt und entfernt ihn nicht mehr. */
  taken?: boolean;
  /** Schwer verletzt: bleibt liegen, bis der Rettungswagen kommt. */
  injured?: boolean;
  /** War schon Schaulustiger (nur einmal). */
  gawked?: boolean;
  /** Wurde schon überfallen (nur einmal beraubbar). */
  robbed?: boolean;
  state: State;
  downT: number;
  x: number; z: number;
  vx: number; vz: number;
  /** Will am Rampenende auf eine Überführung steigen (wird beim Kantenfortschritt BOARD_T ausgelöst). */
  bridgePlan?: BridgePlan | null;
  /** Läuft gerade auf einer Überführung: s = Abstand zur Brückenmitte. */
  bridge?: { plan: BridgePlan; s: number };
  /** Seitlicher Versatz auf dem Gehweg (rechts halten, je Person verschieden) und geglätteter Versatz (ox, oz). */
  lane: number; ox: number; oz: number;
  /** Kurzes Stehenbleiben: Restzeit, Tätigkeit; Zeit bis zum nächsten Halt. */
  pause?: number; activity?: 'phone' | 'look' | 'sit'; nextPause: number;
  /** Bankplatz, auf dem der Passant sitzt oder zu dem er geht (`activity === 'sit'`). */
  seat?: Seat; sitK?: number;
  /** Aufstehen: Rest der Sitzpose (1 → 0), die weich abklingt. */
  rising?: number;
  /** Für die Stimme (`bonn/stimmen.ts`) */
  frau?: boolean; alt?: boolean;
  /** Telefoniert im Gehen. */
  walkPhone?: boolean;
  /** Sprung zur Seite vor einem heranrasenden Auto (vx = vz = 0: vor Schreck erstarrt); fx/fz: Lage des Autos. */
  dodge?: { vx: number; vz: number; t: number; fx: number; fz: number; keep?: Ped['help'] };
  /** Zuletzt gewählte Sprungseite und Restzeit (s): ein weiterer Sprung kurz danach geht in dieselbe Richtung. */
  dodgeMem?: { side: number; t: number };
  /** In Bonn: Linie auf dem Gehweg statt der Knoten (ni, nj) → (ti, tj); Wartezeit am Überweg (s). */
  track?: Track; waitT?: number;
}

/** Anfang und Ende des Stücks, auf dem er gerade geht. */
const from = (p: Ped) => p.track?.pts[0] ?? { x: nodeCoord(p.ni), z: nodeCoord(p.nj) }, to = (p: Ped) => p.track?.pts[1] ?? { x: nodeCoord(p.ti), z: nodeCoord(p.tj) };
/** Führt das Stück über eine Fahrbahn? */
const onCrossing = (p: Ped) => { if (p.track) return p.track.pts[1].cross !== undefined; const di = p.ti - p.ni, dj = p.tj - p.nj; return di !== 0 ? isCrossing(p.ni, di as 1 | -1) : isCrossing(p.nj, dj as 1 | -1); };
/** Länge des Stücks (Bonn). */
const measure = (p: Ped) => { const a = from(p), b = to(p); p.len = Math.max(0.05, Math.hypot(b.x - a.x, b.z - a.z)); };

/** So viele Passanten sind auf einer nahen Überführung unterwegs. */
const BRIDGE_PEDS = 3;
/** Drehrate beim Abbiegen (rad/s): Passanten drehen sich in einem Bogen statt auf der Stelle. */
const TURN_RATE = 7;
/** Blickrichtung weich zum Ziel drehen (kürzester Weg). */
function turnTo(g: THREE.Object3D, target: number, dt: number) {
  let d = target - g.rotation.y;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const step = TURN_RATE * dt;
  g.rotation.y += Math.abs(d) <= step ? d : Math.sign(d) * step;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Ab diesem Abstand zeichnet ein Fußgänger nur ein verschmolzenes Mesh. */

/** Tote: höchstens so lange liegen (s), bis zu diesem Abstand zum Spieler (m), höchstens so viele gleichzeitig. */
export const CORPSE_STAY = 300, CORPSE_REACH = 260, CORPSE_MAX = 10;
/** Gesuchten erkennen: Reichweite (m) und Dauer des Anrufs (s). */
export const SPOT_RANGE = 20, SPOT_TIME = 4;

/** Sprung zur Seite: Tempo (m/s), Dauer (s), Anteil der Passanten, die rechtzeitig reagieren (der Rest erstarrt). */
/** Nächster Punkt auf einem Gehweg des Fußgängergraphen (ohne Überwege) zu (x, z). */
export function sidewalkPoint(x: number, z: number): { x: number; z: number } {
  if (inBonn(x, z)) return bonnTown.walk?.point(x, z) ?? { x, z };
  const [ni, nj] = nearestNode(x, z);
  let best = { x: nodeCoord(ni), z: nodeCoord(nj) }, bd = Math.hypot(best.x - x, best.z - z);
  for (const [di, dj] of NEIGHBORS) {
    if (di !== 0 ? isCrossing(ni, di as 1 | -1) : isCrossing(nj, dj as 1 | -1)) continue;
    const x0 = nodeCoord(ni), z0 = nodeCoord(nj), x1 = nodeCoord(ni + di), z1 = nodeCoord(nj + dj), l2 = (x1 - x0) ** 2 + (z1 - z0) ** 2;
    const t = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / l2));
    const q = { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t }, qd = Math.hypot(q.x - x, q.z - z);
    if (qd < bd) { best = q; bd = qd; }
  }
  return best;
}

/** Höchsttempo (m/s), mit dem ein Passant seitlich auf seine Gehweglinie zurückfindet. */
const LATERAL_SPEED = 1.6;
/** Sitzen: Anteil der Halte an einer Bank, Suchradius, Gehtempo zur Bank. */
export const SIT_CHANCE = 0.7, SIT_REACH = 5, SIT_WALK = 1.3;
export const DODGE_SPEED = 6.5, DODGE_TIME = 0.42, DODGE_CHANCE = 0.75, FREEZE_TIME = 0.6;
/** Ab diesem Tempo (m/s) und bis zu so vielen Sekunden vor dem Aufprall reagieren Passanten. */
const DODGE_MIN_SPEED = 6, DODGE_WARN = 0.7;
/** So lange (s) nach einem Sprung bleibt die Seite gemerkt (sonst springt er bei einem nachgeführten Auto hin und her). */
export const DODGE_MEMORY = 2.5;
/** Unter diesem Tempo (m/s) fährt ein KI-Wagen Passanten nicht an, sondern drängt sie zur Seite (Rangieren, Anfahren an der Kreuzung). */
export const GENTLE_SPEED = 7;

/**
 * Fährt ein Auto direkt auf den Passanten zu (rein): Sprung weg von der Fahrlinie oder Erstarren (vx = vz = 0), sonst null.
 * Ob jemand rechtzeitig reagiert, entscheidet ein Hash der Lage (kein Math.random: Browsertests mit festem Zufallsstrom).
 * `prefer`: Seite des letzten Sprungs (+1 rechts, -1 links der Fahrlinie); wer schon reagiert hat, erstarrt nicht und springt weiter dorthin.
 */
export function dodgeFor(px: number, pz: number, vx: number, vz: number, heading: number, speed: number, width: number, length: number, prefer?: number): { vx: number; vz: number; t: number; side: number } | null {
  if (speed < DODGE_MIN_SPEED) return null;
  const s = Math.sin(heading), c = Math.cos(heading), dx = px - vx, dz = pz - vz;
  const ahead = dx * s + dz * c - length / 2, lat = dx * -c + dz * s; // lat > 0: rechts der Fahrlinie (Achse (-c, s))
  if (ahead <= 0.3 || ahead > speed * DODGE_WARN || Math.abs(lat) > width / 2 + 0.9) return null;
  const h = Math.sin(px * 12.9898 + pz * 78.233) * 43758.5453, luck = h - Math.floor(h);
  const side = prefer ?? (lat >= 0 ? 1 : -1);
  if (prefer === undefined && luck >= DODGE_CHANCE) return { vx: 0, vz: 0, t: FREEZE_TIME, side };
  return { vx: -c * side * DODGE_SPEED, vz: s * side * DODGE_SPEED, t: DODGE_TIME, side };
}

export class PedestrianManager {
  readonly peds: Ped[] = [];
  /** Wird aufgerufen, wenn ein Fahrzeug einen Fußgänger erfasst (Hook für Wanted-System). */
  onHit: Array<(v: Vehicle) => void> = [];
  /** Vom Zug erfasst. */
  onTrainHit: Array<(p: Ped) => void> = [];
  /** Wütender Passant trifft den Spieler mit der Faust (Schaden). */
  onAttack: Array<(dmg: number) => void> = [];
  /** Ein Passant hat ein Opfer bemerkt und ruft die Polizei (x, z des Opfers). */
  onWitness: Array<(x: number, z: number) => void> = [];
  private witnessT = 0;
  /** Ein Zeuge hat seinen Anruf beendet: Überfall bei (x, z) gemeldet. */
  onReport: Array<(x: number, z: number) => void> = [];
  /** Aussage eines Zeugen nach der Befragung; `culprit`: er beschreibt den Spieler als Täter. */
  readonly onTestimony: ((x: number, z: number, culprit: boolean) => void)[] = [];
  /** Ein Passant hat den gesuchten Spieler bei (x, z) gesehen und der Polizei gemeldet (`spotWanted`). */
  onSighting: Array<(x: number, z: number) => void> = [];

  /** Hilfe oder Anruf abbrechen und die Haltung dazu (Hocke, Telefon) zurücknehmen. */
  /** Stehenbleiben beenden (Handy weg), nächster Halt in 25 bis 80 s. */
  /** Belegte Bankplätze. */
  private seatsTaken = new Set<Seat>();
  private endPause(p: Ped) {
    if (p.activity === 'phone' && !p.walkPhone) { p.human.phone(false); p.human.hold(null); }
    if (p.seat) { p.rising = p.sitK ?? 1; this.seatsTaken.delete(p.seat); p.seat = undefined; }
    p.pause = undefined; p.activity = undefined; p.nextPause = rand(25, 80);
  }
  /** Gefahr: Telefonat im Gehen und Halt enden sofort. */
  private alertPed(p: Ped) {
    if (p.pause !== undefined) this.endPause(p);
    if (p.walkPhone) { p.walkPhone = false; if (!p.help) { p.human.phone(false); p.human.hold(null); } }
  }

  private dropHelp(p: Ped) {
    if (p.dodge?.keep) { p.dodge.keep = undefined; this.reanchor(p); } // Zeuge mitten im Sprung: Rolle verfällt
    if (!p.help) return;
    if (p.help.mode === 'report') { p.human.phone(false); p.human.hold(null); }
    if (p.help.mode === 'witness') p.human.wave(false);
    if (p.help.mode === 'gawk' && p.help.done) { p.human.phone(false); p.human.hold(null); }
    const moved = p.help.mode === 'aid' || p.help.mode === 'call' || p.help.mode === 'witness' || p.help.mode === 'gawk';
    p.human.crouch(0);
    p.help = undefined;
    if (moved) this.reanchor(p); // war unterwegs zum Opfer oder zum Standplatz: ohne Sprung zurück aufs Raster
  }

  /**
   * Zeugen eines Überfalls bei (x, z): wer dicht dran ist, hebt kurz die Hände und flieht dann; ein Passant in sicherer
   * Entfernung bleibt stehen und ruft die Polizei (`onReport` nach CALL_TIME). Gibt den Anrufer zurück.
   */
  witnessHoldup(x: number, z: number): Ped | null {
    let caller: Ped | null = null, best = Infinity;
    for (const p of this.peds) {
      if (p.state !== 'walk' || p.angry) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= HANDS_RANGE && p.freezeT === undefined) { this.alarm(p.x, p.z, 0.1, 7); p.flee = { x, z }; p.freezeT = ROB_FREEZE; }
      else if (d >= CALLER_RANGE[0] && d <= CALLER_RANGE[1] && !p.bridge && !p.injured && (!p.help || p.help.mode === 'gawk') && !p.dodge && d < best) { caller = p; best = d; } // nicht schon Helfer oder Zeuge
    }
    const already = this.peds.find((p) => p.help?.mode === 'report' && Math.hypot(p.help.x - x, p.help.z - z) < 40);
    if (already) return already; // dieselbe Tat ist schon gemeldet (z. B. über `witnessCrime`): kein zweiter Anrufer
    if (!caller) return null;
    this.dropHelp(caller);
    caller.panic = 0; caller.flee = undefined; caller.freezeT = undefined;
    caller.help = { x, z, mode: 'report', t: CALL_TIME };
    caller.human.handsUp(0); caller.human.hold(null); caller.human.phone(true);
    return caller;
  }

  /**
   * Hat ein Passant die Tat bei (x, z) mitbekommen? Telefoniert dort schon ein Zeuge, zählt die Tat mit. Sonst wird ein Passant
   * in `WITNESS_MIN` bis `r` m Abstand mit freier Sicht (`los`; bei `heard` reicht Hören) zum Anrufer (`onReport` nach CALL_TIME).
   * Opfer und Verletzte rufen nicht an. Liefert, ob ein Zeuge anruft.
   */
  witnessCrime(x: number, z: number, r: number, heard: boolean, los?: (ax: number, az: number, bx: number, bz: number) => boolean): boolean {
    if (this.peds.some((p) => p.help?.mode === 'report' && Math.hypot(p.help.x - x, p.help.z - z) < 40)) return true;
    let caller: Ped | null = null, best = Infinity;
    for (const p of this.peds) {
      if (p.state !== 'walk' || p.angry || p.injured || p.bridge || p.hp <= 0 || (p.help && p.help.mode !== 'gawk') || p.dodge) continue; // Helfer und wartende Zeugen behalten ihre Rolle
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < WITNESS_MIN || d > r) continue;
      if (!heard && los && !los(p.x, p.z, x, z)) continue;
      const score = Math.abs(d - 18); // am liebsten aus sicherer Entfernung
      if (score < best) { best = score; caller = p; }
    }
    if (!caller) return false;
    this.dropHelp(caller);
    caller.panic = 0; caller.flee = undefined; caller.freezeT = undefined;
    caller.help = { x, z, mode: 'report', t: CALL_TIME };
    caller.human.handsUp(0); caller.human.hold(null); caller.human.phone(true);
    return true;
  }

  /**
   * Nach dem Anruf bleibt der Passant als Zeuge am Ort (`mode: 'witness'`): stellt sich `dist` m vom Geschehen bei (x, z) auf
   * (von seiner Seite aus), schaut hin und wartet bis `WITNESS_WAIT` s auf die Polizei.
   */
  private becomeWitness(p: Ped, x: number, z: number, dist: number, culprit = false) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    const k = d > 0.3 ? dist / d : 0;
    const stand = sidewalkPoint(d > 0.3 ? x + dx * k : x + dist, d > 0.3 ? z + dz * k : z); // auf dem Gehweg, nicht auf der Fahrbahn
    p.help = { x, z, mode: 'witness', t: WITNESS_WAIT, stand, culprit };
  }

  /**
   * Schaulustige: Passanten in der Nähe eines Wracks bei (x, z) bleiben eine Weile auf dem Gehweg stehen und schauen,
   * manche filmen mit dem Handy. Gefahr, Schüsse und Treffer vertreiben sie. Ohne `Math.random` (Dauer und Handy aus dem
   * Tempo der Figur), damit der Zufallsstrom der Tests nicht verrutscht.
   */
  gather(x: number, z: number): number {
    let n = this.peds.filter((p) => p.help?.mode === 'gawk' && Math.hypot(p.help.x - x, p.help.z - z) < 6).length;
    for (const p of this.peds) {
      if (n >= GAWK_MAX) break;
      if (p.gawked || p.state !== 'walk' || p.angry || p.injured || p.bridge || p.hp <= 0 || p.help || p.dodge || p.panic > 0 || p.freezeT !== undefined) continue;
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      if (d > GAWK_RECRUIT) continue;
      const a = Math.atan2(dz, dx) + (n - (GAWK_MAX - 1) / 2) * 0.45; // von der eigenen Seite, nebeneinander
      const stand = this.gawkSpot(x, z, a);
      if (!stand) continue;
      const k = (p.speed * 7.31) % 1;
      this.alertPed(p);
      p.gawked = true;
      p.help = { x, z, mode: 'gawk', t: 20 + k * 15, stand };
      n++;
    }
    return n;
  }

  /** Gehwegplatz außerhalb der Absperrung, möglichst auf der Seite `a` und nicht auf einem schon belegten Platz. */
  private gawkSpot(x: number, z: number, a: number): { x: number; z: number } | null {
    for (const r of [GAWK_STAND + 1, GAWK_STAND + 4]) for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6]) {
      const q = sidewalkPoint(x + Math.cos(a + off) * r, z + Math.sin(a + off) * r); // rückt oft näher ans Wrack
      if (Math.hypot(q.x - x, q.z - z) < GAWK_STAND) continue;
      if (this.peds.some((o) => o.help?.mode === 'gawk' && Math.hypot(o.help.stand!.x - q.x, o.help.stand!.z - q.z) < 0.9)) continue;
      return q;
    }
    return null;
  }

  /** Bis zu `n` Passanten in der Nähe haben die Tat des Spielers gesehen und warten als Zeugen (Sonderkommission). */
  makeWitnesses(x: number, z: number, n: number) {
    const d = (p: Ped) => Math.hypot(p.x - x, p.z - z);
    this.peds.filter((p) => p.state === 'walk' && !p.angry && !p.injured && !p.bridge && p.hp > 0 && !p.help && !p.dodge && d(p) < 45)
      .sort((a, b) => d(a) - d(b)).slice(0, n).forEach((p) => this.becomeWitness(p, x, z, WITNESS_STAND, true));
  }

  /** Zeugen, die am Geschehen bei (x, z) auf die Polizei warten und noch nicht befragt wurden. */
  witnessesAt(x: number, z: number, r = 45): Ped[] {
    return this.peds.filter((p) => p.help?.mode === 'witness' && !p.help.asked && p.state === 'walk' && Math.hypot(p.help.x - x, p.help.z - z) < r);
  }
  /**
   * Ein Beamter bei (ox, oz) befragt den Zeugen (je Bild aufrufen); `null` beendet die Befragung, danach geht der Zeuge weiter.
   * `done`: die Befragung ist vollständig, die Aussage geht an `onTestimony` (mit Täterbeschreibung, wenn er eine Tat des Spielers sah).
   */
  question(p: Ped, at: { x: number; z: number } | null, done = false) {
    const h = p.help;
    if (h?.mode !== 'witness') return;
    if (at) { h.asker = at; return; }
    h.asker = undefined; h.asked = true; h.t = 0;
    if (done) this.onTestimony.forEach((f) => f(h.x, h.z, !!h.culprit));
  }

  /**
   * Der Spieler zielt bei (px, pz) mit Blickrichtung `heading` auf wartende Zeugen: wer im Kegel steht, hebt die Hände
   * und flieht danach, ohne auszusagen. Liefert die Zahl der eingeschüchterten Zeugen.
   */
  intimidate(px: number, pz: number, heading: number): number {
    let n = 0;
    const fx = Math.sin(heading), fz = Math.cos(heading);
    for (const p of this.peds) {
      if (p.help?.mode !== 'witness' || p.state !== 'walk') continue;
      const dx = p.x - px, dz = p.z - pz, d = Math.hypot(dx, dz);
      if (d > INTIMIDATE_RANGE || d < 0.3 || (dx * fx + dz * fz) / d < INTIMIDATE_COS) continue;
      this.dropHelp(p);
      p.freezeT = ROB_FREEZE; p.panic = 6; p.flee = { x: px, z: pz }; // Hände hoch, dann weg
      n++;
    }
    return n;
  }

  /** Laufende Anrufe bei der Polizei abbrechen (Tod, Festnahme: die Fahndung ist erledigt, kein Zeuge meldet danach noch etwas). */
  cancelReports() { for (const p of this.peds) if (p.help?.mode === 'report' || p.help?.mode === 'spot') this.dropHelp(p); }

  /**
   * Fahndung ohne Sicht der Polizei: Ein Passant in `SPOT_RANGE` m mit freier Sicht erkennt den Gesuchten und ruft an
   * (`SPOT_TIME` s, schaut dabei hin). Gemeldet wird der Ort, an dem er ihn gesehen hat (`onSighting`), nicht der spätere.
   * Höchstens ein solcher Anruf gleichzeitig. Liefert, ob einer anruft.
   */
  spotWanted(px: number, pz: number, los?: (ax: number, az: number, bx: number, bz: number) => boolean): boolean {
    if (this.peds.some((p) => p.help?.mode === 'spot')) return true;
    let caller: Ped | null = null, best = Infinity;
    for (const p of this.peds) {
      if (p.state !== 'walk' || p.angry || p.injured || p.bridge || (p.help && p.help.mode !== 'gawk') || p.panic > 0 || p.freezeT !== undefined) continue;
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d < WITNESS_MIN || d > SPOT_RANGE || d >= best) continue;
      if (los && !los(p.x, p.z, px, pz)) continue;
      caller = p; best = d;
    }
    if (!caller) return false;
    this.dropHelp(caller);
    caller.help = { x: px, z: pz, mode: 'spot', t: SPOT_TIME };
    caller.human.hold(null); caller.human.phone(true);
    return true;
  }

  /** Andere Leute im Umkreis erschrecken mit (Gäste in Bonn, `bonn/alltag.ts`). */
  onAlarm: ((x: number, z: number, r: number) => void) | null = null;
  /** Gefahr (Feuer, Schüsse, Explosion): Passanten im Radius geraten in Panik und laufen vom Punkt weg. */
  alarm(x: number, z: number, r: number, secs: number) {
    this.onAlarm?.(x, z, r);
    for (const p of this.peds) {
      if (p.state !== 'walk' || p.angry || Math.hypot(p.x - x, p.z - z) > r) continue;
      if (p.help?.mode === 'report' && Math.hypot(p.x - x, p.z - z) > CALL_SCARE) continue; // der Zeuge telefoniert aus der Distanz weiter
      p.panic = Math.max(p.panic, secs);
      p.flee = { x, z };
      this.dropHelp(p);
      const a = from(p), b = to(p);
      if (!p.bridge && Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z)) { // läuft auf die Gefahr zu: sofort kehrtmachen
        if (p.track) bonnTown.walk?.turn(p.track, p.human.group.position.y, Math.random, p.flee); else { [p.ni, p.ti] = [p.ti, p.ni]; [p.nj, p.tj] = [p.tj, p.nj]; }
        p.t = 1 - p.t; p.bridgePlan = null;
      }
    }
  }

  /**
   * Ein Passant kehrt nach einer Hilfsaktion, einem Sprung oder dem Aufstehen aufs Gehwegraster zurück, ohne zu springen:
   * Fortschritt auf der nächstgelegenen Kante (Projektion), die Abweichung bleibt als Seitenversatz (ox, oz) und wird beim
   * Gehen weich abgebaut. Bei Panik läuft er auf der Kante vom Gefahrenpunkt weg.
   */
  private reanchor(p: Ped) {
    const px = p.x + p.ox, pz = p.z + p.oz; // sichtbare Lage
    if (p.track) {
      const t = bonnTown.walk?.near(px, pz, p.human.group.position.y, p.track.k, Math.random, p.panic > 0 ? p.flee : undefined); if (!t) return;
      p.track = t; p.t = 0; measure(p); p.x = t.pts[0].x; p.z = t.pts[0].z; p.ox = px - p.x; p.oz = pz - p.z; return;
    }
    const up = bridgeAt(px, pz, p.human.group.position.y);
    if (up) { // steht auf einer Überführung: dort weitergehen statt auf die Straße darunter zu springen
      if (p.flee && p.panic > 0) { const q = up.plan.axis === 'z' ? pz - p.flee.z : px - p.flee.x; up.plan = bridgePlanOn(up.plan.i, up.plan.j, up.plan.axis, up.plan.side, q < 0 ? -1 : 1); }
      const q = bridgePos(up.plan, up.s);
      p.bridge = up; p.bridgePlan = null; p.x = q.x; p.z = q.z; p.ox = px - q.x; p.oz = pz - q.z;
      return;
    }
    const [ni, nj] = nearestNode(px, pz);
    let best: { ti: number; tj: number; t: number; d: number; len: number } | null = null;
    for (const [di, dj] of NEIGHBORS) {
      const ti = ni + di, tj = nj + dj;
      const x0 = nodeCoord(ni), z0 = nodeCoord(nj), x1 = nodeCoord(ti), z1 = nodeCoord(tj), len = Math.hypot(x1 - x0, z1 - z0);
      const t = Math.max(0, Math.min(1, ((px - x0) * (x1 - x0) + (pz - z0) * (z1 - z0)) / (len * len)));
      const d = Math.hypot(px - (x0 + (x1 - x0) * t), pz - (z0 + (z1 - z0) * t));
      if (!best || d < best.d - 1e-6) best = { ti, tj, t, d, len };
    }
    const b = best!;
    p.ni = ni; p.nj = nj; p.ti = b.ti; p.tj = b.tj; p.t = b.t; p.len = b.len;
    if (p.flee && p.panic > 0 && Math.hypot(nodeCoord(p.ti) - p.flee.x, nodeCoord(p.tj) - p.flee.z) < Math.hypot(nodeCoord(p.ni) - p.flee.x, nodeCoord(p.nj) - p.flee.z)) {
      [p.ni, p.ti] = [p.ti, p.ni]; [p.nj, p.tj] = [p.tj, p.nj]; p.t = 1 - p.t; // Kante in Fluchtrichtung
    }
    p.pi = p.ni; p.pj = p.nj;
    p.bridge = undefined; p.bridgePlan = null;
    p.x = nodeCoord(p.ni) + (nodeCoord(p.ti) - nodeCoord(p.ni)) * p.t;
    p.z = nodeCoord(p.nj) + (nodeCoord(p.tj) - nodeCoord(p.nj)) * p.t;
    p.ox = px - p.x; p.oz = pz - p.z;
  }

  /** Verlässt das Raster (Hilfe, Sprung, Sturz): Seitenversatz in die Lage übernehmen, damit nichts springt. */
  private offGraph(p: Ped) {
    if (p.ox === 0 && p.oz === 0) return;
    p.x += p.ox; p.z += p.oz; p.ox = 0; p.oz = 0;
  }

  /** Opfer am Boden werden bemerkt: einer ruft die Polizei, einer hilft. */
  private scanVictims() {
    for (const v of this.peds) {
      if (v.state !== 'down' || v.downT < 1.2 || (v.hp > 0 && !v.injured)) continue;
      for (const p of this.peds) {
        if (p === v || p.state !== 'walk' || p.panic > 0 || p.angry || (p.help && p.help.mode !== 'gawk') || Math.hypot(p.x - v.x, p.z - v.z) > 24) continue;
        if (p.help && (!v.called || !v.aided)) this.dropHelp(p); // Schaulustiger wird zum Helfer
        if (!v.called && Math.random() < 0.6) { v.called = true; p.help = { x: v.x, z: v.z, mode: 'call', t: 4 }; }
        else if (!v.aided && v.hp > 0 && Math.random() < 0.6) { v.aided = true; p.help = { x: v.x, z: v.z, mode: 'aid', t: 9 }; }
      }
    }
  }

  /** @param target Zielzahl lebender Passanten (main.ts passt sie über gameplay/crowd.ts an Tageszeit und Wetter an) */
  constructor(private scene: THREE.Scene, public target = 40) {}

  positions(): { x: number; z: number }[] {
    return this.peds.filter((p) => p.state === 'walk');
  }

  /** Schaden an einem Fußgänger; (dx,dz) = Stoßrichtung. 'killed', wenn er dadurch zu Boden geht. */
  damage(p: Ped, amount: number, dx: number, dz: number, opts: { stun?: number; knock?: number; anger?: number } = {}): 'hit' | 'killed' {
    if (p.state !== 'walk') return 'hit';
    p.hp -= amount;
    this.dropHelp(p);
    if (p.hp <= 0) {
      p.state = 'down';
      p.downT = 0;
      p.stun = 0;
      p.angry = false;
      p.vx = dx * 2.5; p.vz = dz * 2.5;
      return 'killed';
    }
    if (p.hp < 6) { // schwer verletzt: bleibt liegen und braucht den Rettungsdienst
      p.state = 'down'; p.downT = 0; p.stun = 0; p.injured = true; p.angry = false;
      p.vx = dx * 2; p.vz = dz * 2;
      return 'hit';
    }
    if (opts.stun) { // Niederschlag: liegt kurz, steht dann wieder auf
      p.state = 'down';
      p.downT = 0;
      p.stun = opts.stun;
      p.vx = dx * (opts.knock ?? 3); p.vz = dz * (opts.knock ?? 3);
    } else if (opts.knock) { p.x += dx * 0.25 * opts.knock; p.z += dz * 0.25 * opts.knock; }
    // Verletzt: entweder wütend (schlägt zurück) oder flieht
    if (!p.angry && Math.random() < (opts.anger ?? 0.15)) { p.angry = true; p.panic = 0; }
    else if (!p.angry) p.panic = 6;
    return 'hit';
  }

  /** Überfall: der Passant gibt sein Geld ab und flieht. false, wenn er schon beraubt wurde oder nicht läuft. */
  rob(p: Ped): boolean {
    if (p.state !== 'walk' || p.robbed || p.angry) return false;
    this.dropHelp(p);
    p.robbed = true; p.panic = 10; p.speed = Math.max(p.speed, 1.8); p.freezeT = ROB_FREEZE;
    return true;
  }

  /** Explosion: alle Fußgänger im Radius gehen zu Boden. Gibt die Zahl der Opfer zurück. */
  blast(x: number, z: number, r: number): number {
    let n = 0;
    for (const p of this.peds) {
      if (p.state !== 'walk') continue;
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      if (d > r) continue;
      this.dropHelp(p);
      p.state = 'down';
      p.downT = 0;
      p.vx = (dx / (d || 1)) * 6; p.vz = (dz / (d || 1)) * 6;
      n++;
    }
    return n;
  }

  private pickNext(p: Ped) {
    if (p.track) { bonnTown.walk!.advance(p.track, p.human.group.position.y, Math.random, p.panic > 0 ? p.flee : undefined); p.t = 0; p.waitT = 0; measure(p); return; }
    const opts: { i: number; j: number; w: number }[] = [];
    for (const [di, dj] of NEIGHBORS) {
      const i = p.ti + di, j = p.tj + dj;
      if (i === p.ni && j === p.nj) continue; // nicht zurücklaufen
      const crossing = di !== 0 ? isCrossing(p.ti, di as 1 | -1) : isCrossing(p.tj, dj as 1 | -1);
      let w = crossing ? 0.5 : 1;
      if (p.flee && p.panic > 0) { // Panik: vom Gefahrenpunkt weglaufen
        const away = Math.hypot(nodeCoord(i) - p.flee.x, nodeCoord(j) - p.flee.z) - Math.hypot(nodeCoord(p.ti) - p.flee.x, nodeCoord(p.tj) - p.flee.z);
        w *= away > 0 ? 4 : 0.1;
      }
      opts.push({ i, j, w });
    }
    let r = Math.random() * opts.reduce((s, o) => s + o.w, 0);
    let ch = opts[0];
    for (const o of opts) { r -= o.w; if (r <= 0) { ch = o; break; } }
    p.pi = p.ni; p.pj = p.nj;
    p.ni = p.ti; p.nj = p.tj;
    p.ti = ch.i; p.tj = ch.j;
    p.t = 0;
    p.len = Math.hypot(nodeCoord(p.ti) - nodeCoord(p.ni), nodeCoord(p.tj) - nodeCoord(p.nj));
    p.bridgePlan = Math.random() < 0.5 ? bridgePlanFor(p.ni, p.nj, p.ti, p.tj) : null;
  }

  /** Platz für einen neuen Passanten auf einer Überführung in der Nähe, solange dort weniger als BRIDGE_PEDS unterwegs sind. */
  private bridgeSpot(px: number, pz: number): Ped['bridge'] {
    for (const b of bridgesNear(px, pz, 130)) {
      if (this.peds.filter((p) => p.bridge?.plan.i === b.i && p.bridge.plan.j === b.j && p.bridge.plan.kind === 'road').length >= BRIDGE_PEDS) continue;
      const u = Math.random() * 4, plan = bridgePlanOn(b.i, b.j, b.axis, u % 2 < 1 ? -1 : 1, u < 2 ? 1 : -1), s = ((u % 1) * 2 - 1) * (OP_REACH - 8), q = bridgePos(plan, s), d = Math.hypot(q.x - px, q.z - pz);
      if (d > 25 && d < 120) return { plan, s };
    }
    return undefined;
  }

  private spawn(px: number, pz: number) {
    if (inBonn(px, pz)) { this.spawnBonn(px, pz); return; }
    const up = this.bridgeSpot(px, pz);
    for (let tries = 0; tries < 12; tries++) {
      const bi = Math.floor(px / CELL), bj = Math.floor(pz / CELL);
      const ni = 2 * bi + Math.floor(rand(-5, 7));
      const nj = 2 * bj + Math.floor(rand(-5, 7));
      const x = nodeCoord(ni), z = nodeCoord(nj);
      const d = Math.hypot(x - px, z - pz);
      if (!up && (d < 25 || d > 120)) continue;
      // Passanten nur in Stadt-Chunks (sonst entstünde im Umland jedes Bild eine Figur, die update gleich wieder entfernt)
      if (!up && !isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) continue;
      const [di, dj] = NEIGHBORS[Math.floor(Math.random() * 4)];
      const human = createHuman(strollLook());
      const p: Ped = {
        human, hp: 35, stun: 0, angry: false, atkCd: 0.5, punchT: 0, punchVar: 0, ni: ni - di, nj: nj - dj, ti: ni, tj: nj, pi: ni - di, pj: nj - dj,
        t: 0, len: 1, speed: rand(1.15, 1.75) * human.pace, panic: 0, state: 'walk', downT: 0, x, z, vx: 0, vz: 0,
        lane: rand(0.2, 0.75), ox: 0, oz: 0, nextPause: rand(8, 50),
      };
      if (Math.random() < 0.1) { p.walkPhone = true; human.hold(null); human.phone(true); }
      this.pickNext(p); // setzt ni,nj = Spawnknoten und wählt das Ziel
      p.bridgePlan = null; // Aufsteigen nur nach regulärem Kantenstart (sonst Sprung)
      // Auf Überwegen immer am Rand starten, damit die Ampelregel greift
      const sdi = p.ti - p.ni, sdj = p.tj - p.nj;
      const crossing = sdi !== 0 ? isCrossing(p.ni, sdi as 1 | -1) : isCrossing(p.nj, sdj as 1 | -1);
      p.t = crossing ? 0 : Math.random();
      this.place(p);
      if (up) { const q = bridgePos(up.plan, up.s); p.bridge = up; p.x = q.x; p.z = q.z; human.group.position.set(q.x, q.y, q.z); }
      this.scene.add(human.group);
      this.peds.push(p);
      return;
    }
  }

  /** Neuer Passant in Bonn, auf einem Gehweg oder in der Fußgängerzone. */
  private spawnBonn(px: number, pz: number) {
    const walk = bonnTown.walk; if (!walk) return;
    for (let tries = 0; tries < 4; tries++) {
      const track = walk.start(px, pz, 25, 120, Math.random); if (!track) continue; const { x, z } = track.pts[0], lauf = inAue(x, z) && Math.random() < 0.35, look = strollLook(), human = createHuman(lauf ? { ...look, shorts: true, shortSleeves: true } : look); // Jogger in der Rheinaue
      const p: Ped = {
        human, hp: 35, stun: 0, angry: false, atkCd: 0.5, punchT: 0, punchVar: 0, ni: 0, nj: 0, ti: 0, tj: 0, pi: 0, pj: 0, t: 0, len: 1, speed: (lauf ? rand(2.7, 3.4) : rand(1.15, 1.75)) * human.pace, panic: 0, state: 'walk', downT: 0, x, z, vx: 0, vz: 0,
        lane: rand(-0.2, 0.25), ox: 0, oz: 0, nextPause: lauf ? 1e9 : rand(8, 50), track, frau: !!look.female, alt: !!look.old,
      };
      if (lauf) human.hold(null); else if (Math.random() < 0.1) { p.walkPhone = true; human.hold(null); human.phone(true); }
      measure(p); human.group.position.set(x, walk.height(track), z); this.place(p); this.scene.add(human.group); this.peds.push(p); return;
    }
  }

  private place(p: Ped) {
    const { x: x0, z: z0 } = from(p), { x: x1, z: z1 } = to(p);
    p.x = x0 + (x1 - x0) * p.t;
    p.z = z0 + (z1 - z0) * p.t;
    const x = p.x + p.ox, z = p.z + p.oz;
    p.human.group.position.set(x, p.state === 'walk' ? groundHeight(x, z, p.human.group.position.y + 0.5) : p.human.group.position.y, z);
  }

  /** Zur Bank gehen (Versatz zum Gehwegpunkt abbauen), dort drehen und setzen. */
  private sitDown(p: Ped, dt: number) {
    const seat = p.seat!;
    const tx = seat.x - p.x, tz = seat.z - p.z; // Soll-Versatz
    const ex = tx - p.ox, ez = tz - p.oz, d = Math.hypot(ex, ez);
    const sp = SIT_WALK * dt;
    if (d > 0.05) { const m = Math.min(d, sp) / d; p.ox += ex * m; p.oz += ez * m; }
    this.place(p);
    if (d > 0.3) { // unterwegs: Blick in Gehrichtung
      turnTo(p.human.group, Math.atan2(ex, ez), dt);
      p.human.animate(SIT_WALK, dt);
    } else {
      turnTo(p.human.group, seat.ry, dt * 2);
      p.sitK = Math.min(1, (p.sitK ?? 0) + dt * 2.5);
      p.human.sit(p.sitK); p.human.animate(0, dt);
    }
  }

  /** Auf der Kante: rechts halten (Versatz weich nachgeführt, rundet Ecken ab), Blick weich in Gehrichtung. */
  private steer(p: Ped, dt: number) {
    const a = from(p), b = to(p), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    const k = 1 - Math.exp(-dt * 2.5);
    let mx = ((-dz / l) * p.lane - p.ox) * k, mz = ((dx / l) * p.lane - p.oz) * k;
    const m = Math.hypot(mx, mz), cap = LATERAL_SPEED * dt; // große Abweichung (nach Hilfe, Sprung, Sturz) in Schritttempo abbauen
    if (m > cap) { mx *= cap / m; mz *= cap / m; }
    p.ox += mx; p.oz += mz;
    this.place(p);
    turnTo(p.human.group, Math.atan2(dx, dz), dt);
  }

  /** Passanten aus dem Spiel nehmen (Rettungsdienst lädt ihn ein). */
  removePed(p: Ped) { const i = this.peds.indexOf(p); if (i >= 0) this.remove(i); }

  private remove(i: number) {
    if (this.peds[i].seat) this.seatsTaken.delete(this.peds[i].seat!);
    this.scene.remove(this.peds[i].human.group);
    this.peds.splice(i, 1);
  }

  update(dt: number, px: number, pz: number, vehicles: Vehicle[], time = Infinity, world: ChunkManager | null = null) {
    this.witnessT -= dt;
    if (this.witnessT <= 0) { this.witnessT = 2; this.scanVictims(); }
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      const pd = Math.hypot(p.x - px, p.z - pz);
      if (p.taken) continue; // Sanitäter tragen ihn gerade
      if (pd > (p.hp <= 0 ? CORPSE_REACH : 160) || !(p.track ? inBonn(p.x, p.z) : isCityChunk(Math.floor(p.x / CHUNK_SIZE), Math.floor(p.z / CHUNK_SIZE)))) { this.remove(i); continue; }

      if (p.rising !== undefined) { p.rising -= dt * 2.5; if (p.rising <= 0) { p.rising = undefined; p.human.sit(0); } else p.human.sit(p.rising); }
      if ((p.pause !== undefined || p.walkPhone) && (p.state === 'down' || p.panic > 0 || p.help || p.angry || p.freezeT !== undefined || p.flee)) this.alertPed(p);
      if (p.state === 'down') {
        this.offGraph(p);
        p.downT += dt;
        p.x += p.vx * dt; p.z += p.vz * dt;
        p.vx *= Math.exp(-3 * dt); p.vz *= Math.exp(-3 * dt);
        p.human.fall(Math.min(1, p.downT / 0.35));
        const gy = p.human.group.position.y;
        p.human.group.position.set(p.x, Math.max(groundHeight(p.x, p.z, gy + 0.5), gy - 9 * dt), p.z); // über die Brückenkante geschleudert: fällt
        p.human.animate(0, dt);
        if (p.hp > 0) { // niedergeschlagen: steht nach der Betäubung wieder auf
          if (p.injured) { if (p.downT > 150) this.remove(i); } // liegt, bis der Rettungswagen kommt
          else if (p.downT > Math.max(0.5, p.stun)) { p.state = 'walk'; p.stun = 0; p.human.fall(0); this.reanchor(p); } // steht dort auf, wo er liegt
        } else if (p.downT > CORPSE_STAY) this.remove(i); // Tote bleiben liegen, bis ein Zeuge sie findet und der Rettungswagen kommt
        continue;
      }

      if (p.dodgeMem && !p.dodge && (p.dodgeMem.t -= dt) <= 0) p.dodgeMem = undefined;
      // Panik bei schnellen Fahrzeugen in der Nähe, Treffer bei Kontakt
      for (const v of vehicles) {
        const sp = v.speed;
        if (sp < 3) continue;
        const dx = p.x - v.x, dz = p.z - v.z;
        const d = Math.hypot(dx, dz);
        if (d > 12 || Math.abs(v.group.position.y - p.human.group.position.y) > 2.2) continue; // anderes Stockwerk (Brücke/Straße darunter)
        const s = Math.sin(v.heading), c = Math.cos(v.heading);
        const lx = dx * -c + dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) < v.spec.width / 2 + 0.3 && Math.abs(lz) < v.spec.length / 2 + 0.3 && (v.careful || sp < GENTLE_SPEED) && v.aiControlled && !p.injured) {
          // Einsatzfahrer bremst (oder ein KI-Wagen rangiert langsam): der Passant wird seitlich aus dem Weg gedrängt und stolpert, statt angefahren zu werden
          const side = lx >= 0 ? 1 : -1, push = v.spec.width / 2 + 0.35 - Math.abs(lx);
          this.offGraph(p);
          p.x += -c * side * push; p.z += s * side * push;
          if (!p.dodge) {
            const keep = p.help?.mode === 'witness' ? { ...p.help, asker: undefined } : undefined;
            if (keep) { p.human.wave(false); p.help = undefined; } else this.dropHelp(p);
            p.pause = undefined; p.dodge = { vx: -c * side * 3, vz: s * side * 3, t: 0.35, fx: v.x, fz: v.z, keep };
          }
          continue;
        }
        if (Math.abs(lx) < v.spec.width / 2 + 0.3 && Math.abs(lz) < v.spec.length / 2 + 0.3) {
          this.dropHelp(p);
          p.state = 'down';
          p.downT = 0;
          p.vx = v.vx * 0.8; p.vz = v.vz * 0.8;
          p.hp -= sp * 3.5; // Aufprall: schnell = tot, mittel = schwer verletzt
          if (p.hp > 0 && p.hp < 18) p.injured = true;
          if (p.hp <= 0) { p.hp = 0; p.stun = 0; }
          this.onHit.forEach((f) => f(v));
          break;
        }
        if (sp > 8 && d < 8 && !p.help && !p.dodge?.keep && !(p.track && v.aiControlled && Math.abs(lx) > v.spec.width / 2 + 0.9)) p.panic = 3; // in Bonns engen Straßen fährt der Verkehr dicht am Gehweg vorbei: das allein erschreckt niemanden // Helfer, Anrufer und Zeugen halten vorbeifahrenden Verkehr aus (Sprung zur Seite bleibt)
        const dodge = !p.dodge && !p.bridge && !p.angry && !p.injured && p.freezeT === undefined ? dodgeFor(p.x, p.z, v.x, v.z, v.heading, sp, v.spec.width, v.spec.length, p.dodgeMem?.side) : null;
        if (dodge) { // ein wartender Zeuge springt nur zur Seite und nimmt danach seinen Platz wieder ein
          const keep = p.help?.mode === 'witness' ? { ...p.help, asker: undefined } : undefined;
          if (keep) { p.human.wave(false); p.help = undefined; } else this.dropHelp(p);
          p.pause = undefined; p.dodge = { vx: dodge.vx, vz: dodge.vz, t: dodge.t, fx: v.x, fz: v.z, keep };
          p.dodgeMem = { side: p.dodgeMem?.side ?? dodge.side, t: DODGE_MEMORY }; // nächste Reaktion: Sprung zur selben Seite
        }
      }
      if (p.state === 'down') { if (p.dodge) { p.dodge = undefined; p.human.crouch(0); } continue; }
      if (p.dodge) { // Hechtsprung zur Seite (oder erstarrt), danach Panik und zurück aufs Gehwegraster
        this.offGraph(p);
        const dg = p.dodge, g = p.human.group;
        dg.t -= dt;
        const moving = dg.vx !== 0 || dg.vz !== 0;
        if (moving) { p.x += dg.vx * dt; p.z += dg.vz * dt; turnTo(g, Math.atan2(dg.vx, dg.vz), dt * 2); } // weich, nicht schlagartig
        g.position.set(p.x, groundHeight(p.x, p.z, g.position.y + 0.5), p.z);
        if (world) { world.resolveCollisions(g.position, 0.35); p.x = g.position.x; p.z = g.position.z; }
        p.human.crouch(moving ? 0.85 : 0.4);
        p.human.animate(moving ? 5 : 0, dt);
        if (dg.t <= 0) { p.human.crouch(0); p.dodge = undefined; if (dg.keep) p.help = dg.keep; else { p.panic = 4; p.flee = { x: dg.fx, z: dg.fz }; this.reanchor(p); } }
        continue;
      }

      if (p.help) { // geht zum Opfer, kniet dort (Hilfe) oder telefoniert (Anruf)
        if (p.help.mode === 'aid' || p.help.mode === 'call' || p.help.mode === 'witness' || p.help.mode === 'gawk') this.offGraph(p);
        const h = p.help, dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz);
        if (p.panic > 0) this.dropHelp(p);
        else if (h.mode === 'spot') { // hat den Gesuchten erkannt, schaut hin und telefoniert
          p.human.group.rotation.y = Math.atan2(dx, dz);
          p.human.animate(0, dt);
          h.t -= dt;
          if (h.t <= 0) { this.dropHelp(p); this.reanchor(p); this.onSighting.forEach((f) => f(h.x, h.z)); }
          continue;
        } else if (h.mode === 'report') { // steht, schaut zum Überfall und telefoniert
          p.human.group.rotation.y = Math.atan2(dx, dz);
          p.human.animate(0, dt);
          h.t -= dt;
          if (h.t <= 0) { this.dropHelp(p); this.becomeWitness(p, h.x, h.z, Math.max(WITNESS_STAND_FAR, Math.min(Math.hypot(p.x - h.x, p.z - h.z), 14)), true); this.onReport.forEach((f) => f(h.x, h.z)); } // bleibt als Zeuge
          continue;
        } else if (h.mode === 'gawk') { // stellt sich an den Gehweg und schaut, manche filmen
          const st = h.stand!, sx = st.x - p.x, sz = st.z - p.z, sd = Math.hypot(sx, sz), g = p.human.group;
          if (sd > 0.4) {
            p.x += (sx / sd) * 1.4 * dt; p.z += (sz / sd) * 1.4 * dt;
            g.rotation.y = Math.atan2(sx, sz);
            g.position.set(p.x, groundHeight(p.x, p.z, g.position.y + 0.5), p.z);
            if (world) { world.resolveCollisions(g.position, 0.35); p.x = g.position.x; p.z = g.position.z; }
            p.human.animate(1.4, dt);
          } else {
            g.rotation.y = Math.atan2(dx, dz);
            if (!h.done && (p.speed * 13.7) % 1 < 0.5) { h.done = true; p.human.hold(null); p.human.phone(true, true); } // filmt
            p.human.animate(0, dt);
          }
          h.t -= dt;
          if (h.t <= 0) this.dropHelp(p);
          continue;
        } else if (h.mode === 'witness') { // wartet am Ort auf die Polizei, beim Gespräch zum Beamten gedreht und gestikulierend
          const st = h.stand ?? { x: p.x, z: p.z }, sx = st.x - p.x, sz = st.z - p.z, sd = Math.hypot(sx, sz);
          const g = p.human.group;
          if (sd > 0.4 && !h.asker) {
            p.x += (sx / sd) * 1.4 * dt; p.z += (sz / sd) * 1.4 * dt;
            g.rotation.y = Math.atan2(sx, sz);
            g.position.set(p.x, groundHeight(p.x, p.z, g.position.y + 0.5), p.z);
            if (world) { world.resolveCollisions(g.position, 0.35); p.x = g.position.x; p.z = g.position.z; }
            p.human.animate(1.4, dt);
          } else {
            const look = h.asker ?? { x: h.x, z: h.z };
            g.rotation.y = Math.atan2(look.x - p.x, look.z - p.z);
            p.human.wave(!!h.asker && Math.sin(h.t * 2.3 + p.speed * 9) > 0.2); // erzählt mit den Händen
            p.human.animate(0, dt);
          }
          if (!h.asker) h.t -= dt;
          if (h.t <= 0) this.dropHelp(p); // kehrt ohne Sprung aufs Raster zurück
          continue;
        } else if (d > 1.7) {
          p.x += (dx / d) * 2.4 * dt; p.z += (dz / d) * 2.4 * dt;
          p.human.group.rotation.y = Math.atan2(dx, dz);
          p.human.group.position.set(p.x, groundHeight(p.x, p.z, p.human.group.position.y + 0.5), p.z);
          p.human.animate(2.4, dt);
          continue;
        } else {
          p.human.group.rotation.y = Math.atan2(dx, dz);
          p.human.crouch(h.mode === 'aid' ? 0.7 : 0);
          p.human.animate(0, dt);
          if (h.mode === 'call' && !h.done) { h.done = true; this.onWitness.forEach((f) => f(h.x, h.z)); }
          h.t -= dt;
          if (h.t <= 0) { p.human.crouch(0); if (h.mode === 'call') this.becomeWitness(p, h.x, h.z, WITNESS_STAND); else this.dropHelp(p); } // Anrufer bleibt als Zeuge, Helfer geht weiter
          continue;
        }
      }

      // Zug: wer auf dem Gleis vom fahrenden Zug erfasst wird, geht zu Boden und bleibt liegen
      if (railState.speed > 1.5 && p.z > RAIL_Z - 1.9 && p.z < RAIL_Z + RAIL_SPAN + 1.9) {
        const hit = railState.cars.find((c) => Math.abs(p.z - c.z) < 1.9 && Math.abs(p.x - c.x) < c.hl + 0.3);
        if (hit) {
          p.state = 'down'; p.downT = 0; p.hp = 0;
          p.vx = railState.dir * railState.speed * 0.6; p.vz = 0;
          this.onTrainHit.forEach((f) => f(p));
          continue;
        }
      }

      // Wütender Passant: läuft auf den Spieler zu und schlägt zu (gibt auf, wenn der Spieler weit weg ist)
      if (p.angry) {
        p.bridge = undefined; p.bridgePlan = null;
        const dx = px - p.x, dz = pz - p.z, d = Math.hypot(dx, dz);
        if (d > 45) { this.remove(i); continue; }
        const sp = d > 1.2 ? 3.4 : 0;
        if (sp > 0) { p.x += (dx / d) * sp * dt; p.z += (dz / d) * sp * dt; }
        const g = p.human.group;
        g.position.set(p.x, groundHeight(p.x, p.z, g.position.y + 0.5), p.z);
        if (world) { world.resolveCollisions(g.position, 0.4); p.x = g.position.x; p.z = g.position.z; }
        g.rotation.y = Math.atan2(dx, dz);
        p.human.animate(sp, dt);
        p.atkCd -= dt;
        if (d < 1.6 && p.atkCd <= 0) { p.atkCd = 1.1; p.punchT = 1; p.punchVar = p.punchVar === 0 ? 1 : 0; this.onAttack.forEach((f) => f(7)); }
        if (p.punchT > 0) { p.punchT = Math.max(0, p.punchT - dt * 3); p.human.punch(1 - p.punchT, p.punchVar); }
        continue;
      }

      if (p.freezeT !== undefined) { // Überfall: Hände hoch, stehen bleiben, dann Panik
        p.freezeT -= dt;
        if (p.freezeT > 0) { p.human.handsUp(Math.min(1, (ROB_FREEZE - p.freezeT) / 0.25)); p.human.animate(0, dt); continue; }
        p.freezeT = undefined; p.human.handsUp(0);
      }
      p.panic = Math.max(0, p.panic - dt);
      const spd = p.speed * (p.panic > 0 ? 2.4 : 1);
      // Auf der Überführung: Rampe hoch, drüber, am anderen Ende zurück ins Raster
      if (p.bridge) {
        const b = p.bridge;
        b.s += b.plan.dir * spd * dt;
        const ang = b.plan.axis === 'z' ? (b.plan.dir === 1 ? 0 : Math.PI) : (b.plan.dir === 1 ? Math.PI / 2 : -Math.PI / 2);
        if (b.plan.dir * b.s >= b.plan.reach) {
          const e = b.plan.exit;
          p.ni = e.ni; p.nj = e.nj; p.ti = e.ti; p.tj = e.tj; p.pi = e.ni; p.pj = e.nj;
          p.t = b.plan.exitT; p.len = EDGE_LEN; p.bridge = undefined; p.bridgePlan = null;
          this.place(p);
        } else {
          const q = bridgePos(b.plan, b.s);
          const k = Math.exp(-dt * 2.5); // Seitenversatz vom Aufsteigen oder nach einem Sturz weich abbauen
          p.ox *= k; p.oz *= k; p.x = q.x; p.z = q.z;
          p.human.group.position.set(q.x + p.ox, q.y, q.z + p.oz);
        }
        p.human.group.rotation.y = ang;
        p.human.animate(spd, dt);
        continue;
      }
      // Vor dem Überweg warten, bis die Ampel für den Querverkehr rot ist
      if (p.track && p.t < 0.02 && p.panic <= 0 && Number.isFinite(time) && onCrossing(p) && !bonnTown.walk!.mayCross(p.track.pts[1], p.x, p.z, p.len / p.speed + 1, time, vehicles)) { // wer zu lange wartet, geht anders weiter
        if ((p.waitT = (p.waitT ?? 0) + dt) > 25) { this.reanchor(p); p.waitT = 0; }
        this.steer(p, dt); p.human.animate(0, dt); continue;
      }
      if (p.track && p.panic <= 0 && bonnTown.bahn?.wartet(p.x, p.z, p.track.pts[1].x, p.track.pts[1].z)) { this.steer(p, dt); p.human.animate(0, dt); continue; } // Schranken in Bonn sind zu
      if (!p.track && p.t < 0.02 && p.panic <= 0 && Number.isFinite(time)) {
        const di = p.ti - p.ni, dj = p.tj - p.nj;
        const crossing = di !== 0 ? isCrossing(p.ni, di as 1 | -1) : isCrossing(p.nj, dj as 1 | -1);
        if (crossing && !pedMayCross(time, di !== 0 ? 'z' : 'x', p.len / p.speed + 1)) {
          p.human.animate(0, dt);
          continue;
        }
      }
      // Geschlossener Bahnübergang: vor dem Gleisband warten, wer schon darauf steht, geht weiter
      if (p.panic <= 0 && railState.closed.size > 0) {
        const mid = RAIL_Z + RAIL_SPAN / 2, off = Math.abs(p.z - mid);
        const k = Math.round((p.x - gapX(0)) / CELL);
        if (off > 3.6 + RAIL_SPAN / 2 && off < 10 + RAIL_SPAN / 2 && railState.closed.has(k) && Math.abs(p.x - gapX(k)) < ROAD / 2 + 3) {
          const dz = nodeCoord(p.tj) - nodeCoord(p.nj);
          if ((mid - p.z) * dz > 0) { p.human.animate(0, dt); continue; }
        }
      }
      if (p.panic <= 0 && railState.cars.length > 0 && pedMustWaitForTrain(p.x, p.z, Math.sign(nodeCoord(p.tj) - nodeCoord(p.nj)))) { p.human.animate(0, dt); continue; } // Zug steht oder naht: vor dem Gleis warten
      // Gelegentlich stehen bleiben: telefonieren oder sich umsehen (nur ruhig, mitten auf dem Gehweg, nicht auf Überwegen)
      if (p.pause === undefined && p.panic <= 0 && !p.bridgePlan && (p.nextPause -= dt) <= 0) {
        if (!onCrossing(p) && p.t > 0.15 && p.t < 0.85) {
          const seat = Math.random() < SIT_CHANCE && !p.walkPhone ? world?.seatNear(p.x + p.ox, p.z + p.oz, SIT_REACH, this.seatsTaken) ?? null : null;
          if (seat) { p.seat = seat; this.seatsTaken.add(seat); p.pause = rand(14, 40); p.activity = 'sit'; p.sitK = 0; }
          else p.pause = rand(2.5, 7);
          if (!seat) p.activity = Math.random() < 0.45 && !p.walkPhone ? 'phone' : 'look';
          if (p.activity === 'phone') { p.human.hold(null); p.human.phone(true); }
        } else p.nextPause = 2;
      }
      if (p.pause !== undefined) {
        if ((p.pause -= dt) <= 0) this.endPause(p);
        else if (p.seat) { this.sitDown(p, dt); continue; }
        else { this.steer(p, dt); p.human.animate(0, dt); continue; }
      }
      p.t += (spd * dt) / p.len;
      if (p.bridgePlan && p.t >= p.bridgePlan.boardT && p.t < p.bridgePlan.boardT + 0.2) { // Rampe erreicht: auf die Brücke steigen
        p.bridge = { plan: p.bridgePlan, s: boardS(p.bridgePlan) };
        p.bridgePlan = null;
        continue;
      }
      if (p.t >= 1) {
        this.pickNext(p); // beginnt das neue Stück bei 0
      }
      this.steer(p, dt);
      p.human.animate(spd, dt);
    }

    let living = 0, dead = 0;
    for (const p of this.peds) if (p.hp > 0) living++; else dead++;
    if (dead > CORPSE_MAX) { // zu viele Tote: der älteste unbeobachtete verschwindet
      let k = -1;
      this.peds.forEach((p, i) => { if (p.hp <= 0 && !p.taken && (k < 0 || p.downT > this.peds[k].downT)) k = i; });
      if (k >= 0) this.remove(k);
    }
    if (living < this.target) this.spawn(px, pz);
  }
}
