/**
 * Bahnen in Bonn zum Ansehen: setzt die Wagen aus den Blender-Modellen zusammen (`bahn.bin`, `zuege.bin`), stellt sie auf die Schienen und bewegt die
 * Türen. Nah mit Innenraum, Fahrgästen und Scheiben, ab `FERN` m als ein grobes Netz. Jede Wagenart wird nur einmal gebaut, je Bild ein Schritt.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ownRandom } from '../ownRandom';
import { patchGloss } from '../render/materials';
import { merge, paint, type Geo } from '../render/vcGeo';
import { driverGeos, insideMaterial, seatHash, sitterGeos } from '../trains/carParts';
import { DestSign, signPlane } from '../trains/destSign';
import type { TramCar } from '../trains/tram';
import { carModel } from '../vehicles/carData';
import { farGeometry } from '../vehicles/farGeo';
import { groundHeight } from '../world/city';
import { Gleis, type Zug, stelle } from './bahnNetz';
import { type Bauart, type Wagen, plaetze } from './bahnWagen';

const INNEN = 1 << 24, FERN = 75, HYST = 8, GLAS = 0x18242c;
/** Farben der Leuchten; Lampen vorn weiß, hinten rot, an der Kupplung aus. */
const LEUCHT: Record<string, number> = { head: 0xfff2c8, amber: 0xffb020 }, LAMPE = { 1: 0xffffff, 0: 0x4a4d50, [-1]: 0xe02018 } as const;
export const lackMat = patchGloss(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x1c1c1c, shininess: 40 }), 0.03, 'zuglack', 0.08);
const lichtMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const glasMat = patchGloss(new THREE.MeshPhongMaterial({ color: 0x16242e, specular: 0xaabccc, shininess: 120, transparent: true, opacity: 0.38, depthWrite: false }), 0.07, 'cabin');
const innenMat = insideMaterial();
/** Innenraum: nachts leuchtet er in den eigenen Farben. */
export const setzeNacht = (night: number) => { innenMat.emissive.setHex(0xffe6bc).multiplyScalar(0.12 + Math.min(1, night * 1.1) * 0.75); };

interface Teile { lack: Geo[]; innen: Geo[]; glas: Geo[]; licht: Geo[] }
/** Teile eines Modells nach Material, auf Wunsch gedreht und verschoben. */
function zerlege(o: Teile, name: string, lampe: -1 | 0 | 1, stelle?: (g: Geo) => Geo) {
  for (const { g, mat } of carModel(name)!.parts) {
    const n = mat as unknown as number | string, c = stelle ? stelle(g.clone()) : g.clone();
    if (n === 'glass') o.glas.push(paint(c, 0xffffff)); else if (typeof n === 'string') o.licht.push(paint(c, n === 'lampe' ? LAMPE[lampe] : LEUCHT[n] ?? 0xffffff)); else if (n >= INNEN) o.innen.push(paint(c, n - INNEN)); else o.lack.push(paint(c, n));
  }
}
/** Fertige Netze einer Wagenart: nah (Türflügel je Seite und Laufrichtung einzeln), geschlossen in einem Stück und fern. */
interface Satz { lack: Geo; innen: Geo; glas: Geo; licht: Geo; blatt: Geo[]; zu: Geo; fern: Geo; schild: Geo }
const saetze = new Map<string, Satz>(), baustellen = new Map<string, Generator<void, Satz>>();
const artVon = (w: Wagen, seed: number) => `${w.model}|${w.licht}|${w.dreh}|${!!w.balg}|${!!w.fahrer}|${seed}`;

/** Baut die Netze einer Wagenart in Schritten. */
function* baue(w: Wagen, seed: number): Generator<void, Satz> {
  const t: Teile = { lack: [], innen: [], glas: [], licht: [] }, dreh = (g: Geo) => (w.dreh ? g.rotateY(Math.PI) : g), vor = w.lang / 2 + (w.gestell === null && w.balg?.startsWith('Zug') ? 0.4 : w.balg?.startsWith('Zug') ? 0.4 : 0.35);
  zerlege(t, w.model, w.licht, dreh); if (w.balg) zerlege(t, w.balg, 0, (g) => g.translate(0, 0, vor)); if (w.gestell) zerlege(t, w.gestell, 0, (g) => g.translate(0, 0, vor)); yield;
  if (w.fahrer) t.innen.push(...driverGeos(seed, 0, w.fahrer[0], w.fahrer[1]));
  plaetze(w).forEach(([sx, z, face], i) => { const h = seatHash(seed + w.model.length * 7, i); if (h % 5 < 2) t.innen.push(...sitterGeos(h, sx * (w.breit / 2 - w.sitze[3] + (h & 64 ? 0.21 : -0.21)), w.sitze[4], z, face)); }); yield;
  const lack = merge(t.lack), glas = t.glas.length ? merge(t.glas) : new THREE.BufferGeometry(), licht = merge(t.licht); yield; const innen = merge(t.innen); yield;
  // Türen: Der Flügel zeigt außen nach -x; je Seite laufen alle vorderen und alle hinteren Flügel gemeinsam
  const f: Teile = { lack: [], innen: [], glas: [], licht: [] }; zerlege(f, w.tuer, 0); const fluegel = merge([...f.lack, ...f.innen, ...f.glas.map((g) => paint(g, GLAS))]), blatt: Geo[] = [];
  for (const sx of [-1, 1]) for (const e of [-1, 1]) { const l = w.tueren.map((d) => (sx > 0 ? fluegel.clone().rotateY(Math.PI) : fluegel.clone()).translate((sx * w.breit) / 2, 0, d + (e * w.halb) / 2)); blatt.push(l.length ? mergeGeometries(l)! : new THREE.BufferGeometry()); }
  const voll = blatt.filter((b) => b.attributes.position), zu = voll.length ? mergeGeometries(voll)! : new THREE.BufferGeometry(); yield;
  const grob = [farGeometry(lack)]; yield; if (t.glas.length) grob.push(paint(glas.clone(), GLAS)); if (voll.length) grob.push(farGeometry(zu)); const fern = merge(grob.map((g) => g.clone()));
  const schilder: Geo[] = []; if (w.schild && w.licht) { const [y, z, h, neig] = w.schild; schilder.push(signPlane(0, 0, 0, 1.25, h * 0.92, 0, 0).rotateX(-neig).translate(0, y, z).rotateY(w.dreh ? Math.PI : 0)); }
  if (w.tueren.length) for (const sx of [-1, 1]) schilder.push(signPlane(sx * (w.breit / 2 + 0.012), w.fenster - 0.16, w.tueren[0] - w.halb - 0.85, 1.1, 0.17, (sx * Math.PI) / 2, 1));
  return { lack, innen, glas, licht, blatt, zu, fern, schild: schilder.length ? mergeGeometries(schilder)! : new THREE.BufferGeometry() };
}
/** Fertige Netze oder null; dann ist ein Schritt daran getan (`budget` = noch erlaubte Schritte in diesem Bild). */
function satz(w: Wagen, seed: number, budget: { n: number }): Satz | null {
  const k = artVon(w, seed), da = saetze.get(k); if (da) return da; if (budget.n <= 0) return null; budget.n--;
  let g = baustellen.get(k); if (!g) baustellen.set(k, (g = baue(w, seed))); const r = ownRandom(() => g!.next()); if (!r.done) return null; baustellen.delete(k); saetze.set(k, r.value); return r.value;
}
/** Zahl der Schritte bis zum fertigen Zug schrumpft je Aufruf; wahr, wenn alle Wagen dieser Bauart bereitstehen. */
export function bereite(b: Bauart, seed: number, budget: { n: number }): boolean { let ok = true; for (const w of b.wagen) if (!satz(w, seed, budget)) ok = false; return ok; }

/** Höhe der Schienenoberkante: wie `tracks` in `buildParts.ts` auf dem Boden der geladenen Kachel, im Tunnel und ohne Kachel aus den Bahndaten. */
export function schiene(x: number, z: number, y: number, art: number, qx = 0, qz = 0): number {
  if (art & Gleis.tunnel) return y; const oben = art & Gleis.eben ? 0.014 : 0.2, r = art & Gleis.eben ? 0.8 : 1.3; let g = groundHeight(x, z, y + 1.2); if (Math.abs(g - y) > 2.2) return y + oben;
  if (qx || qz) { const m = g; for (const f of [r, -r]) { const q = groundHeight(x + qx * f, z + qz * f, y + 1.2); if (q < m + 0.3) g = Math.max(g, q); } } // höher liegt nur die Kante eines Bahnsteigs
  return (g - y > 2.2 ? y : g) + oben;
}

interface WagenBild { w: Wagen; car: TramCar; lack: THREE.Mesh; innen: THREE.Mesh; glas: THREE.Mesh; licht: THREE.Mesh; zu: THREE.Mesh; blatt: THREE.Mesh[]; schild: THREE.Mesh; satz: Satz; fern: boolean; /** geglättete Schienenhöhe an den Drehpunkten */ hoch: [number, number] }
const leer = new THREE.BufferGeometry();

/** Ein sichtbarer Zug; wandert von Zug zu Zug derselben Bauart. */
export class ZugBild {
  readonly group = new THREE.Group(); readonly wagen: WagenBild[] = []; readonly cars: TramCar[] = []; zug: Zug | null = null; private schild = new DestSign();
  constructor(readonly art: Bauart, readonly seed: number, tram: TramCar['tram']) {
    for (const w of art.wagen) {
      const s = saetze.get(artVon(w, seed))!, g = new THREE.Group(), mesh = (geo: Geo, mat: THREE.Material) => { const m = new THREE.Mesh(geo, mat); g.add(m); return m; }; g.rotation.order = 'YXZ'; g.userData.view = { y: w.boden + 1.42, z: w.tueren.length > 1 ? (w.tueren[0] + w.tueren[1]) / 2 : w.tueren.length ? w.tueren[0] - 2.4 : 0, side: w.breit / 2 - 0.62 };
      const lack = mesh(s.lack, lackMat); lack.castShadow = true; const blatt = s.blatt.map((b) => mesh(b, lackMat)); for (const b of blatt) b.visible = false;
      const car: TramCar = { x: 0, z: 0, heading: 0, speed: 0, wrecked: false, group: g, spec: { name: art.name, length: w.lang, width: w.breit, kind: 'tram' }, tram };
      this.wagen.push({ w, car, lack, innen: mesh(s.innen, innenMat), licht: mesh(s.licht, lichtMat), glas: mesh(s.glas, glasMat), zu: mesh(s.zu, lackMat), blatt, schild: mesh(s.schild, this.schild.material), satz: s, fern: false, hoch: [0, 0] });
      this.cars.push(car); this.group.add(g);
    }
  }
  /** Übernimmt einen Zug (null = wird nicht mehr gebraucht). */
  nimm(z: Zug | null) { this.zug = z; this.group.visible = !!z; if (z) for (const b of this.wagen) b.hoch[0] = b.hoch[1] = NaN; }
  /** Stellt alle Wagen auf ihr Gleis. `cx`/`cz`: Kamera, `mit`: Der Spieler fährt mit, der Zug bleibt auch im Tunnel sichtbar. */
  stelle(dt: number, cx: number, cz: number, mit = false) {
    const z = this.zug!, k = z.kurs, glatt = Math.min(1, (z.v * dt) / 2.5); this.schild.set(k.linie, k.nach, z.halt < k.halte.length ? k.halte[z.halt].name : '');
    for (const b of this.wagen) {
      const { w, car } = b, g = car.group, m = z.s - w.ab, p = [m + w.vorn, m - w.hinten].map((s, i) => {
        const q = stelle(k, s), art = k.art[q.i], nah = Math.hypot(q.x - cx, q.z - cz) < 130, dx = k.x[q.i] - k.x[q.i - 1], dz = k.z[q.i] - k.z[q.i - 1], l = Math.hypot(dx, dz) || 1, h = nah ? schiene(q.x, q.z, q.y, art, dz / l, -dx / l) : schiene(q.x, q.z, q.y, art), o = b.hoch[i];
        b.hoch[i] = Number.isNaN(o) || Math.abs(h - o) > 1.5 ? h : o + (h - o) * glatt; return { x: q.x, y: b.hoch[i], z: q.z, art };
      }), [v, h] = p, dx = v.x - h.x, dy = v.y - h.y, dz = v.z - h.z, l = Math.hypot(dx, dz) || 1, f = w.hinten / (w.vorn + w.hinten);
      car.x = h.x + dx * f; car.z = h.z + dz * f; car.heading = Math.atan2(dx, dz); car.speed = z.v; g.position.set(car.x, h.y + dy * f, car.z); g.rotation.y = car.heading; g.rotation.x = -Math.atan2(dy, l);
      g.visible = m > 0 && m < k.lang && (mit || !(v.art & h.art & Gleis.tunnel)); if (!g.visible) continue;
      const d = Math.hypot(car.x - cx, car.z - cz), fern = d > (b.fern ? FERN - HYST : FERN);
      if (fern !== b.fern) { b.fern = fern; b.lack.geometry = fern ? b.satz.fern : b.satz.lack; b.lack.castShadow = !fern; b.innen.visible = b.glas.visible = !fern; }
      const auf = z.tueren > 0 && !fern, seite = z.halt < k.halte.length && k.halte[z.halt].rechts ? 0 : 2; b.zu.visible = !auf && !fern;
      b.blatt.forEach((q, i) => { q.visible = auf; if (!auf) return; const offen = i >= seite && i < seite + 2 ? z.tueren : 0; q.position.set((i < 2 ? -1 : 1) * 0.075 * Math.min(1, offen * 3), 0, (i % 2 ? 1 : -1) * w.halb * 0.96 * offen); });
    }
  }
  dispose() { this.group.removeFromParent(); }
}
/** Ein Netz je Material, nur zum Vorbereiten der Shader. */
export function bahnMuster(): THREE.Group { const g = new THREE.Group(), b = paint(new THREE.BoxGeometry(0.01, 0.01, 0.01), 0xffffff); for (const m of [lackMat, lichtMat, glasMat, innenMat]) { const q = new THREE.Mesh(b, m); q.castShadow = m === lackMat; g.add(q); } return g; }
export const leeresNetz = leer;
