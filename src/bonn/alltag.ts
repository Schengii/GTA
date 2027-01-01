/**
 * Alltag in Bonn (nachgeladen): stellt nach dem Plan aus `alltagsplan.ts` Wochenmarkt, Biergärten, Picknick im Hofgarten und Wartende an Schulen auf, sobald der Spieler
 * in der Nähe ist. Die Stände werden morgens nacheinander auf- und abends abgebaut, Gäste kommen und gehen mit der Uhrzeit; bei Regen und Schüssen gehen sie.
 * Modelle: `scripts/blender/bonn_alltag.py` (`alltag.bin`) und die Marktstände aus `market.bin`. Händler und Kundschaft an den Ständen stellt `gameplay/holdupWiring.ts`.
 */
import * as THREE from 'three';
import { createHuman, strollLook, type Human } from '../npc/human';
import { ownRandom } from '../ownRandom';
import { merge, paint, type Geo } from '../render/vcGeo';
import { carModel } from '../vehicles/carData';
import type { ChunkManager } from '../world/chunkManager';
import { type Collider, groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import type { StallInfo } from '../gameplay/holdupWiring';
import { type Ding, type Frei, GAERTEN, type Ort, type Platz, aueGarten, biergarten, hofgarten, markt, schultor, theaterplatz, THEATERPLATZ } from './alltagsplan';
import { lackMat } from './bahnModell';
import type { BonnOrtsklang } from './klang';
import { bonnBelag, bonnFlutAt, bonnTown } from './region';
import { type Jahreszeit, WINTER, jahreszeit } from '../world/jahreszeit';
import { ortszeit } from '../world/wochentag';

/** Aufbau und Abbau eines Ortes (m bis zu seinem Rand); Menschen ab `LEUTE_NAH`, höchstens `LEUTE` auf einmal. */
const NAH = 210, WEG = 260, LEUTE_NAH = 110, LEUTE_WEIT = 130, LEUTE = 40;
/** So lange (s) klappt ein Marktstand auf; so weit (m) muss der Spieler dabei weg sein, damit er nicht darin steckt. */
const AUFBAU = 1.6, PLATZ = 3.4;
const GEHT = 1.25, RENNT = 4.4, FLUCHT = 45;

const bauteile = new Map<string, Geo>();
const einzeln = (name: string): Geo => { let g = bauteile.get(name); if (!g) bauteile.set(name, (g = merge(carModel(name)!.parts.map(({ g: q, mat }) => paint(q.clone(), typeof mat === 'number' ? mat : 0x8f969c))))); return g; };
/** Beleuchtete Teile (`WM-hell-…`) tragen ihr Licht in der Farbe. */
const hellMat = new THREE.MeshBasicMaterial({ vertexColors: true }), GRUEN: readonly Jahreszeit[] = [0, 1, 2], KALT: readonly Jahreszeit[] = [WINTER], DREHT = 0.32;
const birneMat = new THREE.MeshBasicMaterial({ color: 0xffdc96 }), birneGeo = new THREE.SphereGeometry(0.045, 6, 5), birneFern = new THREE.IcosahedronGeometry(0.05), drahtMat = new THREE.LineBasicMaterial({ color: 0x2a2a28 });
/** Lichtfleck unter der Lichterkette: innen warm, nach außen schwarz (addiert). */
const scheinGeo = (() => { const g = new THREE.CircleGeometry(3.4, 18).rotateX(-Math.PI / 2), n = g.getAttribute('position').count, c = new Float32Array(n * 3); c.set([0.2, 0.14, 0.065]); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; })();
const scheinMat = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

const ACHSE = new THREE.Vector3(0, 0, 1), ROLLE = new THREE.Quaternion();
interface Stueck { d: Ding; y: number; /** 0 = weg, 1 = steht */ k: number; cols: Collider[]; mesh: THREE.InstancedMesh; i: number }
interface Gast { p: Platz; ort: Aufbau; human: Human; /** kommt, da, geht */ was: 'kommt' | 'da' | 'geht'; weg: [number, number][]; tempo: number; t: number; y: number; ziel?: { x: number; z: number; ry: number }; far: boolean }
interface Aufbau { ort: Ort; quelle: Quelle; group: THREE.Group; stuecke: Stueck[]; licht: THREE.Object3D[]; gaeste: Map<Platz, Gast>; stand: (StallInfo & { von: number; bis: number; s: Stueck })[]; /** Uhrzeit (Spielsekunden), bis zu der nach Schüssen niemand kommt */ leer: number; neu: boolean }
interface Quelle { x: number; z: number; r: number; /** nur in diesen Jahreszeiten */ jahr?: readonly Jahreszeit[]; bau: (frei: Frei) => Ort }
export interface AlltagLage { px: number; pz: number; /** Uhrzeit 0–24 */ stunde: number; regen: number; nacht: number; /** Fahrender Wagen des Spielers */ wagen: { x: number; z: number; speed: number } | null }
type Stadt = Pick<ChunkManager, 'has' | 'extraColliders' | 'pushOutCircle'>;

/** Schulen und Kitas: Lage des Schilds. */
export interface Schule { x: number; z: number; ry: number; kita: boolean }

export class Alltag {
  private quellen: Quelle[]; private da: Aufbau[] = []; private takt = 0; private uhr = 0; private stunde = 12; private winterDa = false; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private farbe = new THREE.Color();
  constructor(private scene: THREE.Object3D, private city: Stadt, schulen: readonly Schule[], aue: readonly (readonly [number, number, number])[] = []) {
    const mitte = (ring: readonly (readonly [number, number])[]) => ({ x: ring.reduce((a, p) => a + p[0], 0) / ring.length, z: ring.reduce((a, p) => a + p[1], 0) / ring.length });
    this.quellen = [{ x: -9956, z: -437, r: 34, bau: markt }, { x: -9775, z: -120, r: 105, jahr: GRUEN, bau: hofgarten }, { x: -7254, z: 2432, r: 20, jahr: GRUEN, bau: () => aueGarten(aue) }, { x: THEATERPLATZ.x, z: THEATERPLATZ.z, r: 48, jahr: GRUEN, bau: theaterplatz },
      ...GAERTEN.map((g) => ({ ...mitte(g.ring), r: 25, jahr: GRUEN, bau: (f: Frei) => biergarten(g, f) })), ...schulen.map((s) => ({ x: s.x, z: s.z, r: 7, bau: (f: Frei) => schultor(s.x, s.z, s.ry, s.kita, f) }))];
  }
  /** Holt Plan und Modelle des Weihnachtsmarkts, sobald es das erste Mal Winter ist (setzt `alltagStart.ts`). */
  holeWinter: (() => Promise<readonly Quelle[]>) | null = null;
  /** Geräusche je Ort (setzt `alltagStart.ts`). */
  klang: BonnOrtsklang | null = null;
  /** Menschen im Umkreis: Gäste, dazu Händler und Kundschaft an den Ständen. */
  nah(x: number, z: number, r: number): number { let n = 0; for (const a of this.da) { if (Math.hypot(a.ort.x - x, a.ort.z - z) > a.ort.r + r) continue; for (const g of a.gaeste.values()) if (Math.hypot(g.human.group.position.x - x, g.human.group.position.z - z) < r) n++; for (const s of a.stand) if (s.s.k >= 1 && Math.hypot(s.x - x, s.z - z) < r) n += 1.5; } return n; }
  get orte(): readonly Aufbau[] { return this.da; }
  get leute(): number { let n = 0; for (const a of this.da) n += a.gaeste.size; return n; }

  /** Aufgebaute Marktstände, die nächsten zuerst (Händler, Einkauf und Überfall laufen wie auf den Märkten der Spielstadt). */
  staende(x: number, z: number, r: number): StallInfo[] {
    const out: { s: StallInfo; d: number }[] = []; for (const a of this.da) for (const s of a.stand) { const d = Math.hypot(s.x - x, s.z - z), h = ortszeit(this.stunde, a.ort.woche); if (d < r && s.s.k >= 1 && h < s.bis && h >= s.von - 1) out.push({ s, d }); } return out.sort((p, q) => p.d - q.d).map((o) => o.s);
  }
  /** Schuss oder Explosion: Wer in der Nähe ist, läuft weg. */
  schreck(x: number, z: number, r = 45) { for (const a of this.da) { if (Math.hypot(a.ort.x - x, a.ort.z - z) > a.ort.r + r) continue; a.leer = this.uhr + FLUCHT; for (const g of a.gaeste.values()) if (Math.hypot(g.human.group.position.x - x, g.human.group.position.z - z) < r) this.flieh(g, x, z); } }

  /** Baut alle Orte neu auf (Wasserstand geändert). */
  neu() { for (const a of [...this.da]) this.ab(a); }
  private frei: Frei = (x, z, r) => {
    if (bonnFlutAt(x, z) !== null) return false;
    if (this.city.pushOutCircle(x, z, r)) return false; if (r > 1) { const w = bonnTown.map?.foot.snap(x, z, 9); if (w && Math.hypot(w.x - x, w.z - z) < 1.35) return false; } const y = groundHeight(x, z), d = r * 0.8;
    for (const [a, b] of [[0, 0], [d, d], [-d, d], [d, -d], [-d, -d]]) if (bonnBelag(x + a, z + b) <= 0 || Math.abs(groundHeight(x + a, z + b) - y) > 0.1 + r * 0.12) return false; return true;
  };
  private geladen(q: Quelle) { for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (!this.city.has(`${Math.floor((q.x + a * q.r) / CHUNK_SIZE)},${Math.floor((q.z + b * q.r) / CHUNK_SIZE)}`)) return false; return true; }

  update(dt: number, u: AlltagLage) {
    this.uhr += dt; this.stunde = u.stunde; let sofort = false; const jahr = jahreszeit(), passt = (q: Quelle) => !q.jahr || q.jahr.includes(jahr);
    if (jahr === WINTER && !this.winterDa && this.holeWinter) { this.winterDa = true; this.holeWinter().then((l) => this.quellen.push(...l.map((q) => ({ ...q, jahr: KALT }))), () => { this.winterDa = false; }); }
    if ((this.takt -= dt) <= 0) {
      this.takt = 0.3; for (const a of [...this.da]) if (Math.hypot(a.quelle.x - u.px, a.quelle.z - u.pz) > a.quelle.r + WEG || !passt(a.quelle) || !this.geladen(a.quelle)) this.ab(a);
      for (const q of this.quellen) if (passt(q) && Math.abs(q.x - u.px) < q.r + NAH && Math.abs(q.z - u.pz) < q.r + NAH && Math.hypot(q.x - u.px, q.z - u.pz) < q.r + NAH && !this.da.some((a) => a.quelle === q) && this.geladen(q)) { this.auf(q); break; } // je Takt ein Ort
      sofort = true;
    }
    for (const a of this.da) { const o = a.ort.woche ? { ...u, stunde: ortszeit(u.stunde, a.ort.woche) } : u; this.stelle(a, dt, o); if (sofort) this.lichter(a, o); }
    ownRandom(() => { if (sofort) this.besetze(u); for (const a of this.da) for (const g of [...a.gaeste.values()]) this.bewege(g, dt, u); });
  }

  private auf(q: Quelle) {
    const ort = q.bau(this.frei), group = new THREE.Group(), stuecke: Stueck[] = [], je = new Map<string, Ding[]>(); group.name = `Alltag ${ort.name}`;
    for (const d of ort.dinge) { const l = je.get(d.m); if (l) l.push(d); else je.set(d.m, [d]); }
    for (const [name, l] of je) {
      const mesh = new THREE.InstancedMesh(einzeln(name), name.startsWith('WM-hell') ? hellMat : lackMat, l.length); mesh.castShadow = !name.startsWith('AL-decke') && !/^WM-(hell|laden|tisch)/.test(name); mesh.receiveShadow = true;
      l.forEach((d, i) => { const y = groundHeight(d.x, d.z), c = Math.cos(d.ry), s = Math.sin(d.ry); if (l.some((o) => o.farbe !== undefined)) mesh.setColorAt(i, this.farbe.setHex(d.farbe ?? 0xffffff)); stuecke.push({ d, y, k: -1, mesh, i, cols: d.hart.map(([a, b, r, h]) => ({ x: d.x + a * c + b * s, z: d.z - a * s + b * c, r: -1e3, h, y, r0: r })) }); });
      group.add(mesh);
    }
    const licht: THREE.Object3D[] = [];
    if (ort.birnen.length) {
      const b = new THREE.InstancedMesh(ort.immerhell ? birneFern : birneGeo, birneMat, ort.birnen.length), linie: THREE.Vector3[] = [], flecken: THREE.Vector3[] = []; let vor: THREE.Vector3 | null = null;
      ort.birnen.forEach(([x, h, z], i) => { const p = new THREE.Vector3(x, groundHeight(x, z) + h, z); b.setMatrixAt(i, this.m.makeTranslation(p)); if (vor && vor.distanceTo(p) < 1.6) linie.push(vor.clone().setY(vor.y + 0.05), p.clone().setY(p.y + 0.05)); if (!ort.flecken && i % 4 === 0) flecken.push(new THREE.Vector3(x, groundHeight(x, z) + 0.04, z)); vor = p; });
      for (const [x, z] of ort.flecken ?? []) flecken.push(new THREE.Vector3(x, groundHeight(x, z) + 0.04, z));
      const f = new THREE.InstancedMesh(scheinGeo, scheinMat, flecken.length); flecken.forEach((p, i) => f.setMatrixAt(i, this.m.makeTranslation(p))); f.renderOrder = 2; b.visible = f.visible = false; licht.push(b, f); group.add(b, f, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(linie), drahtMat));
    }
    const a: Aufbau = { ort, quelle: q, group, stuecke, licht, gaeste: new Map(), leer: 0, neu: true, stand: ort.staende.map((s) => ({ x: s.x, z: s.z, back: s.back, ...s.winter && { winter: s.winter }, ...s.drin && { drin: s.drin }, von: s.von, bis: s.bis, s: stuecke.find((o) => o.d.x === s.x && o.d.z === s.z)! })) };
    this.scene.add(group); this.da.push(a); for (const s of stuecke) this.city.extraColliders.push(...s.cols);
  }
  private ab(a: Aufbau) {
    this.da.splice(this.da.indexOf(a), 1); for (const g of a.gaeste.values()) this.scene.remove(g.human.group); a.group.removeFromParent(); for (const o of a.group.children) { if (o instanceof THREE.InstancedMesh) o.dispose(); else if (o instanceof THREE.LineSegments) o.geometry.dispose(); }
    const weg = new Set(a.stuecke.flatMap((s) => s.cols)), l = this.city.extraColliders; let n = 0; for (const c of l) if (!weg.has(c)) l[n++] = c; l.length = n;
  }

  /** Soll das Stück jetzt stehen? */
  private steht(a: Aufbau, d: Ding, u: AlltagLage): boolean {
    if (d.tisch !== undefined) { let voll = false; for (const g of a.gaeste.values()) if (g.p.gruppe === d.tisch && g.was === 'da') { voll = true; break; } return voll === (d.m === 'AL-gedeckt'); }
    if (d.gruppe !== undefined) { const w = a.ort.andrang(u.stunde, u.regen); return a.leer < this.uhr && a.ort.plaetze.some((p) => p.gruppe === d.gruppe && p.u < w); }
    return d.von === undefined || (u.stunde >= d.von && u.stunde < d.bis!);
  }
  private stelle(a: Aufbau, dt: number, u: AlltagLage) {
    if (a.ort.immerhell && a.ort.andrang(u.stunde, 0) > 0) a.group.userData.rad = ((a.group.userData.rad as number | undefined) ?? 0) + dt * DREHT;
    for (const s of a.stuecke) {
      const soll = this.steht(a, s.d, u) ? 1 : 0; if (s.d.dreht) { this.drehe(a, s, u); continue; } if (s.k === soll) continue; if (soll && s.k === 0 && s.d.hart.length && Math.hypot(s.d.x - u.px, s.d.z - u.pz) < PLATZ) continue;
      const klappt = s.d.von !== undefined && !a.neu; s.k = klappt ? (soll ? Math.min(1, Math.max(0, s.k) + dt / AUFBAU) : Math.max(0, s.k - dt / AUFBAU)) : soll;
      const k = s.k <= 0 ? 0 : s.k * (2 - s.k); this.m.compose(this.v.set(s.d.x, s.y, s.d.z), this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, s.d.ry), this.s.set(k ? 0.75 + 0.25 * k : 0, k, k ? 0.75 + 0.25 * k : 0)); s.mesh.setMatrixAt(s.i, this.m); s.mesh.instanceMatrix.needsUpdate = true; s.mesh.boundingSphere = null;
      for (const c of s.cols as (Collider & { r0: number })[]) c.r = s.k > 0 ? c.r0 : -1e3;
    }
    a.neu = false;
  }
  /** Riesenrad: läuft, solange geöffnet ist. Die Gondeln hängen aufrecht. */
  private drehe(a: Aufbau, s: Stueck, u: AlltagLage) {
    const an = a.ort.andrang(u.stunde, 0) > 0, { hoch, r, w } = s.d.dreht!, g = a.group.userData as { rad?: number }; if (s.k === 1 && !an) return; s.k = 1; const t = (g.rad ??= 0) + w, c = Math.cos(t) * r;
    this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, s.d.ry); if (!r) this.q.multiply(ROLLE.setFromAxisAngle(ACHSE, t)); s.mesh.setMatrixAt(s.i, this.m.compose(this.v.set(s.d.x + c * Math.cos(s.d.ry), s.y + hoch + Math.sin(t) * r, s.d.z - c * Math.sin(s.d.ry)), this.q, this.s.set(1, 1, 1))); s.mesh.instanceMatrix.needsUpdate = true;
  }
  private lichter(a: Aufbau, u: AlltagLage) { const auf = a.ort.andrang(u.stunde, 0) > 0, nacht = u.nacht > 0.15 && auf; a.licht.forEach((l, i) => { l.visible = nacht || (i === 0 && auf && !!a.ort.immerhell); }); }

  /** Schickt höchstens einen Gast je Takt los und lässt andere aufbrechen. */
  private besetze(u: AlltagLage) {
    let best: { a: Aufbau; p: Platz; d: number } | null = null, fern: Gast | null = null, fd = 0;
    for (const a of this.da) {
      const w = this.uhr < a.leer ? 0 : a.ort.andrang(ortszeit(u.stunde, a.ort.woche), u.regen);
      for (const g of [...a.gaeste.values()]) { const d = Math.hypot(g.human.group.position.x - u.px, g.human.group.position.z - u.pz); if (d > LEUTE_WEIT) { this.entferne(g); continue; } if (d > fd) { fd = d; fern = g; } if (g.was !== 'geht' && g.p.u >= w + 0.04) this.geh(g); }
      if (w <= 0 || Math.hypot(a.ort.x - u.px, a.ort.z - u.pz) > a.ort.r + LEUTE_NAH) continue;
      for (const p of a.ort.plaetze) { if (p.u >= w || a.gaeste.has(p)) continue; const d = Math.hypot(p.x - u.px, p.z - u.pz); if (d < LEUTE_NAH && d > 1.5 && (!best || d < best.d)) best = { a, p, d }; }
    }
    if (!best) return; if (this.leute >= LEUTE) { if (!fern || fd < best.d + 18) return; this.entferne(fern); }
    this.komm(best.a, best.p, best.d); this.takt = this.uhr - (best.a.group.userData.lang as number) < 6 ? 0 : best.d > 30 ? 0.06 : 0.3; // ein neuer Ort füllt sich gleich, eine Figur je Bild
  }
  private komm(a: Aufbau, p: Platz, d: number) {
    const human = createHuman({ ...strollLook(), bag: 0 }), start = a.group.userData.lang as number | undefined, laeuft = start !== undefined && this.uhr - start > 6 && d < 45; a.group.userData.lang ??= this.uhr;
    const g: Gast = { p, ort: a, human, was: 'da', weg: [], tempo: GEHT, t: 4 + Math.random() * 12, y: groundHeight(p.x, p.z), far: false }; human.group.position.set(p.x, g.y, p.z); human.group.rotation.y = p.ry; this.scene.add(human.group); a.gaeste.set(p, g);
    if (laeuft) { const w = this.hinaus(p); human.group.position.set(w[1][0], groundHeight(...w[1]), w[1][1]); g.was = 'kommt'; g.weg = [w[0], [p.x, p.z]]; } else this.setz(g, 1);
  }
  /** Weg vom Platz weg: erst ans Ende der Bank, dann vom Ort fort. */
  private hinaus(p: Platz): [[number, number], [number, number]] { const l = p.art === 'bank' ? 1.5 : 0.8, x = p.x + p.weg[0] * l, z = p.z + p.weg[1] * l; return [[x, z], [x + p.weg[0] * 9 + p.weg[1] * 2, z + p.weg[1] * 9 - p.weg[0] * 2]]; }
  private setz(g: Gast, dauer: number) { g.was = 'da'; g.human.group.rotation.y = g.p.ry; if (g.p.art !== 'steht') g.human.sit(1, g.p.art === 'boden'); if (dauer) for (let k = 0; k < 12; k++) g.human.animate(0, 0.1); }
  private geh(g: Gast) { g.was = 'geht'; g.human.sit(0); g.human.handsUp(0); g.human.phone(false); g.weg = this.hinaus(g.p); g.tempo = GEHT; }
  private flieh(g: Gast, x: number, z: number) { const p = g.human.group.position, dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz) || 1; this.geh(g); g.tempo = RENNT; g.weg = [[p.x + (dx / l) * 32, p.z + (dz / l) * 32]]; }
  private entferne(g: Gast) { this.scene.remove(g.human.group); g.ort.gaeste.delete(g.p); }

  private bewege(g: Gast, dt: number, u: AlltagLage) {
    const o = g.human.group.position, d = Math.hypot(o.x - u.px, o.z - u.pz), far = d > 22; if (far !== g.far) { g.far = far; g.human.setFar(far); }
    if (u.wagen && u.wagen.speed > 3 && g.tempo < RENNT && Math.hypot(u.wagen.x - o.x, u.wagen.z - o.z) < 5 + u.wagen.speed * 0.6) this.flieh(g, u.wagen.x, u.wagen.z);
    if (g.weg.length) {
      const [x, z] = g.weg[0], dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz), s = Math.min(l, g.tempo * dt); if (l > 1e-3) { o.x += (dx / l) * s; o.z += (dz / l) * s; const w = Math.atan2(dx, dz), r = g.human.group.rotation; r.y += Math.atan2(Math.sin(w - r.y), Math.cos(w - r.y)) * (1 - Math.exp(-dt * 8)); }
      o.y = groundHeight(o.x, o.z, o.y + 1.2); g.human.animate(g.tempo, dt); if (l - s > 0.05) return; g.weg.shift(); if (g.weg.length) return;
      if (g.was === 'geht') return this.entferne(g); if (g.ziel) { g.human.group.rotation.y = g.ziel.ry; g.ziel = undefined; } else this.setz(g, 0); return;
    }
    g.human.animate(0, dt); if ((g.t -= dt) > 0) return; g.t = 6 + Math.random() * 16;
    if (g.p.runde) { const n = g.p.runde[Math.floor(Math.random() * g.p.runde.length)]; if ([...g.ort.gaeste.values()].some((k) => k !== g && Math.hypot((k.ziel ?? k.human.group.position).x - n.x, (k.ziel ?? k.human.group.position).z - n.z) < 0.8)) return; const m = g.p.mitte! + (n.ry ? -0.5 : 0.5); g.ziel = n; g.weg = [[o.x, m], [n.x, m], [n.x, n.z]]; }
    else if (g.p.art === 'steht' && g.p.u > 0) g.human.phone(Math.random() < 0.25, 'read');
  }
}

/** Muster zum Vorbereiten der Shader (Instanzen, Lichterkette). */
export function alltagMuster(): THREE.Group {
  const g = new THREE.Group(), a = new THREE.InstancedMesh(paint(new THREE.BoxGeometry(0.01, 0.01, 0.01), 0xffffff), lackMat, 1), b = a.clone(), eins = new THREE.Matrix4(); a.castShadow = a.receiveShadow = b.receiveShadow = true; b.setColorAt(0, new THREE.Color(1, 1, 1));
  const h = new THREE.InstancedMesh(a.geometry, hellMat, 1), s = new THREE.InstancedMesh(scheinGeo, scheinMat, 1), k = new THREE.InstancedMesh(birneGeo, birneMat, 1); for (const m of [a, b, h, s, k]) m.setMatrixAt(0, eins); g.add(a, b, h, s, k, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0.01, 0)]), drahtMat)); return g;
}
