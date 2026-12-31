/**
 * Tagesbaustellen und Handreinigung in Bonn (nachgeladen): stellt nach `werktagplan.ts` in der Nähe des Spielers Absperrung, Maschinen und Trupp auf. Von 7 bis
 * 17.30 Uhr wird gearbeitet, danach stehen nur Maschinen und Warnleuchten. Der Verkehr fährt außen herum (`roadHazards`), Baken und Leuchten kippen um, wenn
 * jemand dagegenfährt, und bei Schüssen läuft der Trupp weg. Modelle und Bewegungen: `werkzeug.ts`.
 */
import * as THREE from 'three';
import { roadHazards } from '../traffic/obstacleAvoid';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { type Collider, groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import type { Human } from '../npc/human';
import { lackMat } from './bahnModell';
import { bonnBelag, bonnFlutAt } from './region';
import type { TrafficNet } from './trafficNet';
import { type Baustelle, FELD, absperrung, arbeitet, feldPlan, punkt } from './werktagplan';
import { Arbeiter, Bagger, Kruemel, blitzMat, form, rundumMat, stueck, walzenfahrer } from './werkzeug';

/** Aufbau und Abbau (m bis zur Mitte), Menschen ab `LEUTE_NAH`. */
const NAH = 240, WEG = 300, LEUTE_NAH = 130;
const AN = new THREE.Color(0xffc23a), AUS = new THREE.Color(0x6e4708), ERDE = [0x6a5138, 0x7a6248, 0x4d3b29], LAUB = [0xa8742c, 0x8a5a24, 0xb98a3a, 0x6f7a34];
type Stadt = Pick<ChunkManager, 'has' | 'extraColliders' | 'pushOutCircle'>;
export interface WerktagLage { px: number; pz: number; stunde: number; fahrzeuge: readonly Vehicle[]; /** Schuss oder Explosion hier */ }
interface Bake { x: number; z: number; y: number; ry: number; /** 0 steht, 1 liegt */ k: number; faellt: boolean; dx: number; dz: number; i: number; spitze: boolean }
interface Mann { a: Arbeiter; r: number; v: number; ry: number; /** läuft mit `tempo` zwischen `von` und `bis` hin und her */ von?: number; bis?: number; tempo?: number; dreht?: boolean; richtung: number }
/** Geräusch einer Baustelle: wer Lärm macht und wo. */
export interface Laerm { art: 'hammer' | 'platte' | 'bagger' | 'walze' | 'blaeser'; x: number; z: number }

export class BaustelleBild {
  readonly group = new THREE.Group(); readonly baken: Bake[] = []; readonly leute: Mann[] = []; bagger: Bagger | null = null; walze: { g: THREE.Group; b: THREE.Mesh[]; v: number; ziel: number; tempo: number; col: Collider; r: number; fahrer: Human | null } | null = null; readonly laerm: Laerm[] = [];
  private kruemel: Kruemel | null = null; private bakeMesh: THREE.InstancedMesh | null = null; private lichtMesh: THREE.InstancedMesh | null = null; private cols: Collider[] = []; private feld = { x0: 0, x1: 0, z0: 0, z1: 0 }; private uhr = 0; private pause = 0; private takt = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1); private trupp = false;
  constructor(private scene: THREE.Object3D, private city: Stadt, readonly b: Baustelle, private saat: number) {
    this.group.name = `Baustelle ${b.art}`; scene.add(this.group); const { baken, schranken } = absperrung(b), mitte = (b.r0 + b.r1) / 2, n = Math.max(1, baken.length), nSpitze = b.art === 'spur' ? 8 : b.art === 'leitung' ? 4 : 5;
    if (baken.length) {
      this.bakeMesh = new THREE.InstancedMesh(form('WT-bake'), lackMat, n); this.lichtMesh = new THREE.InstancedMesh(form('WT-bake-licht'), blitzMat, n); this.bakeMesh.castShadow = this.bakeMesh.receiveShadow = true;
      baken.forEach((q, i) => { const w = punkt(b, q.r, q.v); this.baken.push({ x: w.x, z: w.z, y: groundHeight(w.x, w.z), ry: b.heading, k: 0, faellt: false, dx: 0, dz: 0, i, spitze: i < nSpitze }); this.setz(this.baken[i]); this.lichtMesh!.setColorAt(i, AUS); }); this.group.add(this.bakeMesh, this.lichtMesh);
    }
    for (const q of schranken) { this.stell(stueck('WT-schranke'), q.r, q.v); for (const d of [-0.9, 0, 0.9]) this.hart(q.r + d, q.v, 0.4, 1.1); }
    if (b.art === 'graben') this.graben(mitte); else if (b.art === 'decke') this.decke(mitte); else if (b.art === 'leitung') this.leitung(b.r1 - 0.95); else if (b.art === 'spur') this.spur(mitte);
    if (b.art !== 'kehren') this.stell(stueck('WT-kompressor'), b.art === 'leitung' ? b.r1 - 0.95 : mitte + 0.2, b.art === 'spur' ? -7 : -this.innen + 4.4, Math.PI), this.hart(b.art === 'leitung' ? b.r1 - 0.95 : mitte + 0.2, b.art === 'spur' ? -7 : -this.innen + 4.4, 0.95, 1.3);
    const ecken = [punkt(b, b.r0 - 0.5, -b.vor), punkt(b, b.r1, -b.vor), punkt(b, b.r0 - 0.5, b.nach), punkt(b, b.r1, b.nach)]; this.feld = { x0: Math.min(...ecken.map((e) => e.x)) - 3, x1: Math.max(...ecken.map((e) => e.x)) + 3, z0: Math.min(...ecken.map((e) => e.z)) - 3, z1: Math.max(...ecken.map((e) => e.z)) + 3 };
    this.gefahren(); city.extraColliders.push(...this.cols);
  }
  /** So weit vor der Mitte endet der Trichter. */
  private get innen() { return this.b.art === 'leitung' ? 9 : 9.5; }
  private setz(k: Bake) {
    const f = k.k * k.k * 1.46, h = 0.09; this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, k.ry); if (f) this.q.premultiply(this.q2.setFromAxisAngle(this.p.set(k.dz, 0, -k.dx).normalize(), f)); this.m.compose(this.p.set(k.x + k.dx * k.k * 0.7, k.y + k.k * h, k.z + k.dz * k.k * 0.7), this.q, this.s); this.bakeMesh!.setMatrixAt(k.i, this.m); this.lichtMesh!.setMatrixAt(k.i, this.m); this.bakeMesh!.instanceMatrix.needsUpdate = this.lichtMesh!.instanceMatrix.needsUpdate = true;
  }
  private stell<T extends THREE.Object3D>(o: T, r: number, v: number, dreh = 0, lang = 0, hoch = 0): T {
    const w = punkt(this.b, r, v), y = groundHeight(w.x, w.z); o.position.set(w.x, y + hoch, w.z); o.rotation.set(0, this.b.heading + dreh, 0, 'YXZ');
    if (lang) { const a = punkt(this.b, r, v - lang / 2), c = punkt(this.b, r, v + lang / 2), ya = groundHeight(a.x, a.z), yc = groundHeight(c.x, c.z), k = Math.cos(dreh); o.rotation.x = -Math.atan2(yc - ya, lang) * k; o.position.y = (ya + yc) / 2 + hoch; } this.group.add(o); return o;
  }
  private hart(r: number, v: number, radius: number, h: number): Collider { const w = punkt(this.b, r, v), c = { x: w.x, z: w.z, r: radius, h, y: groundHeight(w.x, w.z) } as Collider; this.cols.push(c); return c; }
  private mann(name: string, tut: string, r: number, v: number, dreh: number, mehr: Partial<Mann> = {}) { this.plan.push({ name, tut, r, v, ry: dreh, mehr }); }
  private plan: { name: string; tut: string; r: number; v: number; ry: number; mehr: Partial<Mann> }[] = [];

  private graben(m: number) {
    const r = m + 0.15; this.bagger = new Bagger((this.saat * 3.7) % 14); this.stell(this.bagger.group, r, 7.4, Math.PI, 3.6); for (const d of [-1.2, 1.2]) this.hart(r, 7.4 + d, 1.25, 3); this.stell(stueck('WT-graben', false), r, 2.0, 0, 4.2, 0.02); this.stell(stueck('WT-aushub'), r + 0.45, 11.2); this.hart(r + 0.45, 11.2, 0.95, 0.8);
    this.mann('WT-hammer', 'hammern', r - 0.2, -1.5, 0); this.mann('WT-schaufel', 'schaufeln', r - 0.1, 13.4, Math.PI); if (this.b.rand - this.b.r1 < 0.5) this.mann('WT-fahne', 'winken', this.b.rand + 0.55, -this.b.vor - 3, Math.PI); this.kruemel = new Kruemel(28);
  }
  private decke(m: number) {
    const breite = this.b.r1 - this.b.r0; const d = this.stell(stueck('WT-deckschicht', false), m, 1.4, 0, 11, 0.02); d.scale.x = Math.min(1.15, (breite - 0.35) / 2.6); const g = new THREE.Group(), b = [-0.88, 0.88].map((z) => { const q = stueck('WT-bandage'); q.position.set(0, 0.36, z); g.add(q); return q; }), licht = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 6), rundumMat); licht.position.set(0.4, 2.81, -0.7); licht.name = 'rundum'; g.add(stueck('WT-walze'), licht);
    this.walze = { g, b, v: -1.5, ziel: 4.6, tempo: 0, col: this.hart(m, -1.5, 1.05, 2.6), r: m, fahrer: null }; this.stell(g, m, -1.5); const h = this.stell(stueck('WT-aushub'), m + 0.3, 12.4); (h as THREE.Mesh).geometry = dunkel(); h.scale.set(0.75, 0.6, 0.75); this.hart(m + 0.3, 12.4, 0.75, 0.6);
    this.mann('WT-rechen', 'rechen', m - 0.1, 8.7, Math.PI); this.mann('WT-schaufel', 'schaufeln', m + 0.4, 14.2, Math.PI); this.kruemel = new Kruemel(12);
  }
  private leitung(m: number) {
    const d = this.stell(stueck('WT-deckschicht', false), m, 0.6, 0, 11, 0.02); d.scale.x = 0.4; this.stell(stueck('WT-trommel'), m + 0.1, 9.6, 0.1); this.hart(m + 0.1, 9.6, 0.7, 1.4); const g = this.stell(stueck('WT-graben', false), m, 5.2, 0, 3.2, 0.03); g.scale.set(0.7, 1, 0.75);
    this.mann('WT-ruettelplatte', 'ruetteln', m, -3.4, 0, { von: -3.4, bis: 1.4, tempo: 0.42 }); this.mann('WT-schaufel', 'schaufeln', m, 7.6, Math.PI); this.kruemel = new Kruemel(12);
  }
  private spur(m: number) {
    this.stell(stueck('WT-tafel'), m, -this.b.vor + 23, 0); const l = new THREE.Mesh(form('WT-tafel-licht'), rundumMat); l.name = 'pfeil'; this.stell(l, m, -this.b.vor + 23, 0); this.hart(m, -this.b.vor + 23.6, 1.1, 3); this.stell(stueck('WT-graben', false), m, 3, 0, 4.2, 0.02); this.stell(stueck('WT-aushub'), m + 0.3, 13); this.hart(m + 0.3, 13, 0.95, 0.8); this.stell(stueck('WT-rohre'), m + 0.3, 21); for (const v of [20, 21, 22]) this.hart(m + 0.3, v, 0.6, 0.9);
    this.mann('WT-hammer', 'hammern', m - 0.2, -0.2, 0); this.mann('WT-schaufel', 'schaufeln', m, 6.6, Math.PI); this.mann('WT-besen', 'fegen', m, 16, 0, { von: 15, bis: 18.5, tempo: 0.3, dreht: true }); this.kruemel = new Kruemel(20);
  }
  /** Handreinigung: Laubbläser vorweg, Besen hinterher, auf dem Gehweg hin und her. */
  kehrtrupp(von: number, bis: number, r: number) {
    this.stell(stueck('WT-karre'), r + 0.35, (von + bis) / 2, 0.4); this.hart(r + 0.35, (von + bis) / 2, 0.5, 1); const t: Partial<Mann> = { tempo: 0.45, dreht: true };
    this.mann('WT-laubblaeser', 'blasen', r, von + 4, 0, { ...t, von: von + 4, bis }); this.mann('WT-besen', 'fegen', r - 0.15, von, 0, { ...t, von, bis: bis - 4 }); this.kruemel = new Kruemel(26, true); this.city.extraColliders.push(...this.cols);
  }

  private gefahren() { const l = this.baken.filter((k) => !k.k).map((k) => ({ x: k.x, z: k.z, r: 0.28 })); for (const c of this.cols) l.push({ x: c.x, z: c.z, r: Math.min(1.1, c.r) }); if (this.b.art !== 'kehren') roadHazards.set(this, l); }
  /** Schuss oder Explosion: Der Trupp läuft weg und kommt nach einer Weile wieder. */
  schreck(x: number, z: number, r: number) { let weg = false; for (const l of this.leute) if (Math.hypot(l.a.x - x, l.a.z - z) < r) weg = true; if (!weg) return; this.pause = 50; for (const { a } of this.leute) { const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz) || 1; a.flucht ??= { x: dx / d, z: dz / d, rest: 34 }; } }

  update(dt: number, u: WerktagLage) {
    this.uhr += dt; const { b, uhr } = this, d = Math.hypot(b.x - u.px, b.z - u.pz); if (this.pause > 0) this.pause -= dt; const zeit = arbeitet(u.stunde, b.art) && this.pause <= 0, nah = zeit && d < LEUTE_NAH; this.laerm.length = 0;
    if (nah && !this.trupp && !this.leute.length) { this.trupp = true; this.plan.forEach((q, i) => { const a = new Arbeiter(this.scene, q.name, q.tut, this.saat + i * 5.3 + 1), m: Mann = { a, r: q.r, v: q.v, ry: q.ry, richtung: 1, ...q.mehr }; this.leute.push(m); this.fuss(m); }); } else if (!nah && this.trupp && (!zeit || d > LEUTE_NAH + 15) && !this.leute.some((l) => l.a.flucht)) { for (const l of this.leute) l.a.weg(); this.leute.length = 0; this.trupp = false; }
    for (let i = this.leute.length - 1; i >= 0; i--) this.arbeite(this.leute[i], dt, u); if (this.pause > 0 && !this.leute.length) this.trupp = false;
    if (this.bagger) { const da = this.trupp || (zeit && d >= LEUTE_NAH), faellt = this.bagger.update(dt, da, uhr); if (da) { this.laerm.push({ art: 'bagger', x: this.bagger.group.position.x, z: this.bagger.group.position.z }); if (d < 90 && faellt > 0.002) { this.p.set(0, -0.35, 0.3); this.bagger.loeffel.localToWorld(this.p); for (let k = 0; k < 2; k++) this.kruemel!.wirf(this.p.x, this.p.y, this.p.z, 0, -0.6, 0, { farbe: ERDE[k], streu: 0.7, l: 0.9, s: 1.8, boden: groundHeight(b.x, b.z) }); } } }
    if (this.walze) this.walzen(dt, zeit);
    if (this.kruemel) { if (this.trupp && !this.kruemel.mesh.parent) this.group.add(this.kruemel.mesh); if (this.kruemel.mesh.parent) this.kruemel.update(dt); }
    if ((this.takt -= dt) <= 0) { this.takt = 0.11; this.leuchten(); } this.umfahren(dt, u);
  }
  private fuss(m: Mann) { const w = punkt(this.b, m.r, m.v); m.a.stell(w.x, groundHeight(w.x, w.z), w.z, this.b.heading + m.ry); }
  private arbeite(m: Mann, dt: number, u: WerktagLage) {
    const { a } = m, d = Math.hypot(a.x - u.px, a.z - u.pz);
    if (a.flucht) { const f = a.flucht, s = 4.4 * dt; f.rest -= s; a.stell(a.x + f.x * s, groundHeight(a.x, a.z), a.z + f.z * s, Math.atan2(f.x, f.z)); a.update(dt, this.uhr, d); if (f.rest <= 0) { a.weg(); this.leute.splice(this.leute.indexOf(m), 1); } return; }
    for (const v of u.fahrzeuge) if (v.speed > 2.5 && Math.abs(v.x - a.x) < 14 && Math.abs(v.z - a.z) < 14) { const dx = a.x - v.x, dz = a.z - v.z, l = Math.hypot(dx, dz), vor = (dx * v.vx + dz * v.vz) / v.speed; if (vor > 0 && vor < 2 + v.speed * 0.9 && Math.abs(dx * v.vz - dz * v.vx) / v.speed < v.spec.width / 2 + 0.35 && l > 0.1) { const s = Math.sign(dx * v.vz - dz * v.vx) || 1; this.pause = 25; a.flucht = { x: (v.vz / v.speed) * s, z: (-v.vx / v.speed) * s, rest: 12 }; return; } }
    if (m.tempo) { // hin und her; die Rüttelplatte fährt rückwärts zurück, die Kehrer drehen um
      m.v += m.tempo * m.richtung * dt; if (m.v > m.bis!) { m.v = m.bis!; m.richtung = -1; } else if (m.v < m.von!) { m.v = m.von!; m.richtung = 1; } const w = punkt(this.b, m.r, m.v), soll = this.b.heading + m.ry + (m.dreht && m.richtung < 0 ? Math.PI : 0), ab = Math.atan2(Math.sin(soll - a.ry), Math.cos(soll - a.ry)); a.tempo = m.tempo; a.stell(w.x, groundHeight(w.x, w.z), w.z, a.ry + ab * Math.min(1, dt * 3));
    }
    a.update(dt, this.uhr, d); const tut = a.tut; if (tut === 'hammern') this.laerm.push({ art: 'hammer', x: a.x, z: a.z }); else if (tut === 'ruetteln') this.laerm.push({ art: 'platte', x: a.x, z: a.z }); else if (tut === 'blasen') this.laerm.push({ art: 'blaeser', x: a.x, z: a.z });
    if (d > 60 || !this.kruemel?.mesh.parent) return; const p = a.spitze(this.p), s = Math.sin(a.ry), c = Math.cos(a.ry), n = Math.floor(this.uhr * 60) % 5;
    if (tut === 'hammern' && a.meissel && a.meissel.position.y > 0 && n === 0) this.kruemel.wirf(p.x, a.y + 0.05, p.z, 0, 1.6, 0, { farbe: 0x4a4c50, streu: 1.4, l: 0.5, s: 0.5, boden: a.y });
    if (tut === 'schaufeln') { const t = a.t % 3.6; if (t > 2.06 && t < 2.24) this.kruemel.wirf(p.x, p.y + 0.1, p.z, -c * 0.8, 0.6, s * 0.8, { farbe: this.b.art === 'decke' ? 0x202124 : ERDE[n % 3], streu: 0.5, l: 0.6, s: 1.2, boden: a.y }); }
    if (tut === 'blasen' && n < 3) { const w = a.ry + a.werk.rotation.y; this.kruemel.wirf(p.x + Math.sin(w) * 0.5, a.y + 0.05, p.z + Math.cos(w) * 0.5, Math.sin(w) * 3.2, 0.9, Math.cos(w) * 3.2, { farbe: LAUB[(n + this.kruemel.mesh.count) % 4], streu: 0.9, g: 2.4, l: 1.1, boden: a.y + 0.01 }); }
    if (tut === 'fegen' && n === 0 && a.t % 1.5 < 0.7) this.kruemel.wirf(p.x, a.y + 0.04, p.z, s * 1.3, 0.4, c * 1.3, { farbe: LAUB[2], streu: 0.5, g: 5, l: 0.6, s: 0.7, boden: a.y + 0.01 });
  }
  private walzen(dt: number, an: boolean) {
    const w = this.walze!, rest = w.ziel - w.v, soll = an ? Math.sign(rest) * Math.min(1.1, Math.sqrt(Math.max(0, Math.abs(rest) - 0.02)) * 0.9) : 0; w.tempo += Math.max(-0.8 * dt, Math.min(0.8 * dt, soll - w.tempo)); w.v += w.tempo * dt; if (an && Math.abs(rest) < 0.06) { w.ziel = w.ziel > 1 ? -1.5 : 4.6; w.tempo = 0; }
    if (this.trupp !== !!w.fahrer) { if (w.fahrer) w.g.remove(w.fahrer.group), (w.fahrer = null); else w.fahrer = walzenfahrer(w.g, this.saat + 40); }
    const p = punkt(this.b, w.r, w.v), y = groundHeight(p.x, p.z); w.g.position.set(p.x, y + 0.03 + (an ? Math.sin(this.uhr * 210) * 0.003 : 0), p.z); w.col.x = p.x; w.col.z = p.z; for (const q of w.b) q.rotation.x += (w.tempo * dt) / 0.36; w.g.getObjectByName('rundum')!.visible = an && this.uhr % 0.7 < 0.4; if (an) this.laerm.push({ art: 'walze', x: p.x, z: p.z });
  }
  /** Lauflicht im Trichter, Dauerlicht an der Seite, Pfeil auf der Tafel. */
  private leuchten() {
    const l = this.lichtMesh; if (l) { const n = this.baken.filter((k) => k.spitze).length, dran = Math.floor(this.uhr * 7) % (n + 3); for (const k of this.baken) l.setColorAt(k.i, k.k ? AUS : k.spitze ? (k.i === dran ? AN : AUS) : AN); l.instanceColor!.needsUpdate = true; }
    const p = this.group.getObjectByName('pfeil'); if (p) p.visible = this.uhr % 1 < 0.55;
  }
  private umfahren(dt: number, u: WerktagLage) {
    let neu = false; const f = this.feld;
    for (const v of u.fahrzeuge) if (v.speed > 1 && v.x > f.x0 && v.x < f.x1 && v.z > f.z0 && v.z < f.z1) { const s = Math.sin(v.heading), c = Math.cos(v.heading); for (const k of this.baken) if (!k.faellt) { const dx = k.x - v.x, dz = k.z - v.z; if (Math.abs(dx * s + dz * c) < v.spec.length / 2 + 0.1 && Math.abs(dx * c - dz * s) < v.spec.width / 2 + 0.05) { k.faellt = neu = true; k.dx = v.vx / v.speed; k.dz = v.vz / v.speed; } } }
    for (const k of this.baken) if (k.faellt && k.k < 1) { k.k = Math.min(1, k.k + dt / 0.35); this.setz(k); } if (neu) this.gefahren();
  }
  ende() { for (const l of this.leute) l.a.weg(); this.leute.length = 0; this.group.removeFromParent(); roadHazards.delete(this); const weg = new Set(this.cols), l = this.city.extraColliders; let n = 0; for (const c of l) if (!weg.has(c)) l[n++] = c; l.length = n; for (const m of [this.bakeMesh, this.lichtMesh, this.kruemel?.mesh]) m?.dispose(); }
}
let dunkelGeo: THREE.BufferGeometry | null = null;
/** Asphalthaufen: der Aushub in fast schwarz. */
function dunkel() { if (!dunkelGeo) { dunkelGeo = form('WT-aushub').clone(); const c = dunkelGeo.getAttribute('color'); for (let i = 0; i < c.count; i++) { const h = 0.018 + 0.03 * c.getX(i); c.setXYZ(i, h, h, h * 1.05); } } return dunkelGeo; }

export class Werktag {
  private felder = new Map<string, Baustelle[]>(); private da: { b: Baustelle; bild: BaustelleBild }[] = []; private takt = 0; private zu = new Set<Baustelle>(); private gleise: Float32Array | null = null;
  constructor(private scene: THREE.Object3D, private city: Stadt, private net: TrafficNet, private schienen: readonly { pts: number[] }[] = [], private x0 = 0, private z0 = 0) {}
  get orte(): readonly { b: Baustelle; bild: BaustelleBild }[] { return this.da; }
  /** Alles, was gerade Lärm macht. */
  *laerm(): Generator<Laerm> { for (const q of this.da) yield* q.bild.laerm; }
  schreck(x: number, z: number, r = 45) { for (const q of this.da) q.bild.schreck(x, z, r); }
  /** Führt hier ein Gleis entlang? */
  private gleis = (x: number, z: number, r: number): boolean => {
    if (!this.gleise) { const l: number[] = []; for (const s of this.schienen) for (let i = 2; i < s.pts.length; i += 2) { const ax = s.pts[i - 2], az = s.pts[i - 1], dx = s.pts[i] - ax, dz = s.pts[i + 1] - az, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 100)); for (let k = 0; k < n; k++) l.push(this.x0 + (ax + (dx * k) / n) / 10, this.z0 + (az + (dz * k) / n) / 10); } this.gleise = Float32Array.from(l); }
    const g = this.gleise; for (let i = 0; i < g.length; i += 2) if (Math.abs(g[i] - x) < r && Math.abs(g[i + 1] - z) < r) return true; return false;
  };
  /** Baustellen, die zu diesem Ort gehören. */
  plan(x: number, z: number): Baustelle[] { const out: Baustelle[] = [], fx = Math.floor(x / FELD), fz = Math.floor(z / FELD); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const k = `${fx + a},${fz + c}`; let l = this.felder.get(k); if (!l) this.felder.set(k, (l = feldPlan(this.net, fx + a, fz + c, this.gleis))); out.push(...l); } return out; }

  private geladen(b: Baustelle) { for (const v of [-b.vor - 4, 0, b.nach + 4]) { const p = punkt(b, b.rand, v); if (!this.city.has(`${Math.floor(p.x / CHUNK_SIZE)},${Math.floor(p.z / CHUNK_SIZE)}`)) return false; } return true; }
  /** Ist der Platz frei? 'nie' = dort steht etwas Festes, 'warte' = gerade fährt jemand hindurch. */
  private frei(b: Baustelle, wagen: readonly Vehicle[]): 'ja' | 'nie' | 'warte' {
    const m = (b.r0 + b.r1) / 2, g = groundHeight(b.x, b.z); for (let v = -b.vor + 2; v < b.nach; v += 2) for (const r of [m, b.r1 - 0.6]) { const p = punkt(b, r, v); if (bonnFlutAt(p.x, p.z) !== null || this.city.pushOutCircle(p.x, p.z, 0.55) || Math.abs(groundHeight(p.x, p.z) - g) > 0.35 + Math.abs(v) * 0.05) return 'nie'; }
    for (const w of wagen) { const dx = w.x - b.x, dz = w.z - b.z, v = dx * b.tx + dz * b.tz, r = -dx * b.tz + dz * b.tx; if (v > -b.vor - 6 && v < b.nach + 6 && r > b.r0 - 1.2 && r < b.r1 + 0.6) return 'warte'; } return 'ja';
  }
  /** Gehwegstück für den Kehrtrupp: so weit frei wie möglich, sonst null. */
  private gehweg(b: Baustelle): { von: number; bis: number; r: number } | null {
    const r = b.rand + 1.15, ok = (v: number) => { const p = punkt(b, r, v); return bonnBelag(p.x, p.z) === 1 && !this.city.pushOutCircle(p.x, p.z, 0.5); }; if (!ok(0)) return null; let von = 0, bis = 0; while (von > -b.vor && ok(von - 1)) von--; while (bis < b.nach && ok(bis + 1)) bis++; return bis - von >= 14 ? { von, bis, r } : null;
  }
  update(dt: number, u: WerktagLage) {
    if ((this.takt -= dt) <= 0) {
      this.takt = 0.4; for (const q of [...this.da]) if (Math.hypot(q.b.x - u.px, q.b.z - u.pz) > WEG || !this.geladen(q.b)) { q.bild.ende(); this.da.splice(this.da.indexOf(q), 1); }
      for (const b of this.plan(u.px, u.pz)) {
        if (this.zu.has(b) || Math.hypot(b.x - u.px, b.z - u.pz) > NAH || this.da.some((q) => q.b === b) || !this.geladen(b)) continue; const saat = Math.abs(b.x * 3.1 + b.z * 1.7) % 97;
        if (b.art === 'kehren') { const g = this.gehweg(b); if (!g) { this.zu.add(b); continue; } const bild = new BaustelleBild(this.scene, this.city, b, saat); bild.kehrtrupp(g.von, g.bis, g.r); this.da.push({ b, bild }); break; }
        const f = this.frei(b, u.fahrzeuge); if (f === 'nie') this.zu.add(b); if (f !== 'ja') continue; this.da.push({ b, bild: new BaustelleBild(this.scene, this.city, b, saat) }); break; // je Takt ein Ort
      }
    }
    for (const q of this.da) q.bild.update(dt, u);
  }
  /** Baut alles neu auf (Wasserstand geändert). */
  neu() { for (const q of this.da) q.bild.ende(); this.da = []; this.zu.clear(); }
}
