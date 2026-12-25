/**
 * Stadt- und Straßenbahn in Bonn (nachgeladen mit dem Verkehr): zeichnet die Züge aus `bahnNetz.ts` mit Modellen aus Blender (`bonn_bahn.py` → `bahn.bin`),
 * alle gleichen Teile zusammen als InstancedMesh. Mitfahren wie in der Straßenbahn der Stadt (`TramNetz`), im Tunnel baut `BahnTunnel` die Röhre um den Zug.
 */
import * as THREE from 'three';
import { ownRandom } from '../ownRandom';
import { patchGloss } from '../render/materials';
import { merge, paint, type Geo } from '../render/vcGeo';
import { driverGeos, insideMaterial, seatHash, sitterGeos } from '../trains/carParts';
import { DestSign, signPlane } from '../trains/destSign';
import { HeadBeam } from '../trains/headBeam';
import { pushOut } from '../trains/pushOut';
import type { RideEnv, Tram, TramCar, TramNetz } from '../trains/tram';
import { grid, signalState } from '../traffic/signals';
import { carModel, loadModels } from '../vehicles/carData';
import { farGeometry } from '../vehicles/farGeo';
import type { Vehicle } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';
import bahnUrl from './bahn.bin?url';
import { Art, type Bauart, Betrieb, type Halt, type Hindernis, type Kurs, liesNetz, STUMPF, type Teil, WAGEN, type Zug, zugLaenge, zugTeile } from './bahnNetz';
import { BahnTunnel, uSaeule } from './bahnTunnel';
import { tangent } from './crossings';
import { Way, WayFlag } from './mapFormat';
import { bahnTunnel } from './region';
import type { BonnTown } from './town';

export const ladeBahn = () => loadModels(bahnUrl);

/** Volle Fassung, grobe Fassung und Zielanzeigen bis zu diesen Entfernungen von der Kamera (m). */
const NAH = 75, WEIT = 430, SCHILD = 170;
const INNEN = 1 << 24;
type Stoff = 'lack' | 'innen' | 'glas' | 'licht' | 'lampe';

/** Teile eines Modells nach Werkstoff, als Vertexfarben. */
function teile(name: string, dazu: Geo[] = []): Partial<Record<Stoff, THREE.BufferGeometry>> {
  const l: Record<Stoff, Geo[]> = { lack: [], innen: [...dazu], glas: [], licht: [], lampe: [] };
  for (const { g, mat } of carModel(name)!.parts) {
    const n = mat as unknown as number | string, c = g.clone();
    if (n === 'glass') l.glas.push(paint(c, 0xffffff)); else if (n === 'lampe') l.lampe.push(paint(c, 0xffffff)); else if (typeof n === 'string') l.licht.push(paint(c, n === 'tail' ? 0xe02018 : 0xfff2c8)); else if (n >= INNEN) l.innen.push(paint(c, n - INNEN)); else l.lack.push(paint(c, n));
  }
  return Object.fromEntries(Object.entries(l).filter(([, q]) => q.length).map(([k, q]) => [k, merge(q)]));
}
/** Doppelsitze eines Wagenteils (Seite, z, Blickrichtung), dieselbe Rechnung wie `seats` in `bonn_bahn.py`. */
export function sitze(b: Bauart, art: 'kopf' | 'mitte'): [number, number, number][] {
  const w = WAGEN[b], L = art === 'kopf' ? w.len[0] : w.len[1], tueren = w.tueren[art], kabine = b === 'nf' ? 1.95 : 1.7, ende = (art === 'kopf' ? L / 2 - kabine : L / 2) - 0.55, out: [number, number, number][] = [];
  for (let z = -L / 2 + 0.3 + 0.75; z < ende; z += 0.86) if (tueren.every((d) => Math.abs(z - d) > 0.66 + 0.52)) for (const s of [-1, 1]) out.push([s, z, Math.floor(out.length / 2) % 2 === 0 ? 1 : -1]);
  return out;
}
/** Fahrgäste auf einem Teil der Plätze, `fahrer`: auch am Führerstand. */
function gaeste(b: Bauart, art: 'kopf' | 'mitte', seed: number, fahrer: boolean): Geo[] {
  const w = WAGEN[b], out = fahrer ? driverGeos(seed, 0, w.boden + 0.55, w.len[0] / 2 - (b === 'nf' ? 1.35 : 1.0)) : [];
  sitze(b, art).forEach(([s, z, blick], i) => { const h = seatHash(seed, i); if (h % 5 < 2) out.push(...sitterGeos(h, s * (w.breit / 2 - 0.52 + (h & 64 ? 0.21 : -0.21)), w.boden + 0.45, z, blick)); });
  return out;
}

/** Gleiche Teile als InstancedMesh, je Bild neu gefüllt. */
class Satz {
  readonly mesh: THREE.InstancedMesh; private n = 0; private farbe = new THREE.Color();
  constructor(g: THREE.BufferGeometry, mat: THREE.Material, private cap: number, schatten = false, farbig = false) {
    this.mesh = new THREE.InstancedMesh(g, mat, cap); this.mesh.frustumCulled = false; this.mesh.castShadow = schatten; this.mesh.count = 0; this.mesh.visible = false; if (farbig) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  }
  add(m: THREE.Matrix4, farbe?: number) { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, m); if (farbe !== undefined) this.mesh.setColorAt(this.n, this.farbe.set(farbe)); this.n++; }
  fertig() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; if (this.n) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } this.n = 0; }
}

/** Ein Zug in der Nähe mit seinen Wagen, wie ihn Mitfahrt, Karte und Ton kennen. */
interface Fahrt extends Tram { zug: Zug; wagen: Teil[]; licht: HeadBeam; netz: TramNetz }

export interface BahnCtx {
  time: number; night: number; px: number; pz: number; cam: THREE.Camera; vehicles: readonly Vehicle[]; /** Menschen und andere Punkte im Weg; die Bahn trägt ihre eigenen für die Autos ein. */ obstacles: { x: number; z: number }[];
  /** Spieler zu Fuß, sonst null. */ foot: { x: number; z: number; y: number } | null; /** Wagen, in dem er mitfährt. */ riding: unknown; hit(): void;
}
const LACK = 60, TUER = 260;

export class Bahn implements TramNetz {
  readonly group = new THREE.Group();
  readonly betrieb: Betrieb;
  private fahrten = new Map<Zug, Fahrt>();
  private satz = new Map<string, Satz>();
  private schilder = new Map<Kurs, { sign: DestSign; satz: Satz }>();
  private bereit = new Set<Kurs>();
  private uebergang = new Map<Kurs, number[]>();
  /** Eingänge der Tunnelhaltestellen auf dem nächsten Gehweg. */
  private eingang = new Map<string, { x: number; z: number }>();
  private innen = insideMaterial();
  private roehre: BahnTunnel;
  /** Fährt der Spieler gerade durch einen Tunnel? */
  private unten: Fahrt | null = null; private vorher = false;
  onDoors: ((auf: boolean, x: number, z: number) => void) | null = null;
  onHorn: ((x: number, z: number) => void) | null = null;

  constructor(scene: THREE.Scene, bytes: Uint8Array, private town: BonnTown) {
    this.group.name = 'Bahnen Bonn'; scene.add(this.group); this.betrieb = new Betrieb(liesNetz(bytes)); this.roehre = new BahnTunnel(this.group);
    this.betrieb.onDoors = (auf, z) => this.onDoors?.(auf, z.p.x, z.p.z); this.betrieb.onHorn = (z) => this.onHorn?.(z.p.x, z.p.z);
    const lack = patchGloss(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x1c1c1c, shininess: 40 }), 0.03, 'zuglack', 0.08), glas = patchGloss(new THREE.MeshPhongMaterial({ color: 0x16242e, specular: 0xaabccc, shininess: 120, transparent: true, opacity: 0.38, depthWrite: false }), 0.07, 'cabin'), hell = new THREE.MeshBasicMaterial({ vertexColors: true });
    const mat: Record<Stoff, THREE.Material> = { lack, innen: this.innen, glas, licht: hell, lampe: hell };
    const setz = (key: string, g: ReturnType<typeof teile>, cap: number, fern: boolean) => { for (const [stoff, geo] of Object.entries(g) as [Stoff, THREE.BufferGeometry][]) { this.neu(`${key}:${stoff}`, geo, mat[stoff], cap, stoff === 'lack', stoff === 'lampe'); if (fern && stoff !== 'innen') this.neu(`${key}:${stoff}:fern`, farGeometry(geo, stoff === 'licht' || stoff === 'lampe' ? 0.02 : 0), mat[stoff], cap, false, stoff === 'lampe'); } };
    ownRandom(() => { for (const b of ['nf', 'sb'] as const) {
      setz(`${b}-kopf`, teile(`Bonn-${b}-kopf`), LACK, true); if (b === 'nf') setz('nf-mitte', teile('Bonn-nf-mitte'), LACK, true); setz(`${b}-balg`, teile(`Bonn-${b}-balg`), LACK, true); setz(`${b}-tuer`, teile(`Bonn-${b}-tuer`), TUER, false);
      for (const v of [0, 1, 2]) { this.neu(`${b}-kopf:gast${v}`, merge(gaeste(b, 'kopf', v * 7 + 3, v === 0)), this.innen, LACK); if (b === 'nf') this.neu(`nf-mitte:gast${v}`, merge(gaeste('nf', 'mitte', v * 5 + 2, false)), this.innen, LACK); }
    } });
    this.eingaenge();
  }
  private neu(key: string, g: THREE.BufferGeometry, m: THREE.Material, cap: number, schatten = false, farbig = false) { const s = new Satz(g, m, cap, schatten, farbig); this.satz.set(key, s); this.group.add(s.mesh); }
  /** Netze mit allen Materialien, um die Shader vorab zu übersetzen. */
  sample(): THREE.Object3D { const g = new THREE.Group(); for (const k of ['nf-kopf:lack', 'nf-kopf:innen', 'nf-kopf:glas', 'nf-kopf:licht', 'nf-kopf:lampe']) { const m = this.satz.get(k)!.mesh, c = new THREE.InstancedMesh(m.geometry, m.material, 1); if (m.instanceColor) c.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3); c.castShadow = m.castShadow; g.add(c); } g.add(...this.roehre.sample()); return g; }

  /** Tunnelhaltestellen bekommen eine blaue U-Säule am nächsten Gehweg: Dort steigt man ein und kommt wieder heraus. */
  private eingaenge() {
    const saeulen: THREE.Matrix4[] = [];
    for (const k of this.betrieb.kurse) for (const h of k.halte) {
      if (!h.tief || this.eingang.has(h.name)) continue; const p = k.punkt(h.s), q = this.gehweg(p); this.eingang.set(h.name, q);
      saeulen.push(new THREE.Matrix4().makeRotationY(Math.atan2(p.x - q.x, p.z - q.z)).setPosition(q.x, 0, q.z));
    }
    const m = uSaeule(saeulen.length); saeulen.forEach((s, i) => m.setMatrixAt(i, s)); m.userData.lagen = saeulen; this.group.add(m); this.saeulen = m;
  }
  /** Nächste Stelle neben der Fahrbahn: am Fußweg selbst, an einer Straße hinter dem Bordstein und dem Parkstreifen. */
  private gehweg(p: { x: number; z: number }): { x: number; z: number } {
    const F = this.town.foot, q = F.snap(p.x, p.z, 120); if (!q) return p; const e = F.edges[q.edge], w = F.ways[e.way]; if (w.cls > Way.zufahrt) return { x: q.x, z: q.z };
    const a = tangent(e.pts, q.s), drin = (x: number, z: number) => this.town.drive.near(x, z, 14).some((n) => { const d = this.town.drive.project(n, x, z).d, o = this.town.drive.ways[this.town.drive.edges[n].way]; return !(o.flags & WayFlag.tunnel) && d < o.w / 20 + 0.7; });
    for (let d = w.w / 20 + 1; d < w.w / 20 + 26; d += 0.5) for (const s of [1, -1]) { const x = q.x - a.z * d * s, z = q.z + a.x * d * s; if (!drin(x, z)) return { x, z }; } return { x: q.x, z: q.z };
  }
  private saeulen!: THREE.InstancedMesh; private saeuleT = 0;
  /** Säulen auf den Boden stellen, sobald ihre Kachel da ist. */
  private stelle(dt: number) { if ((this.saeuleT -= dt) > 0) return; this.saeuleT = 1.5; (this.saeulen.userData.lagen as THREE.Matrix4[]).forEach((m, i) => { m.elements[13] = groundHeight(m.elements[12], m.elements[14]); this.saeulen.setMatrixAt(i, m); }); this.saeulen.instanceMatrix.needsUpdate = true; this.saeulen.boundingSphere = null; }

  /** Ampeln und Straßen, die ein Kurs kreuzt: einmal je Kurs, wenn sein erster Zug in die Nähe kommt. */
  private vorbereiten(k: Kurs) {
    this.bereit.add(k); const g = this.town.drive, X = this.town.crossings, da: number[] = [];
    for (const l of X.linien()) { // Haltelinie neben oder über dem Gleis in Fahrtrichtung
      let best = 7.5, at = -1; for (let i = 0; i + 1 < k.n; i++) { const dx = k.x[i] - l.x, dz = k.z[i] - l.z; if (Math.abs(dx) > 9 || Math.abs(dz) > 9 || k.art[i] & (Art.tunnel | Art.bruecke)) continue; const tx = k.x[i + 1] - k.x[i], tz = k.z[i + 1] - k.z[i], t = Math.hypot(tx, tz) || 1, quer = Math.abs((dx * tz - dz * tx) / t); if ((tx * l.dx + tz * l.dz) / t < 0.85 || quer >= best) continue; best = quer; at = k.s[i] - (dx * tx + dz * tz) / t; }
      if (at > 0 && !k.ampeln.some((a) => Math.abs(a.s - at) < 6)) k.ampeln.push({ s: at - 1, axis: l.axis });
    }
    k.ampeln.sort((a, b) => a.s - b.s);
    for (let i = 2; i + 2 < k.n; i++) {
      if (k.art[i] & (Art.tunnel | Art.bruecke) || (da.length && k.s[i] - da[da.length - 1] < 9)) continue; const tx = k.x[i + 1] - k.x[i], tz = k.z[i + 1] - k.z[i], t = Math.hypot(tx, tz) || 1;
      for (const e of g.near(k.x[i], k.z[i], 5)) { const q = g.edges[e], w = g.ways[q.way]; if (w.flags & (WayFlag.bruecke | WayFlag.tunnel)) continue; const p = g.project(e, k.x[i], k.z[i]); if (p.d > 2.4) continue; const a = q.pts; let c = 1; for (let j = 2, s = 0; j < a.length; j += 2) { const ex = a[j] - a[j - 2], ez = a[j + 1] - a[j - 1], l = Math.hypot(ex, ez) || 1; s += l; if (s >= p.s - 0.01) { c = Math.abs((ex * tx + ez * tz) / (l * t)); break; } } if (c < 0.8) { da.push(k.s[i]); break; } }
    }
    this.uebergang.set(k, da);
  }

  private fahrt(z: Zug): Fahrt {
    let f = this.fahrten.get(z); if (f) return f; const w = WAGEN[z.kurs.bauart];
    f = { zug: z, wagen: [], s: z.s, speed: 0, dwell: 0, doors: 0, nextStop: 0, cars: [], hornCd: 0, blocked: false, licht: new HeadBeam(), netz: this };
    for (const len of w.len) { const g = new THREE.Group(); g.userData.view = { y: w.boden + 1.35, z: 0, side: 0.62 }; this.group.add(g); f.cars.push({ x: 0, z: 0, heading: 0, speed: 0, wrecked: false, group: g, spec: { name: z.kurs.bauart === 'nf' ? 'Straßenbahn' : 'Stadtbahn', length: len, width: w.breit, kind: 'tram' }, tram: f }); }
    this.fahrten.set(z, f); return f;
  }
  private weg(f: Fahrt) { f.licht.dispose(); for (const c of f.cars) this.group.remove(c.group); this.fahrten.delete(f.zug); }
  /** Züge um den Spieler (für Karte und Ton). */
  get trams(): Fahrt[] { return [...this.fahrten.values()].filter((f) => f === this.unten || !this.verborgen(f.zug)); }
  /** Ganz in der Röhre? */
  private verborgen(z: Zug) { const k = z.kurs, i = k.index(z.s), j = k.index(z.s - zugLaenge(k.bauart)); return k.tief[i] > STUMPF && k.tief[j] > STUMPF; }

  update(dt: number, c: BahnCtx) {
    const look = c.cam.getWorldDirection(new THREE.Vector3()), cam = c.cam.position, h: Hindernis[] = [...c.vehicles.map((v) => ({ x: v.x, z: v.z, y: v.group.position.y, vx: v.vx, vz: v.vz, wagen: true })), ...c.obstacles, ...(c.foot ? [c.foot] : [])];
    this.betrieb.update(dt, { x: c.px, z: c.pz, hindernisse: h, gruen: (axis) => grid.out || signalState(c.time, axis) === 'green', sichtbar: (x, z) => { const dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz); return d < 260 && dx * look.x + dz * look.z > d * 0.3; } });
    this.innen.emissive.setHex(0xffe6bc).multiplyScalar(0.12 + Math.min(1, (this.unten ? 1 : c.night) * 1.1) * 0.75);
    for (const f of [...this.fahrten.values()]) if (!f.zug.nah && !f.cars.includes(c.riding as TramCar)) this.weg(f);
    this.unten = null; const strahl: Fahrt[] = [];
    for (const z of this.betrieb.zuege) {
      if (!z.nah) continue; if (!this.bereit.has(z.kurs)) this.vorbereiten(z.kurs); const f = this.fahrt(z), teil = f.wagen = zugTeile(z.kurs, z.s), mit = f.cars.includes(c.riding as TramCar); f.s = z.s; f.speed = z.speed; f.dwell = z.dwell; f.doors = z.doors; f.nextStop = z.nextStop; f.blocked = z.blocked;
      f.cars.forEach((w, i) => { const t = teil[i]; w.x = t.x; w.z = t.z; w.heading = t.heading + (t.heck ? Math.PI : 0); w.speed = z.speed; w.group.position.set(t.x, t.y, t.z); w.group.rotation.set(0, w.heading, 0); });
      if (mit) { const w = f.cars.indexOf(c.riding as TramCar), t = z.kurs.tief[z.kurs.index(z.s - (w ? zugLaenge(z.kurs.bauart) * 0.75 : 5))]; if (t > 25) this.unten = f; }
      const weit = Math.min(...teil.map((t) => Math.hypot(t.x - cam.x, t.z - cam.z))); if (weit < WEIT && (mit || !this.verborgen(z))) { this.male(f, weit < NAH, weit < SCHILD); if (weit < 160) strahl.push(f); } else f.licht.mesh.visible = false;
      if (!this.verborgen(z)) this.melde(f, c.obstacles);
    }
    for (const s of this.satz.values()) s.fertig(); for (const s of this.schilder.values()) s.satz.fertig();
    for (const f of strahl) f.licht.update(f.cars[0].group, f.cars[0].spec.length, 1, this.verborgen(f.zug) ? 0 : c.night);
    bahnTunnel.an = !!this.unten; this.roehre.update(this.unten?.zug ?? null); this.stelle(dt);
    const nah = this.trams.filter((f) => !this.verborgen(f.zug)); for (const f of nah) pushOut(f.cars, f.cars[0].spec.width, c.vehicles, c.foot, (hart) => { if (hart) c.hit(); }, true);
  }
  /** Punkte für die Autos: entlang der Wagen, dazu die Straße, über die der Zug gleich fährt. */
  private melde(f: Fahrt, out: { x: number; z: number }[]) {
    for (const w of f.cars) for (const q of [-0.4, 0, 0.4]) out.push({ x: w.x + Math.sin(w.heading) * w.spec.length * q, z: w.z + Math.cos(w.heading) * w.spec.length * q });
    const z = f.zug, ziel = this.betrieb.ziel(z), k = z.kurs; if (z.dwell > 0 || z.speed < 1.5) return;
    for (const s of this.uebergang.get(k) ?? []) { const d = s - z.s; if (d < 0 || d > Math.max(16, z.speed * 3.4) || s > ziel + 1 || k.ampeln.some((a) => a.s > z.s && a.s < s)) continue; const p = k.punkt(s); out.push({ x: p.x, z: p.z }); }
  }

  private m = new THREE.Matrix4(); private t = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private v = new THREE.Vector3(); private eins = new THREE.Vector3(1, 1, 1);
  private male(f: Fahrt, nah: boolean, schild: boolean) {
    const z = f.zug, k = z.kurs, b = k.bauart, seite = k.halte[Math.min(z.nextStop, k.halte.length - 1)]?.seite ?? -1;
    f.wagen.forEach((t) => {
      const m = this.m.compose(this.v.set(t.x, t.y, t.z), this.q.setFromEuler(this.e.set(-t.pitch, t.heading, 0)), this.eins), key = `${b}-${t.art}`, put = (stoff: string, farbe?: number) => (this.satz.get(nah ? `${key}:${stoff}` : `${key}:${stoff}:fern`))?.add(m, farbe);
      put('lack'); put('glas'); put('licht'); put('lampe', t.heck ? 0xe0201a : 0xfff4d6); if (!nah && t.art !== 'balg') { this.tueren(t, b, m, 0, 1, false); }
      if (nah) { put('innen'); if (t.art !== 'balg') { put(`gast${t.heck ? 1 + (z.nr % 2) : t.art === 'mitte' ? z.nr % 3 : 0}`); this.tueren(t, b, m, z.doors, (t.heck ? -seite : seite) as 1 | -1, true); } }
      if (schild && t.art === 'kopf') this.schild(k).add(m);
    });
  }
  /** Türflügel: außen an beiden Seiten, `auf` 0..1 an der Seite `seite` (lokal ±x). */
  private tueren(t: Teil, b: Bauart, m: THREE.Matrix4, auf: number, seite: 1 | -1, glas: boolean) {
    if (t.art === 'balg') return; const w = WAGEN[b];
    for (const d of w.tueren[t.art]) for (const sx of [-1, 1] as const) { const o = sx === seite ? auf : 0; for (const f of [-1, 1]) {
      this.t.makeRotationY(sx > 0 ? Math.PI : 0).setPosition(sx * (w.breit / 2 - 0.02 + 0.09 * Math.min(1, o * 3)), 0, d + f * (0.33 + 0.62 * o)).premultiply(m); this.satz.get(`${b}-tuer:lack`)!.add(this.t); if (glas) this.satz.get(`${b}-tuer:glas`)!.add(this.t);
    } }
  }
  private schild(k: Kurs): Satz {
    let s = this.schilder.get(k); if (!s) { const sign = new DestSign(), g = schildForm(k.bauart), satz = new Satz(g, sign.material, 24); this.group.add(satz.mesh); this.schilder.set(k, s = { sign, satz }); }
    s.sign.set(k.linie, k.nach); return s.satz;
  }

  // ------------------------------------------------------------ Mitfahren
  private halt(f: Fahrt): Halt | undefined { return f.zug.kurs.halte[f.nextStop]; }
  atStop(c: TramCar) { return c.tram.dwell > 0.5; }
  nextStop(c: TramCar) { const f = c.tram as Fahrt; return { dist: Math.max(0, this.betrieb.ziel(f.zug) - f.zug.s) }; }
  title(c: TramCar) { const k = (c.tram as Fahrt).zug.kurs; return `mit der ${k.bauart === 'nf' ? 'Straßenbahn' : 'Stadtbahn'} ${k.linie} fahren → ${k.nach}`; }
  /** Einsteigen: neben einem haltenden Zug, an Tunnelhaltestellen an der U-Säule. */
  boardable(x: number, z: number, y = groundHeight(x, z)): TramCar | null {
    let best: TramCar | null = null, d0 = 3.4;
    for (const f of this.fahrten.values()) {
      if (f.dwell <= 2 || f.zug.nextStop >= f.zug.kurs.halte.length) continue; const h = this.halt(f)!;
      if (h.tief) { const e = this.eingang.get(h.name); if (e && Math.hypot(e.x - x, e.z - z) < 5 && !best) best = f.cars[f.cars.length - 1]; continue; }
      for (const c of f.cars) { const dx = x - c.x, dz = z - c.z, s = Math.sin(c.heading), o = Math.cos(c.heading), a = Math.max(0, Math.abs(dx * s + dz * o) - c.spec.length / 2), q = Math.max(0, Math.abs(dx * o - dz * s) - c.spec.width / 2), d = Math.hypot(a, q); if (d < d0 && Math.abs(c.group.position.y - y) < 2.2) { d0 = d; best = c; } }
    }
    return best;
  }
  /** Hinweis an einer Haltestelle ohne wartenden Zug: die nächsten Abfahrten. */
  hint(x: number, z: number): string {
    let name = ''; for (const [n, e] of this.eingang) if (Math.hypot(e.x - x, e.z - z) < 5) name = n;
    if (!name) { let d0 = 16; for (const f of this.betrieb.kurse) for (const h of f.halte) { if (h.tief) continue; const i = f.index(h.s), d = Math.hypot(f.x[i] - x, f.z[i] - z); if (d < d0) { d0 = d; name = h.name; } } }
    if (!name) return ''; const l: { t: number; s: string }[] = [];
    for (const k of this.betrieb.kurse) k.halte.forEach((h, i) => { if (h.name !== name) return; const t = this.betrieb.ankunft(k, i); if (t < 900) l.push({ t, s: `${k.linie} ${k.nach} ${t < 45 ? 'sofort' : `${Math.round(t / 60) || 1} min`}` }); });
    return l.length ? `${name}: ${l.sort((a, b) => a.t - b.t).slice(0, 3).map((q) => q.s).join(' · ')}` : name;
  }
  private angesagt = '';
  /** Mitfahrt: Ansage, Aussteigen am Halt auf den Bahnsteig oder die Treppe hinauf zur U-Säule. */
  ride(c: TramCar, env: RideEnv) {
    const f = c.tram as Fahrt, z = f.zug, k = z.kurs, h = this.halt(f), at = f.dwell > 0.5 && !!h; env.player.position.set(c.x, c.group.position.y + 0.3, c.z);
    if (this.unten === f) { this.vorher = env.window = true; } else if (this.vorher) { this.vorher = false; env.window = false; }
    const name = h?.name ?? k.nach, dist = Math.max(0, this.betrieb.ziel(z) - z.s); if (h && (dist < 90 || !env.window)) c.group.userData.view.blick = h.seite; // rechtzeitig zum Bahnsteig schauen
    if (at && this.angesagt !== `${name}${z.nr}`) { this.angesagt = `${name}${z.nr}`; env.banner(name.toUpperCase()); }
    env.hint((at ? `B: aussteigen (${name})` : `${k.linie} → ${k.nach} · nächster Halt ${name} in ${Math.round(dist)} m`) + ' · Y: Zeitraffer (halten)' + (this.unten ? '' : ' · V: Fensterblick'));
    if (!env.pressed.has('KeyB') || !at) return; this.vorher = false; this.angesagt = '';
    if (h.tief) { const e = this.eingang.get(h.name)!; env.getOut(e.x, e.z, c.heading); return; }
    const o = h.seite * (c.spec.width / 2 + 0.9), t = f.wagen[0]; env.getOut(c.x + Math.cos(t.heading) * o, c.z - Math.sin(t.heading) * o, t.heading);
  }
}

/** Zielanzeige an der Front über der Scheibe und seitlich im Fensterband. */
function schildForm(b: Bauart): THREE.BufferGeometry {
  const w = WAGEN[b], nf = b === 'nf', g = [signPlane(0, 0, 0, nf ? 1.15 : 1.3, nf ? 0.21 : 0.24, 0, 0).rotateX(nf ? -0.62 : -0.29).translate(0, nf ? 2.75 : 2.95, w.len[0] / 2 - (nf ? 0.68 : 0.33))];
  for (const s of [-1, 1]) g.push(signPlane(s * (w.breit / 2 + 0.012), nf ? 2.33 : 2.77, -0.3, 1.2, 0.19, (s * Math.PI) / 2, 1));
  return merge(g.map((q) => q.toNonIndexed()));
}
