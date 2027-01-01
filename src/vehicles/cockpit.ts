/**
 * Fahrerplatz des eigenen Wagens in der Ego-Ansicht (nachgeladen): Armaturenbrett, Türen, Sitze und Lenkrad je Fahrzeugtyp aus
 * `scripts/blender/cockpits.py`, dazu live gemalte Instrumente, Bildschirm mit Karte und die Hände am Lenkrad.
 * Das einfache Innenleben des Wagens blendet die Kamera so lange aus: Seine Netze bekommen gefilterte Kopien ohne alles, was in der Kabine liegt,
 * und die Lackflächen, die ins Wageninnere zeigen (Säulen, Dachrahmen), werden Verkleidung.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carModel, loadModels } from './carData';
import { cockpitMat } from '../render/cockpitMat';
import { maleInstrumente, maleSchirm, type AnzeigeStand } from './cockpitAnzeige';
import { cockpitTyp, leseLage, passung, blickNeigung, radDrehung, type CockpitTyp, type Kabine, type Lage, type Passung } from './cockpitPlan';
import type { Vehicle } from './vehicle';

const dateien = import.meta.glob<string>('./cockpit/*.bin', { query: '?url', import: 'default', eager: true });
const geladen = new Map<string, Promise<void>>();
const lade = (name: string) => { let p = geladen.get(name); if (!p) { p = loadModels(dateien[`./cockpit/${name}.bin`]); p.catch(() => geladen.delete(name)); geladen.set(name, p); } return p; };

const LINING = 0x3a3c42;
/** Oberflächenarten in der Reihenfolge, die der Shader kennt (`render/cockpitMat.ts`). */
export const ARTEN = 'kgslchwbte';
const BEZUG = [0x3a3f48, 0x2f3338, 0x4a4038, 0x39424f, 0x55524a, 0x2b2d33, 0x4b3a34];

/** Teile eines Modells zu einem Netz mit Farbe und Oberflächenart je Ecke zusammenfassen. */
export function baue(name: string, farben: Record<string, number>): THREE.BufferGeometry {
  const c = new THREE.Color();
  const teile = carModel(name)!.parts.map((p) => {
    const mat = String(p.mat), [zahl, kuerzel] = mat.split('/'), eigen = farben[mat];
    const art = eigen === undefined ? kuerzel : mat === 'paint' ? 'h' : mat === 'haut' ? 'g' : 's';
    c.setHex(eigen ?? Number(zahl));
    const n = p.g.attributes.position.count, g = new THREE.BufferGeometry(), rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute('position', p.g.attributes.position); g.setAttribute('normal', p.g.attributes.normal);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.setAttribute('aArt', new THREE.BufferAttribute(new Float32Array(n).fill(Math.max(0, ARTEN.indexOf(art ?? 'k'))), 1));
    return g;
  });
  return mergeGeometries(teile)!;
}

/** Kabine des Wagens aus Verkleidung und Scheiben seiner Karosserie; `null` ohne Scheiben oder Sitz. */
export function messeKabine(v: Pick<Vehicle, 'spec' | 'seat' | 'group'>): Kabine | null {
  const { spec, seat } = v;
  if (!seat) return null;
  if (spec.kind === 'bus') return { hw: spec.width / 2 - 0.08, belt: seat.y + 0.7 * seat.s - 0.72, zw: Math.max(seat.z + 1.2, grenzen(v, 'glass').max.z - 0.05), dach: seat.y + 2, boden: seat.y - 0.61, sitz: seat };
  const glas = grenzen(v, 'glass'), futter = grenzen(v, LINING);
  if (glas.isEmpty()) return null;
  if (futter.isEmpty()) return { hw: glas.max.x - 0.06, belt: glas.min.y, zw: glas.max.z - 0.1, dach: glas.max.y, boden: seat.y - 0.16, sitz: seat };
  return { hw: futter.max.x, belt: Math.max(glas.min.y, seat.y + 0.04), zw: futter.max.z, dach: spec.style === 'cabrio' ? seat.y + 1.2 : Math.max(futter.max.y, glas.max.y), boden: futter.min.y, sitz: seat };
}
function grenzen(v: Pick<Vehicle, 'spec' | 'group'>, mat: string | number) {
  const box = new THREE.Box3(), m = carModel(v.spec.name);
  if (m) for (const p of m.parts) if (p.mat === mat) { p.g.computeBoundingBox(); box.union(p.g.boundingBox!); }
  if (box.isEmpty() && mat === 'glass') for (const o of v.group.children) if (o instanceof THREE.Mesh && (o.material as THREE.Material).transparent && !o.userData.cockpit) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox!); }
  return box;
}

/**
 * Dreiecke eines Wagennetzes sortieren: `bleibt` wird weiter gezeichnet, `himmel` sind Lackflächen, die ins Innere zeigen.
 * Was in der Kabine liegt (altes Brett, Lenkrad, Vordersitze), kommt in keine der beiden Listen.
 */
export function sortiere(pos: ArrayLike<number>, index: ArrayLike<number> | null, lack: boolean, k: Kabine, auge: { x: number; y: number; z: number }) {
  const bleibt: number[] = [], himmel: number[] = [], schale: number[] = [], n = index ? index.length : pos.length / 3;
  const hinten = k.sitz.z - 0.62, vorn = k.zw + 0.07;
  for (let i = 0; i < n; i += 3) {
    const a = index ? index[i] : i, b = index ? index[i + 1] : i + 1, c = index ? index[i + 2] : i + 2;
    const x0 = pos[a * 3], y0 = pos[a * 3 + 1], z0 = pos[a * 3 + 2], x1 = pos[b * 3], y1 = pos[b * 3 + 1], z1 = pos[b * 3 + 2], x2 = pos[c * 3], y2 = pos[c * 3 + 1], z2 = pos[c * 3 + 2];
    const xm = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(x2)), ymin = Math.min(y0, y1, y2), ymax = Math.max(y0, y1, y2), zmin = Math.min(z0, z1, z2), zmax = Math.max(z0, z1, z2);
    if (lack) {
      // Säulen und Dachrahmen: Fläche oberhalb der Brüstung, deren Außenseite zum Auge zeigt
      const xi = Math.min(Math.abs(x0), Math.abs(x1), Math.abs(x2)), hoch = ymin > k.belt + 0.01, saeule = ymax > k.belt && ymin > k.belt - 0.16 && xi > k.hw * 0.78;
      if ((hoch || saeule) && zmax < k.zw + 0.3 && zmin > hinten - 1.2) {
        const nx = (y1 - y0) * (z2 - z0) - (z1 - z0) * (y2 - y0), ny = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0), nz = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
        const innen = nx * (auge.x - x0) + ny * (auge.y - y0) + nz * (auge.z - z0) > 0;
        if (innen && xm < k.hw + 0.12) { himmel.push(a, b, c); continue; }
        if (!innen && hoch && k.belt > 1) schale.push(a, c, b); // Transporter und Lkw haben innen kein Blech: Außenhaut von hinten
      }
      bleibt.push(a, b, c);
      continue;
    }
    const drin = xm < k.hw + 0.015 && zmin > hinten && zmax < vorn && ymin > k.boden - 0.05;
    const unten = ymax < k.belt + 0.05, lehne = ymax < k.belt + 0.62 && zmax < k.sitz.z + 0.12 && xm < k.hw - 0.05 && k.dach - ymax > 0.05;
    const rad = ymax < k.belt + (k.belt > 1.2 ? 0.5 : 0.3) && zmin > auge.z + 0.2 && zmax < k.zw - (k.belt > 1.2 ? 0 : 0.2) && xm < k.hw - 0.08;
    if (drin && ymin > k.dach - 0.13 && zmax < k.zw - 0.25) { himmel.push(a, b, c); continue; } // Dachhimmel und Sonnenblenden
    const motor = k.belt < 1.25 && zmin > k.zw && zmax < k.zw + 1.7 && ymax < k.belt + 0.03 && xm < k.hw; // unter der Haube, vom Fahrersitz aus sonst durch die Rückseite des Blechs zu sehen
    if (!(drin && (unten || lehne || rad)) && !motor) bleibt.push(a, b, c);
  }
  return { bleibt, himmel, schale };
}

/**
 * Innenschale der Seitenwände ohne die Fenster: Die Scheiben liegen als Flicken auf dem Blech, von innen müssen dort Löcher sein.
 * Dreiecke an den Seiten werden fein geteilt und fallen weg, wenn ihre Mitte hinter einer Scheibe liegt.
 */
export function ohneFenster(haut: readonly number[], fenster: readonly number[][], fein = 0.07): number[][] {
  const out: number[][] = [];
  const offen = (y: number, z: number, s: number) => fenster.some(([ay, az, by, bz, cy, cz, seite]) => {
    if (seite !== s) return false;
    const d1 = (y - by) * (az - bz) - (ay - by) * (z - bz), d2 = (y - cy) * (bz - cz) - (by - cy) * (z - cz), d3 = (y - ay) * (cz - az) - (cy - ay) * (z - az);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  });
  const teile = (t: number[], tiefe: number) => {
    const s = Math.sign(t[0] + t[3] + t[6]), seitlich = Math.abs(t[0] - t[3]) + Math.abs(t[0] - t[6]) < 0.5 * (Math.abs(t[1] - t[4]) + Math.abs(t[1] - t[7]) + Math.abs(t[2] - t[5]) + Math.abs(t[2] - t[8]));
    if (!seitlich || !fenster.length) { out.push(t); return; }
    const kanten = [0, 3, 6].map((i) => { const j = (i + 3) % 9; return Math.hypot(t[i] - t[j], t[i + 1] - t[j + 1], t[i + 2] - t[j + 2]); }), lang = Math.max(...kanten);
    if (lang > fein && tiefe < 14) { // längste Kante halbieren
      const i = kanten.indexOf(lang) * 3, j = (i + 3) % 9, k = (i + 6) % 9, m = [0, 1, 2].map((q) => (t[i + q] + t[j + q]) / 2), P = (q: number) => t.slice(q, q + 3);
      teile([...P(i), ...m, ...P(k)], tiefe + 1); teile([...m, ...P(j), ...P(k)], tiefe + 1);
      return;
    }
    if (!offen((t[1] + t[4] + t[7]) / 3, (t[2] + t[5] + t[8]) / 3, s)) out.push(t);
  };
  for (let i = 0; i < haut.length; i += 9) teile(haut.slice(i, i + 9), 0);
  return out;
}

export interface CockpitUmfeld {
  /** Ego-Ansicht am Steuer aktiv? */ ego: boolean;
  wagen: Vehicle | null;
  ich: { shirt: number; skin: number };
  stand(v: Vehicle): AnzeigeStand;
  karte: HTMLCanvasElement;
  nacht: number;
  /** Übersetzt die Shader, bevor das Netz sichtbar wird. */ warm(o: THREE.Object3D): Promise<unknown>;
  /** Eigene Sitzfigur (`carDetail.ts`) aus- und einblenden. */ figur(zeigen: boolean): void;
}

/** Leinwand als Textur auf einem Rechteck. */
function flaeche(b: number, h: number, px: number) {
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round((px * h) / b);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(b, h), new THREE.MeshBasicMaterial({ map: t, fog: false }));
  return { c, t, m, ctx: c.getContext('2d')! };
}
type Flaeche = ReturnType<typeof flaeche>;

const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), VORN = new THREE.Vector3(0, 0, 1);

/** Ein eingebauter Fahrerplatz: hängt an `v.group` und räumt mit `raeume` alles wieder auf. */
export class Fahrerplatz {
  readonly wurzel = new THREE.Group();
  readonly passung: Passung;
  private readonly lage: Lage;
  private readonly rad = new THREE.Group();
  private readonly arme: { hand: THREE.Object3D; unter: THREE.Mesh; ober: THREE.Mesh; seite: 1 | -1 }[] = [];
  private readonly instrumente: Flaeche; private readonly schirm: Flaeche | null = null;
  private readonly eigene: THREE.BufferGeometry[] = [];
  private readonly kopien = new Map<THREE.Mesh, { quelle: THREE.BufferGeometry; kopie: THREE.Mesh; himmel: THREE.Mesh | null }>();
  private tAnzeige = 0; private tSchirm = 0.05;
  readonly schluessel: string;

  constructor(readonly v: Vehicle, readonly typ: CockpitTyp, private readonly k: Kabine, ich: { shirt: number; skin: number }) {
    const l = this.lage = leseLage(carModel(`Cockpit-${typ}`)!.racks!), p = this.passung = passung(l, k), mat = cockpitMat();
    this.schluessel = `${v.paint}|${ich.shirt}|${ich.skin}`;
    this.wurzel.userData.cockpit = true;
    const netz = (g: THREE.BufferGeometry, an: THREE.Object3D) => { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.ownGeo = m.userData.cockpit = true; m.frustumCulled = false; this.eigene.push(g); an.add(m); return m; };
    const farben = { paint: v.paint, bezug: BEZUG[v.tag % BEZUG.length], haut: ich.skin, hemd: ich.shirt, hose: 0x2a3348 };
    const innen = new THREE.Group();
    innen.position.set(0, p.y, p.z); innen.scale.set(p.sx, p.sy, p.sz);
    netz(baue(`Cockpit-${typ}`, farben), innen);
    const lege = (f: Flaeche, a: { x: number; y: number; z: number; kipp: number; dreh?: number }) => {
      f.m.position.set(a.x, a.y, a.z); f.m.rotation.set(a.kipp, a.dreh ?? 0, 0, 'YXZ'); f.m.rotateY(Math.PI); // Ebene blickt zum Fahrer (-z)
      f.m.userData.ownGeo = f.m.userData.cockpit = true; innen.add(f.m);
    };
    lege(this.instrumente = flaeche(l.anzeige.w, l.anzeige.h, 768), l.anzeige);
    if (l.schirm) lege(this.schirm = flaeche(l.schirm.w, l.schirm.h, l.schirm.h > l.schirm.w ? 320 : 420), l.schirm);
    // Lenkrad: ungestreckt, damit es rund bleibt
    const nabe = this.ort(l.rad);
    const saeule = new THREE.Group();
    saeule.position.copy(nabe); saeule.rotation.x = l.rad.kipp; saeule.add(this.rad);
    netz(baue(`Lenkrad-${typ}`, farben), this.rad);
    const fahrer = new THREE.Group();
    for (const seite of [1, -1] as const) {
      const hand = netz(baue(seite > 0 ? 'Fahrer-Hand-links' : 'Fahrer-Hand-rechts', farben), this.rad), w = l.rad.kipp > 0.7 ? 0.05 : 0.2;
      hand.position.set(Math.cos(w) * l.rad.r * seite, Math.sin(w) * l.rad.r, 0); hand.rotation.z = seite > 0 ? w : Math.PI - w;
      const unter = netz(baue('Fahrer-Arm', farben), fahrer);
      const og = new THREE.CapsuleGeometry(0.052, 1, 4, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5).toNonIndexed(); og.deleteAttribute('uv');
      const n = og.attributes.position.count, c = new THREE.Color(ich.shirt), rgb = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
      og.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); og.setAttribute('aArt', new THREE.BufferAttribute(new Float32Array(n).fill(ARTEN.indexOf('s')), 1));
      this.arme.push({ hand, unter, ober: netz(og, fahrer), seite });
    }
    const beine = netz(baue('Fahrer-Beine', farben), fahrer), hueft = this.ort({ x: l.dx, y: l.hip, z: 0.04 }), boden = this.ort({ x: l.dx, y: l.boden, z: 0 }).y;
    beine.position.copy(hueft); beine.rotation.x = Math.atan2(hueft.y - boden - 0.27, 0.8);
    if (k.belt < 1.25 && typ !== 'bus') { // Abdeckung zwischen Scheibenfuß und Haube, sonst sieht man in den Motorraum
      const g = new THREE.PlaneGeometry(k.hw * 1.96, 0.9).rotateX(-Math.PI / 2 + 0.1).translate(0, k.belt - 0.065, k.zw + 0.44).toNonIndexed(), n = g.attributes.position.count; g.deleteAttribute('uv');
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.006), 3)); g.setAttribute('aArt', new THREE.BufferAttribute(new Float32Array(n), 1));
      netz(g, this.wurzel);
    }
    this.wurzel.add(innen, saeule, fahrer);
    this.lenke(0);
  }

  /** Punkt des Entwurfs im Fahrzeugmaß. */
  private ort(a: { x: number; y: number; z: number }) { const p = this.passung; return new THREE.Vector3(a.x * p.sx, p.y + a.y * p.sy, p.z + a.z * p.sz); }

  einbauen() { this.v.group.add(this.wurzel); this.filtere(); }

  /** Kopien der Wagennetze ohne altes Innenleben; neu, sobald der Wagen seine Netze tauscht (Schaden, Entfernung). */
  private filtere() {
    const { v } = this, a = this.passung.auge;
    for (const m of v.group.children) {
      if (!(m instanceof THREE.Mesh) || m.userData.cockpit) continue;
      const lack = m.material === v.lackMat;
      if (!lack && m.material !== v.innenMat) continue;
      const alt = this.kopien.get(m), g = m.geometry as THREE.BufferGeometry;
      if (alt) { alt.kopie.visible = m.visible; if (alt.himmel) alt.himmel.visible = m.visible; if (alt.quelle === g) continue; this.loese(m); }
      const { bleibt, himmel, schale } = sortiere(g.attributes.position.array, g.index?.array ?? null, lack, this.k, a);
      const teil = (idx: number[]) => { const t = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) t.setAttribute(n, at); t.setIndex(idx); return t; };
      const kopie = new THREE.Mesh(teil(bleibt), m.material);
      kopie.castShadow = m.castShadow; kopie.receiveShadow = m.receiveShadow; kopie.position.copy(m.position); kopie.quaternion.copy(m.quaternion); kopie.scale.copy(m.scale);
      kopie.userData.ownGeo = kopie.userData.cockpit = true;
      let innen: THREE.Mesh | null = null;
      if (himmel.length + schale.length) {
        const P = g.attributes.position, N = g.attributes.normal, punkte: number[] = [], normalen: number[] = [];
        for (const i of himmel) { punkte.push(P.getX(i), P.getY(i), P.getZ(i)); normalen.push(N.getX(i), N.getY(i), N.getZ(i)); }
        const haut: number[] = [];
        for (const i of schale) haut.push(P.getX(i) - N.getX(i) * 0.03, P.getY(i) - N.getY(i) * 0.03, P.getZ(i) - N.getZ(i) * 0.03);
        for (const t of ohneFenster(haut, this.fenster())) {
          const n = new THREE.Vector3(t[3] - t[0], t[4] - t[1], t[5] - t[2]).cross(new THREE.Vector3(t[6] - t[0], t[7] - t[1], t[8] - t[2])).normalize();
          punkte.push(...t); for (let q = 0; q < 3; q++) normalen.push(n.x, n.y, n.z);
        }
        const q = new THREE.BufferGeometry(), n = punkte.length / 3, rgb = new Float32Array(n * 3), c = new THREE.Color(this.typ === 'sport' || this.typ === 'muscle' || this.typ === 'leichenwagen' || this.typ === 'cabrio' ? 0x1c1d20 : 0x77756e);
        for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
        q.setAttribute('position', new THREE.Float32BufferAttribute(punkte, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(normalen, 3)); q.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
        q.setAttribute('aArt', new THREE.BufferAttribute(new Float32Array(n).fill(ARTEN.indexOf('s')), 1));
        innen = new THREE.Mesh(q, cockpitMat()); innen.castShadow = false; innen.receiveShadow = true; innen.userData.ownGeo = innen.userData.cockpit = true;
      }
      m.layers.disable(0); // nicht `visible`: das schaltet der Wagen selbst
      this.kopien.set(m, { quelle: g, kopie, himmel: innen });
      this.wurzel.add(kopie); if (innen) this.wurzel.add(innen);
    }
  }
  /** Seitenscheiben des Wagens als Dreiecke in der Ebene y, z (je sechs Zahlen, dazu die Seite). */
  private fenster() {
    const out: number[][] = [];
    for (const o of this.v.group.children) {
      if (!(o instanceof THREE.Mesh) || o.userData.cockpit || !(o.material as THREE.Material).transparent) continue;
      const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count;
      for (let i = 0; i < n; i += 3) {
        const [a, b, c] = [0, 1, 2].map((q) => (I ? I.getX(i + q) : i + q)), x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3;
        if (Math.abs(x) > this.k.hw * 0.8) out.push([P.getY(a), P.getZ(a), P.getY(b), P.getZ(b), P.getY(c), P.getZ(c), Math.sign(x)]);
      }
    }
    return out;
  }
  private loese(m: THREE.Mesh) {
    const alt = this.kopien.get(m);
    if (!alt) return;
    m.layers.enable(0);
    for (const o of [alt.kopie, alt.himmel]) if (o) {
      this.wurzel.remove(o);
      if (o === alt.kopie) for (const n of Object.keys(o.geometry.attributes)) o.geometry.deleteAttribute(n); // die Punkte gehören dem Wagen: nur die eigene Auswahl freigeben
      o.geometry.dispose();
    }
    this.kopien.delete(m);
  }

  /** Lenkrad drehen, Unterarme vom Handgelenk zum Ellbogen legen. */
  private lenke(w: number) {
    this.rad.rotation.z = w;
    this.wurzel.updateMatrixWorld(true);
    const { lage: l } = this, bus = this.typ === 'bus';
    for (const a of this.arme) {
      V.set(0.079, -0.008 * a.seite, -0.076); a.hand.localToWorld(V); this.wurzel.worldToLocal(V);
      const mitte = this.ort({ x: l.dx, y: 0, z: 0 }), auge = this.passung.auge.y;
      W.set(mitte.x + a.seite * (0.3 + 0.02 * Math.sin(w)), auge - (bus ? 0.52 : 0.47), this.passung.z + 0.1 + 0.05 * a.seite * Math.sin(w));
      const lang = V.distanceTo(W);
      a.unter.position.copy(V); a.unter.scale.set(1, 1, lang); a.unter.quaternion.copy(Q.setFromUnitVectors(VORN, V.clone().sub(W).negate().normalize()));
      const s = new THREE.Vector3(mitte.x + a.seite * 0.2, auge - 0.26, this.passung.z - 0.13), d = s.clone().sub(W);
      a.ober.position.copy(W); a.ober.scale.set(1, 1, d.length()); a.ober.quaternion.setFromUnitVectors(VORN, d.normalize());
    }
  }

  update(dt: number, stand: AnzeigeStand, karte: HTMLCanvasElement, nacht: number) {
    this.filtere();
    const ziel = radDrehung(this.v.steer, this.typ === 'bus' || this.lage.hw > 1), jetzt = this.rad.rotation.z;
    if (Math.abs(ziel - jetzt) > 1e-4) this.lenke(jetzt + (ziel - jetzt) * Math.min(1, dt * 14));
    const hell = 0.85 - 0.3 * nacht;
    this.tAnzeige -= dt; this.tSchirm -= dt;
    if (this.tAnzeige <= 0) { this.tAnzeige = 1 / 20; const f = this.instrumente; maleInstrumente(f.ctx, f.c.width, f.c.height, this.typ, stand, this.v.tag); f.t.needsUpdate = true; }
    if (this.schirm && this.tSchirm <= 0) { this.tSchirm = 1 / 10; const f = this.schirm; maleSchirm(f.ctx, f.c.width, f.c.height, this.typ, stand, karte); f.t.needsUpdate = true; }
    for (const f of [this.instrumente, this.schirm]) if (f) (f.m.material as THREE.MeshBasicMaterial).color.setScalar(hell);
  }

  raeume() {
    for (const m of [...this.kopien.keys()]) this.loese(m);
    this.wurzel.removeFromParent();
    for (const g of this.eigene) g.dispose();
    for (const f of [this.instrumente, this.schirm]) if (f) { f.t.dispose(); f.m.geometry.dispose(); (f.m.material as THREE.Material).dispose(); }
  }
}

/** Hält den Fahrerplatz des eigenen Wagens in der Ego-Ansicht aktuell; außerhalb davon ist nichts davon in der Szene. */
export function createCockpit() {
  let da: Fahrerplatz | null = null, wartet: Vehicle | null = null;
  const aus = (env: CockpitUmfeld) => { if (!da) return; da.v.augen = null; da.raeume(); da = null; env.figur(true); };
  const ohne = new WeakSet<Vehicle>();
  async function baueEin(v: Vehicle, env: CockpitUmfeld) {
    wartet = v;
    try {
      const k = messeKabine(v), typ = k && cockpitTyp(v.spec, k);
      if (!k || !typ) { ohne.add(v); return; }
      await Promise.all([lade(typ), lade('fahrer')]);
      if (env.wagen !== v || !env.ego) return;
      const neu = new Fahrerplatz(v, typ, k, env.ich);
      await env.warm(neu.wurzel);
      if (env.wagen !== v || !env.ego || v.wrecked) { neu.raeume(); return; }
      aus(env);
      da = neu; da.einbauen(); env.figur(false);
      v.augen = { ...da.passung.auge, nick: blickNeigung(typ) };
    } finally { wartet = null; }
  }
  return {
    get platz() { return da; },
    update(dt: number, env: CockpitUmfeld) {
      const v = env.ego && env.wagen && !env.wagen.wrecked ? env.wagen : null;
      if (da && (da.v !== v || da.schluessel !== `${v.paint}|${env.ich.shirt}|${env.ich.skin}`)) aus(env);
      if (v && !da && !wartet && !ohne.has(v)) void baueEin(v, env).catch(() => { ohne.add(v); });
      if (da) da.update(dt, env.stand(da.v), env.karte, env.nacht);
    },
  };
}
export type CockpitSteuerung = ReturnType<typeof createCockpit>;
