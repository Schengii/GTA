/**
 * Bahnübergänge in Bonn (nachgeladen mit den Bahnen): stellt Andreaskreuze, Lichtzeichen und Schranken aus `scripts/blender/bonn_schranken.py`
 * (`schranken.bin`) an die 49 Übergänge aus `bahn.bin` und schaltet sie nach der Ankunft der Züge: erst Gelb, dann Rot, dann senken sich die Bäume.
 * Autos halten über `Crossings.bahn` (`traffic.ts`), Fußgänger über `wartet`.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { merge, paint, type Geo } from '../render/vcGeo';
import { carModel } from '../vehicles/carData';
import type { ChunkManager } from '../world/chunkManager';
import { type Collider, groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { lackMat } from './bahnModell';
import { type BahnBetrieb, type Uebergang, type Zug, stelle } from './bahnNetz';
import type { BahnHalt, Crossings } from './crossings';
import type { P2 } from './roadGraph';

/** Längen der Schrankenbäume (m) und Drehpunkt wie im Blender-Skript. */
export const BAUM = [3, 4.5, 6, 7.5, 9] as const; const DREH = 1.02, OFFEN = 1.45;
/** Aufbau und Abbau (m um den Spieler). */
const NAH = 330, WEG = 390;
/** Gelb (s), Rot bis zum Senken, Senken, Heben; Bäume auf der Ausfahrtseite folgen später. */
const GELB = 3, ROT = 5, SENKEN = 7, HEBEN = 6, AUSFAHRT = 3;
const vorlauf = (u: Uebergang) => (u.stadt ? 20 : 26);

/** Lage der Haltelinie und der Schranke: Meter von der Mitte entlang der Straße. */
export function masse(u: Uebergang) { const quer = Math.max(0.35, Math.abs(u.dx * u.gz - u.dz * u.gx)), schraeg = Math.sqrt(1 - Math.min(1, quer * quer)), a = u.halb + (2.9 + (u.w / 2) * schraeg) / quer; return { quer, a, halt: a + 1.2 }; }
/** Passender Baum: über die halbe oder die ganze Fahrbahn. */
export const baumlaenge = (u: Uebergang) => { const soll = u.art === 3 ? u.w + 0.9 : u.w / 2 + 0.6; return u.art === 3 ? BAUM.find((l) => l >= soll) ?? 9 : BAUM.reduce((p, l) => (Math.abs(l - soll) < Math.abs(p - soll) ? l : p)); };

/** Ablauf an einem Übergang (rein, testbar). */
export class Schranke {
  licht: 'aus' | 'gelb' | 'rot' = 'aus'; /** Bäume 0 offen … 1 geschlossen: Einfahrt und Ausfahrt */ ein = 0; aus = 0; private t = 0; private steigt = false;
  constructor(readonly vorlauf: number, readonly baeume: boolean) {}
  /** Müssen Autos und Fußgänger warten? */
  get zu() { return this.licht !== 'aus'; }
  /** Läutewerk: bis die Bäume unten sind. */
  get laeutet() { return this.licht !== 'aus' && !this.steigt && (this.baeume ? this.ein < 1 : this.t < 20); }
  /** `ankunft`: Sekunden bis zum nächsten Zug (0 = er ist da). `sofort`: ohne Ablauf in den passenden Zustand. */
  step(dt: number, ankunft: number, sofort = false) {
    const kommt = ankunft < this.vorlauf || (this.zu && !this.steigt && ankunft < this.vorlauf + 10);
    if (sofort) { this.licht = kommt ? 'rot' : 'aus'; this.ein = this.aus = kommt && this.baeume ? 1 : 0; this.t = kommt ? 99 : 0; this.steigt = false; return; }
    if (kommt && (this.licht === 'aus' || this.steigt)) { if (this.licht === 'aus') this.licht = 'gelb'; this.t = this.steigt ? GELB : 0; this.steigt = false; }
    if (this.licht === 'aus') return;
    if (kommt) { this.t += dt; if (this.t >= GELB) this.licht = 'rot'; if (this.baeume) { if (this.t > GELB + ROT) this.ein = Math.min(1, this.ein + dt / SENKEN); if (this.t > GELB + ROT + AUSFAHRT) this.aus = Math.min(1, this.aus + dt / SENKEN); } return; }
    this.steigt = true; this.ein = Math.max(0, this.ein - dt / HEBEN); this.aus = Math.max(0, this.aus - dt / HEBEN); if (!this.ein && !this.aus) { this.licht = 'aus'; this.steigt = false; this.t = 0; }
  }
}

/** Alle Teile eines Modells in ihren Farben, gedreht und gestellt. */
const teil = (name: string, m: THREE.Matrix4): Geo[] => carModel(name)!.parts.map(({ g, mat }) => paint(g.clone().applyMatrix4(m), typeof mat === 'number' ? mat : 0x8f969c));
const bauteile = new Map<string, Geo>();
const einzeln = (name: string) => { let g = bauteile.get(name); if (!g) bauteile.set(name, (g = merge(teil(name, new THREE.Matrix4())))); return g; };
const scheibe = (farbe: number) => paint(new THREE.CircleGeometry(0.105, 14), farbe), lampen = new THREE.MeshBasicMaterial({ vertexColors: true });

/** Umlaufsperre an einem Weg (`art` 5): zwei versetzte rot-weiße Bügel je Seite, zwischen denen man im Bogen hindurchgeht; in der Mitte bleibt ein Streifen frei. Liefert die Bügel als Strecken quer (q0, q1) mit ihrem Abstand vor dem Gleis. */
export const umlauf = (w: number): { ab: number; q0: number; q1: number }[] => [{ ab: 0, q0: w / 2 + 0.55, q1: 0.42 }, { ab: 1.5, q0: -w / 2 - 0.55, q1: -0.42 }];
const buegel = (l: number, m: THREE.Matrix4): Geo[] => { const n = Math.max(2, Math.round(l / 0.4)), teile: Geo[] = [0, l].map((x) => paint(new THREE.CylinderGeometry(0.03, 0.03, 1.06, 6).translate(x, 0.53, 0), 0xb8bcc0)); for (const y of [1.05, 0.55]) for (let i = 0; i < n; i++) teile.push(paint(new THREE.BoxGeometry(l / n, 0.06, 0.06).translate((l * (i + 0.5)) / n, y, 0), i % 2 ? 0xf2f2ee : 0xc8261c)); return teile.map((g) => g.applyMatrix4(m)); };

interface Baum { arm: THREE.Mesh; netz: THREE.Mesh | null; ausfahrt: boolean; cols: Collider[] }
interface Platz { u: Uebergang; s: Schranke; group: THREE.Group; rot: THREE.Mesh; gelb: THREE.Mesh; baeume: Baum[]; cols: Collider[]; halte: { lane: number; h: BahnHalt }[] }

export class Uebergaenge {
  private da = new Map<number, Platz>(); private takt = 0;
  constructor(private scene: THREE.Object3D, private city: Pick<ChunkManager, 'has' | 'extraColliders' | 'pushOutCircle'>, private liste: readonly Uebergang[], private betrieb: BahnBetrieb, private regeln: Crossings | null, private frei: (x: number, z: number) => boolean = () => false) {}
  /** Sekunden bis zum nächsten Zug an diesem Übergang. */
  ankunft(u: Uebergang): number { const rand = masse(u).a > 0 ? u.w / 2 + 4 : 4; let t = Infinity; for (const q of u.spuren) for (const z of this.zuege(q.kurs)) t = Math.min(t, this.betrieb.ankunft(z, q.s, rand)); return t; }
  private jeKurs = new Map<number, Zug[]>();
  private zuege(kurs: number): Zug[] { let l = this.jeKurs.get(kurs); if (!l) this.jeKurs.set(kurs, (l = this.betrieb.zuege.filter((z) => z.kurs.nr === kurs))); return l; }

  update(dt: number, px: number, pz: number) {
    if ((this.takt -= dt) <= 0) {
      this.takt = 0.4; for (const u of this.liste) {
        const d = Math.hypot(u.x - px, u.z - pz), p = this.da.get(u.nr), key = `${Math.floor(u.x / CHUNK_SIZE)},${Math.floor(u.z / CHUNK_SIZE)}`; if (p) { if (d > WEG || !this.city.has(key)) this.ab(p); } else if (d < NAH && this.city.has(key)) { this.auf(u); break; }
      }
    }
    for (const p of this.da.values()) { p.s.step(dt, this.ankunft(p.u)); this.zeige(p); }
  }
  /** Läutende Übergänge für den Ton. */
  get glocken(): { x: number; z: number; closed: boolean }[] { return [...this.da.values()].filter((p) => p.s.laeutet).map((p) => ({ x: p.u.x, z: p.u.z, closed: true })); }
  /** Muss jemand zu Fuß bei (x, z) auf dem Weg nach (tx, tz) vor geschlossenen Schranken warten? Wer schon zwischen ihnen ist, geht weiter. */
  wartet(x: number, z: number, tx: number, tz: number): boolean {
    for (const { u, s } of this.da.values()) {
      if (!s.zu) continue; const dx = x - u.x, dz = z - u.z, { quer, a } = masse(u); if (Math.abs(dx) > 30 || Math.abs(dz) > 30) continue; const q = dx * u.gz - dz * u.gx, n = (tx - x) * u.gz - (tz - z) * u.gx, l = a * quer; if (Math.abs(q) >= l && Math.abs(q) < l + 1.8 && q * n < 0 && Math.abs(dx * u.gx + dz * u.gz) < u.w / 2 + 6) return true;
    } return false;
  }
  /** Zustand eines Übergangs in der Nähe (für Tests). */
  stand(nr: number) { return this.da.get(nr)?.s ?? null; }

  private zeige({ s, rot, gelb, baeume }: Platz) {
    rot.visible = s.licht === 'rot'; gelb.visible = s.licht === 'gelb';
    for (const b of baeume) {
      const w = (1 - (b.ausfahrt ? s.aus : s.ein)) * OFFEN; if (b.arm.rotation.z !== -w) { b.arm.rotation.z = -w; if (b.netz) { b.netz.matrix.set(Math.cos(w), 0, 0, b.netz.position.x, -Math.sin(w), 1, 0, b.netz.position.y, 0, 0, 1, b.netz.position.z, 0, 0, 0, 1); b.netz.matrixWorldNeedsUpdate = true; } }
      const unten = w < 0.5 && b.arm.visible; for (const c of b.cols) c.r = unten ? 0.14 : -1e3;
    }
  }
  private auf(u: Uebergang) {
    const { a, halt } = masse(u), k = u.spuren[0] && this.betrieb.daten.kurse[u.spuren[0].kurs], y0 = k ? stelle(k, u.spuren[0].s).y : 0, boden = (x: number, z: number) => groundHeight(x, z, y0 + 1.6), group = new THREE.Group(), fest: Geo[] = [], rot: Geo[] = [], gelb: Geo[] = [], cols: Collider[] = [], baeume: Baum[] = [], halte: Platz['halte'] = [];
    const m = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0), stell = (x: number, y: number, z: number, ry: number) => m.makeRotationAxis(Y, ry).setPosition(x - u.x, y, z - u.z).clone(), mitBaum = u.art >= 1 && u.art <= 3, l = mitBaum ? baumlaenge(u) : 0;
    const s = new Schranke(vorlauf(u), mitBaum); group.position.set(u.x, 0, u.z);
    for (const e of [1, -1]) {
      const fx = u.dx * e, fz = u.dz * e, rx = -fz, rz = fx, ry = Math.atan2(-fx, -fz), rand = u.w / 2 + 0.55;
      { const q = rand + 0.25, x = u.x - fx * (a + 0.9) + rx * q, z = u.z - fz * (a + 0.9) + rz * q, y = boden(x, z), M = stell(x, y, z, ry); if (u.art || u.kreuz) { fest.push(...teil('BU-mast', M)); cols.push({ x, z, r: 0.2, h: 3.6, y }); if (u.art) for (const [o, h, f] of [[rot, 3.02, 0xff2a1a], [gelb, 2.74, 0xffb818]] as const) o.push(scheibe(f).translate(0, h, 0.1).applyMatrix4(M)); } }
      if (mitBaum) for (const seite of u.art === 2 ? [1, -1] : [1]) {
        const x = u.x - fx * a + rx * rand * seite, z = u.z - fz * a + rz * rand * seite, y = boden(x, z), dreh = seite > 0 ? ry : ry + Math.PI, ax = -rx * seite, az = -rz * seite; fest.push(...teil('BU-antrieb', stell(x, y, z, dreh))); cols.push({ x: x + rx * seite * 0.36, z: z + rz * seite * 0.36, r: 0.42, h: 1.2, y });
        const halter = new THREE.Group(); halter.position.set(x - u.x, y, z - u.z); halter.rotation.y = dreh; const name = `${l}`.replace('.', '_'), arm = new THREE.Mesh(einzeln(`BU-baum-${name}`), lackMat); arm.position.y = DREH; arm.castShadow = true; arm.rotation.z = 9; halter.add(arm);
        const netz = u.art === 3 ? new THREE.Mesh(einzeln(`BU-netz-${name}`), lackMat) : null; if (netz) { netz.position.y = DREH; netz.matrixAutoUpdate = false; halter.add(netz); } group.add(halter);
        const bc: Collider[] = [], b: Baum = { arm, netz, ausfahrt: seite < 0, cols: bc }, ab = () => { arm.visible = false; if (netz) netz.visible = false; for (const c of bc) c.r = -1e3; return () => { arm.visible = true; if (netz) netz.visible = true; }; };
        for (let d = 0.7; d < l; d += 0.75) bc.push({ x: x + ax * d, z: z + az * d, r: -1e3, h: 1.15, y, fell: ab }); baeume.push(b); cols.push(...bc);
      }
      if (u.art === 5) for (const { ab, q0, q1 } of umlauf(u.w)) { const l = Math.abs(q0 - q1), s = Math.sign(q0), x = u.x - fx * (a + ab) + rx * q0, z = u.z - fz * (a + ab) + rz * q0, y = boden(x, z); fest.push(...buegel(l, stell(x, y, z, Math.atan2(rz * s, -rx * s)))); for (let d = 0; d <= l + 0.01; d += 0.3) cols.push({ x: x - rx * s * d, z: z - rz * s * d, r: 0.1, h: 1.1, y }); }
      const hx = u.x - fx * halt, hz = u.z - fz * halt, at = !u.weg && this.regeln?.laneAt(hx, hz, fx, fz); if (at) { const h: BahnHalt = { s: at.s, weit: 2 * a + 1.6, get zu() { return s.zu; } }; halte.push({ lane: at.lane, h }); this.regeln!.sperre(at.lane, h); }
    }
    if (mitBaum && !u.stadt && !u.weg) haus: for (const e of [1, -1]) for (const g of [1, -1]) { // Schalthaus neben dem Gleis, wo Platz ist
      const nx = u.gz * e, nz = -u.gx * e, qn = u.halb * masse(u).quer + 4.4, x = u.x + nx * qn + u.gx * g * (u.w / 2 + 6.5), z = u.z + nz * qn + u.gz * g * (u.w / 2 + 6.5); if (this.city.pushOutCircle(x, z, 2) || !this.frei(x, z)) continue; const y = boden(x, z); if (Math.abs(y - y0) > 1.2) continue;
      fest.push(...teil('BU-haus', stell(x, y - 0.04, z, Math.atan2(-u.gx * g, -u.gz * g)))); for (const [p, q] of [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.5], [0.6, 0.5]]) cols.push({ x: x + p, z: z + q, r: 0.75, h: 2.6, y }); break haus;
    }
    const mesh = (g: Geo[], mat: THREE.Material) => { const o = new THREE.Mesh(g.length ? mergeGeometries(g)! : new THREE.BufferGeometry(), mat); group.add(o); return o; }, f = mesh(fest, lackMat); f.castShadow = true;
    const p: Platz = { u, s, group, rot: mesh(rot, lampen), gelb: mesh(gelb, lampen), baeume, cols, halte }; s.step(0, this.ankunft(u), true); this.zeige(p); this.scene.add(group); this.city.extraColliders.push(...cols); this.da.set(u.nr, p);
  }
  private ab(p: Platz) {
    this.da.delete(p.u.nr); p.group.removeFromParent(); for (const o of p.group.children) if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); const weg = new Set(p.cols), l = this.city.extraColliders; let n = 0; for (const c of l) if (!weg.has(c)) l[n++] = c; l.length = n; for (const { lane, h } of p.halte) this.regeln!.frei(lane, h);
  }
}
/** Steht (x, z) weder auf einer Straße noch auf einem Weg? */
export const abseits = (snap: ((x: number, z: number) => P2 | null)[]) => (x: number, z: number) => snap.every((f) => { const q = f(x, z); return !q || Math.hypot(q.x - x, q.z - z) > 4.6; });
