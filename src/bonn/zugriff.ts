/**
 * Zugriffstaktik von SEK und GSG 9 in Bonn: Der Trupp sammelt sich am Wagen, rückt hinter dem Schildträger in Reihe vor (Hand auf der Schulter
 * des Vordermanns), fächert vor dem Gesuchten auf, wirft eine Blendgranate und greift zu; zwei sichern kniend. Streifenbeamte halten
 * währenddessen den Ring. Die Rechnung (`Trupp`, `platz`) ist frei von Three.js-Szene und testbar, Figuren stellt `haltung`.
 */
import * as THREE from 'three';
import type { Human } from '../npc/human';
import type { Auftrag, KraftArt } from '../npc/ortsKraefte';
import type { Officer, PoliceManager } from '../npc/police';
import { pose, type Arm } from '../npc/pose';
import { gearGeometry, gearMat } from '../traffic/gearModels';

export type Phase = 'sammeln' | 'vor' | 'faechern' | 'zugriff';
interface Pt { x: number; z: number }
/** Umstelltes Haus: Tür, Richtung nach draußen und freier Platz. */
export interface Belagert extends Pt { nx: number; nz: number; frei(x: number, z: number): boolean }
/** Abstand der Spezialkräfte und der Streifen zur Tür (m). */
export const BELAGERN = 11, BELAGERN_RING = 19;
/** Platz des `nr`-ten Beamten vor der umstellten Tür: im Halbkreis, abwechselnd rechts und links der Achse, sonst näher heran. */
export function belagerPlatz(b: Belagert, nr: number, r: number): Pt {
  const a0 = Math.atan2(b.nx, b.nz), w = (nr % 2 ? 1 : -1) * (0.16 + Math.floor((nr % 10) / 2) * 0.27), weit = r + Math.floor(nr / 10) * 2;
  for (const k of [1, 0.85, 0.7, 0.55]) for (const q of [1, 0.6, 0.25, -0.4]) { const x = b.x + Math.sin(a0 + w * q) * weit * k, z = b.z + Math.cos(a0 + w * q) * weit * k; if (b.frei(x, z)) return { x, z }; }
  return { x: b.x + b.nx * r * 0.6, z: b.z + b.nz * r * 0.6 };
}
/** Abstand der Reihe, Ende der Annäherung, Ring der Streifen und Umkreis, in dem Spezialkräfte ihn auslösen (m). */
export const REIHE = 0.95, FAECHER = 12, RING = 21, RING_AB = 45;
/** So lange (s) sammelt der Trupp höchstens; so lange steht der Fächer vor dem Zugriff; Pause zwischen zwei Blendgranaten. */
export const SAMMELN_MAX = 7, FAECHER_ZEIT = 2.4, BLEND_PAUSE = 25;
/** Fächer: Winkel zur Achse und Abstand je Platz im Trupp; 0 ist der Schildträger. */
const FAECHER_PLATZ: readonly (readonly [winkel: number, abstand: number])[] = [[0, 5.5], [0.62, 7], [-0.62, 7], [1.15, 8.5]];

export interface Trupp { art: KraftArt; phase: Phase; t: number; blend: number; leute: Officer[]; /** Ausgangspunkt (Wagen oder Landestelle) */ start: Pt; /** Achse vom Gesuchten zum Trupp, beim Auffächern festgehalten */ achse: number; wurf?: { t: number; wer: Officer; von: THREE.Vector3; nach: THREE.Vector3; y: number; los: boolean; /** Granate in der Luft */ m?: THREE.Mesh } }

/** Phasenwechsel eines Trupps; `da`: Zahl der Leute, die auf ihrem Platz stehen, `d`: Abstand des Ersten zum Gesuchten. */
export function naechstePhase(t: Pick<Trupp, 'phase' | 't'>, da: number, leute: number, d: number, still: boolean): Phase {
  if (t.phase === 'sammeln') return d < FAECHER ? 'faechern' : (leute >= 3 && da >= leute) || t.t > SAMMELN_MAX ? 'vor' : 'sammeln';
  if (t.phase === 'vor') return d < FAECHER ? 'faechern' : 'vor';
  if (d > FAECHER + 8) return 'vor';
  if (t.phase === 'faechern') return still && t.t > FAECHER_ZEIT ? 'zugriff' : 'faechern';
  return still ? 'zugriff' : 'faechern';
}
/** Platz des `nr`-ten im Fächer um den Gesuchten; `achse` = Richtung vom Gesuchten zum Trupp. */
export function platz(nr: number, achse: number, x: number, z: number): Pt { const [w, r] = FAECHER_PLATZ[nr % 4]; return { x: x + Math.sin(achse + w) * r, z: z + Math.cos(achse + w) * r }; }

const SCHILD: Arm = [-1.02, 0.02, -0.72, 0.25], SCHULTER: Arm = [-1.42, 0.12, -0.3], TIEF_R: Arm = [-0.5, 0.05, -1.05, 0.5], TIEF_L: Arm = [-0.85, 0.12, -0.95, 0.2], FAUST: Arm = [-1.5, -0.45, -1.55], VORWAERTS: Arm = [-1.65, 0.1, -0.25], SPRICH: Arm = [-0.42, -0.12, -2.25, 0], WURF_AUS: Arm = [0.75, -0.5, -1.3], WURF_VOR: Arm = [-2.1, 0.05, -0.25];
interface Koerper { knie: number; hand: number; schild?: THREE.Mesh; zeichen: number; funk: number }
const flugGeo = new THREE.SphereGeometry(0.05, 6, 5), blitzMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, fog: false }), rauchMat = new THREE.MeshBasicMaterial({ color: 0xd8dadc, transparent: true, opacity: 0.5, depthWrite: false });

export class Zugriff {
  readonly trupps = new Map<object, Trupp>();
  /** Meldungen für den Funk (leert `funkverkehr.ts`). */
  readonly meldungen: { art: KraftArt; was: Phase | 'blend'; wer: Officer }[] = [];
  /** Blendgranate zündet: Ort und Abstand zum Spieler (Ton und Bild setzt `funkverkehr.ts`). */
  onBlend: ((x: number, y: number, z: number, d: number) => void) | null = null;
  /** Umstelltes Haus (`raub.ts`): Alle halten Abstand zur Tür, niemand stürmt oder schießt. */
  get belagert() { return this.haus; }
  set belagert(b: Belagert | null) { if (b === this.haus) return; this.haus = b; this.plaetze = new WeakMap(); this.zahl = [0, 0]; }
  private haus: Belagert | null = null; private plaetze = new WeakMap<Officer, Pt>(); private zahl: [number, number] = [0, 0];
  private koerper = new WeakMap<Human, Koerper>();
  private ziel: Pt = { x: 0, z: 0 }; private still = false; private nah = false; private uhr = 0;
  private blitze: { m: THREE.Mesh; rauch: THREE.Mesh; t: number }[] = [];
  private scene: THREE.Object3D | null = null;

  private leib(h: Human) { let k = this.koerper.get(h); if (!k) this.koerper.set(h, k = { knie: 0, hand: 0, zeichen: 0, funk: 0 }); return k; }
  /** Beamter greift für `s` Sekunden zur Sprechtaste. */
  sprich(h: Human, s: number) { this.leib(h).funk = s; }

  update(p: PoliceManager, dt: number, stars: number, x: number, z: number, speed: number) {
    this.uhr += dt; this.ziel = { x, z }; this.still = speed < 3.5; const gruppen = new Map<object, Officer[]>();
    for (const o of p.officers) if (o.kraft && o.state === 'run') { const k = o.car ?? o.trupp ?? p; const l = gruppen.get(k); if (l) l.push(o); else gruppen.set(k, [o]); }
    for (const [k, t] of this.trupps) if (!gruppen.has(k) || !stars) { if (t.wurf) this.wurfWeg(t); this.trupps.delete(k); }
    this.nah = false;
    if (stars) for (const [k, leute] of gruppen) {
      const o = leute[0]; let t = this.trupps.get(k); this.scene ??= o.human.group.parent;
      if (!t) { this.trupps.set(k, t = { art: o.kraft!, phase: 'sammeln', t: 0, blend: 0, leute, start: o.car ? { x: o.car.x, z: o.car.z } : { x: o.x, z: o.z }, achse: 0 }); }
      t.leute = leute; t.t += dt; t.blend -= dt;
      const d = Math.hypot(leute[0].x - x, leute[0].z - z), da = leute.filter((q, i) => { const s = this.sammelPlatz(t!, i); return Math.hypot(q.x - s.x, q.z - s.z) < 0.9; }).length, neu = this.haus ? (t.phase === 'sammeln' && t.t < 2 ? 'sammeln' : 'faechern') : naechstePhase(t, da, leute.length, d, this.still); if (this.haus && t.phase === 'faechern') { t.t = Math.min(t.t, 0.4); t.achse = Math.atan2(this.haus.nx, this.haus.nz); }
      if (t.phase !== 'faechern' && t.phase !== 'zugriff') t.achse = Math.atan2(leute[0].x - x, leute[0].z - z);
      if (neu !== t.phase) { t.phase = neu; t.t = 0; this.leib(leute[0].human).zeichen = 1.3; this.meldungen.push({ art: t.art, was: neu, wer: leute[0] }); }
      if (d < RING_AB) this.nah = true;
      if (t.phase === 'faechern' && !t.wurf && t.blend <= 0 && t.t > 0.5 && this.still && d > 3.5 && leute.length > 1) { const w = leute[Math.min(2, leute.length - 1)], a = Math.atan2(w.x - x, w.z - z); t.blend = BLEND_PAUSE; t.wurf = { t: 0, wer: w, von: new THREE.Vector3(), nach: new THREE.Vector3(x + Math.sin(a) * 1.8, 0, z + Math.cos(a) * 1.8), y: w.human.group.position.y, los: false }; this.meldungen.push({ art: t.art, was: 'blend', wer: w }); }
      if (t.wurf) this.wirf(t, dt, x, z);
    }
    for (let i = this.blitze.length - 1; i >= 0; i--) { const b = this.blitze[i]; b.t += dt; b.m.visible = b.t < 0.12; b.rauch.scale.setScalar(0.3 + b.t * 1.4); b.rauch.position.y += dt * 0.5; b.rauch.visible = b.t < 1.6; if (b.t > 1.7) { b.m.removeFromParent(); b.rauch.removeFromParent(); this.blitze.splice(i, 1); } }
  }
  private sammelPlatz(t: Trupp, i: number): Pt { const a = Math.atan2(this.ziel.x - t.start.x, this.ziel.z - t.start.z), r = (t.leute[0]?.car ? 4.6 : 1.5) - i * REIHE; const s = Math.sin(a), c = Math.cos(a), q = t.leute[0]?.car ? 1.9 : 0; return { x: t.start.x + s * r + c * q, z: t.start.z + c * r - s * q }; }

  auftrag(o: Officer): Auftrag | null {
    const { x, z } = this.ziel;
    if (this.haus) { // umstellt: fester Platz vor der Tür, Waffe im Anschlag
      if (o.post || o.army) return null; let p = this.plaetze.get(o); if (!p) { const k = o.kraft ? 0 : 1; this.plaetze.set(o, p = belagerPlatz(this.haus, this.zahl[k]++, k ? BELAGERN_RING : BELAGERN)); }
      const d = Math.hypot(p.x - o.x, p.z - o.z); return { ...p, halt: 0.5, tempo: d > 12 ? 4.4 : 3, zielt: d < 4 };
    }
    if (!o.kraft) { // Streife: Ring halten, sobald die Spezialkräfte übernehmen
      if (!this.nah || o.post || o.army) return null; const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz) || 1;
      return { x: x + (dx / d) * RING, z: z + (dz / d) * RING, halt: 1.5, tempo: d > RING + 12 ? 4.6 : 3, zielt: d < RING + 3 };
    }
    const t = [...this.trupps.values()].find((q) => q.leute.includes(o)); if (!t) return null; const i = t.leute.indexOf(o);
    if (t.wurf?.wer === o) return { x: o.x, z: o.z, halt: 1, tempo: 0, zielt: false };
    if (t.phase === 'sammeln') { const s = this.sammelPlatz(t, i); return { ...s, halt: 0.25, tempo: 3.6, zielt: false }; }
    if (t.phase === 'vor') {
      const d = Math.hypot(o.x - x, o.z - z); if (i === 0) return { x, z, halt: FAECHER - 1, tempo: d > 28 ? 3.6 : 2.3, zielt: d < 24 };
      const v = t.leute[i - 1], a = v.human.group.rotation.y; return { x: v.x - Math.sin(a) * REIHE, z: v.z - Math.cos(a) * REIHE, halt: 0.12, tempo: 4.4, zielt: false };
    }
    if (t.phase === 'zugriff' && (i === 1 || i === 2 || t.leute.length === 1)) { const a = t.achse + (i === 1 ? 0.95 : i === 2 ? -0.95 : 0); return { x: x + Math.sin(a) * 1.15, z: z + Math.cos(a) * 1.15, halt: 0.2, tempo: 3.4, zielt: true }; }
    return { ...platz(i, t.achse, x, z), halt: 0.4, tempo: 2.8, zielt: true };
  }
  /** Es schießt nicht: wer im Ring steht, wer den Schild trägt und wer noch in der Reihe geht. */
  schiesst(o: Officer): boolean {
    if (this.haus) return false;
    if (!o.kraft) return !this.nah; for (const t of this.trupps.values()) { const i = t.leute.indexOf(o); if (i >= 0) return i > 0 ? t.phase === 'faechern' || t.phase === 'zugriff' : t.leute.length === 1; } return true;
  }

  haltung(o: Officer, dt: number) {
    const h = o.human, k = this.leib(h), g = h.group; k.funk = Math.max(0, k.funk - dt); k.zeichen = Math.max(0, k.zeichen - dt);
    let t: Trupp | undefined, i = -1; if (o.kraft) for (const q of this.trupps.values()) if ((i = q.leute.indexOf(o)) >= 0) { t = q; break; }
    if (t) {
      const erster = i === 0 && t.leute.length > 1, faecher = t.phase === 'faechern' || t.phase === 'zugriff', steht = Math.hypot(o.x - (o.px ?? o.x), o.z - (o.pz ?? o.z)) < 0.3 * dt; o.px = o.x; o.pz = o.z;
      if (erster !== !!k.schild) { // der Vorderste nimmt den Schild
        if (erster) { const geo = gearGeometry('Schutzschild'), s = g.getObjectByName('spine'); if (geo && s) { k.schild = new THREE.Mesh(geo, gearMat); k.schild.name = 'Schutzschild'; k.schild.castShadow = true; k.schild.position.set(0.1, 0.12, 0.42); s.add(k.schild); o.waffe = 'pistol'; o.armed = false; } }
        else { k.schild?.removeFromParent(); k.schild = undefined; o.waffe = o.kraft === 'gsg9' ? 'rifle' : 'smg'; o.armed = false; }
      }
      if (erster) { pose(h, SCHILD, 1, 'L'); h.crouch(faecher ? 0.32 : 0.16); }
      else if (!faecher && i > 0) { // in der Reihe: Waffe tief, freie Hand auf der Schulter des Vordermanns
        pose(h, TIEF_R, 1, 'R'); k.hand += ((steht || t.phase === 'vor' ? 1 : 0) - k.hand) * Math.min(1, dt * 5); pose(h, TIEF_L, 1, 'L'); pose(h, SCHULTER, k.hand, 'L'); h.crouch(0.1);
      } else h.crouch(0);
      const knien = faecher && steht && t.phase !== 'zugriff' ? i === 1 || i === 3 : faecher && i === 3 && steht; k.knie += ((knien ? 1 : 0) - k.knie) * Math.min(1, dt * 5);
      if (k.knie > 0.02 && !erster) this.knie(h, k.knie);
      if (t.wurf?.wer === o) { const w = t.wurf.t; pose(h, TIEF_R, 1, 'R'); pose(h, w < 0.45 ? WURF_AUS : WURF_VOR, w < 0.45 ? Math.min(1, w / 0.3) : w < 0.9 ? Math.min(1, (w - 0.45) / 0.12) : Math.max(0, 1 - (w - 0.9) / 0.4), 'L'); }
      if (k.zeichen > 0 && erster) { /* der Schildträger hat keine Hand frei: Er nickt nach vorn */ const kopf = g.getObjectByName('head'); if (kopf) kopf.rotation.x += 0.22 * Math.max(0, Math.sin(k.zeichen * 9)); }
    } else if (k.schild) { k.schild.removeFromParent(); k.schild = undefined; }
    if (t && i === 1 && t.t < 1.2 && t.leute.length > 1) pose(h, t.phase === 'vor' ? VORWAERTS : FAUST, Math.min(1, t.t * 5, (1.2 - t.t) * 5), 'L'); // Truppführer hinter dem Schild gibt Handzeichen
    if (k.funk > 0 && t?.wurf?.wer !== o && k.schild === undefined) { pose(h, SPRICH, Math.min(1, k.funk * 4), 'L'); const kopf = g.getObjectByName('head'); if (kopf) { kopf.rotation.y += 0.35; kopf.rotation.x += 0.14; } }
  }
  /** Ein Knie am Boden, das andere Bein aufgestellt; der Oberkörper bleibt aufrecht im Anschlag. */
  private knie(h: Human, k: number) {
    h.crouch(k); const n = (s: string) => h.group.getObjectByName(s), m = (o: THREE.Object3D | undefined, v: number) => { if (o) o.rotation.x += (v - o.rotation.x) * k; };
    m(n('legL'), -1.5); m(n('kneeL'), 1.52); m(n('footL'), 0); m(n('legR'), 0.12); m(n('kneeR'), 1.5); m(n('footR'), 0.9); m(n('spine'), 0.06);
  }

  /** Der Wurf ist vorbei oder fällt aus: Die Granate verschwindet mit ihm. */
  private wurfWeg(t: Trupp) { t.wurf?.m?.removeFromParent(); t.wurf = undefined; }
  private wirf(t: Trupp, dt: number, x: number, z: number) {
    const w = t.wurf!, vor = w.t; w.t += dt; if (!w.los && w.wer.state !== 'run') { this.wurfWeg(t); return; } // geworfen ist geworfen: Danach fliegt sie auch ohne ihn weiter
    if (vor < 0.55 && w.t >= 0.55) { const g = w.wer.human.group; w.von.set(g.position.x, g.position.y + 1.9, g.position.z); w.los = true; }
    if (!w.los) return; const f = Math.min(1, (w.t - 0.55) / 0.85);
    const m = (w.m ??= new THREE.Mesh(gearGeometry('Blendgranate') ?? flugGeo, gearMat)); if (!m.parent) this.scene?.add(m); // je Wurf eine: Zwei Trupps werfen auch gleichzeitig
    m.position.lerpVectors(w.von, w.nach, f); m.position.y = w.von.y + (w.y + 0.06 - w.von.y) * f + Math.sin(f * Math.PI) * 1.3; m.rotation.set(w.t * 14, w.t * 5, 0);
    if (f >= 1 && w.t > 1.55) {
      const b = { m: new THREE.Mesh(blitzGeo, blitzMat), rauch: new THREE.Mesh(blitzGeo, rauchMat), t: 0 }; for (const q of [b.m, b.rauch]) { q.position.copy(m.position); this.scene?.add(q); } b.rauch.position.y += 0.2; this.blitze.push(b);
      this.onBlend?.(m.position.x, m.position.y, m.position.z, Math.hypot(m.position.x - x, m.position.z - z)); this.wurfWeg(t);
    }
  }
}
const blitzGeo = new THREE.SphereGeometry(0.75, 12, 8);
