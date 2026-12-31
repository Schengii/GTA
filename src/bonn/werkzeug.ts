/**
 * Werkzeug, Haltungen und Bagger der Bonner Stadtdienste (nachgeladen mit `werktag.ts`): Modelle und Abläufe aus `werktag.bin` (`scripts/blender/bonn_werktag.py`).
 * Ein Ablauf bewegt Werkzeug und Oberkörper, die Arme folgen: `greife` rechnet Schulter und Ellbogen so, dass die Hand am Griff liegt.
 */
import * as THREE from 'three';
import { LOOKS } from '../npc/driverLook';
import { type Human, type HumanOpts, createHuman, uniformTraits } from '../npc/human';
import { BODY } from '../npc/humanBody';
import { ownRandom } from '../ownRandom';
import { type Geo, merge, paint } from '../render/vcGeo';
import { type Clip, ablauf } from '../traffic/towModels';
import { carModel } from '../vehicles/carData';
import { lackMat } from './bahnModell';

/** Leuchten (Warnleuchten, Rundumlicht): eigene Farbe je Instanz, ohne Beleuchtung. */
export const blitzMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), rundumMat = new THREE.MeshBasicMaterial({ color: 0xffa21a });
/** Boden, Erde und Asphalt: matt, sonst spiegelte sich der Himmel darin. */
export const mattMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const MATT = new Set(['WT-graben', 'WT-aushub', 'WT-deckschicht', 'WT-loeffel-erde', 'WT-klumpen']);
const FARBE: Record<string, number> = { licht: 0xf4f1e2, ruecklicht: 0x9a1512, rundum: 0xd97a10, blitz: 0xffffff };
const formen = new Map<string, Geo>();
/** Ein Modell als eine Form mit Farben je Ecke. */
export function form(name: string): Geo { let g = formen.get(name); if (!g) formen.set(name, (g = merge(carModel(name)!.parts.map(({ g: q, mat }) => paint(q.clone(), typeof mat === 'number' ? mat : FARBE[mat] ?? 0x8f969c))))); return g; }
export function stueck(name: string, schatten = true): THREE.Mesh { const m = new THREE.Mesh(form(name), MATT.has(name) ? mattMat : lackMat); m.castShadow = schatten; m.receiveShadow = true; return m; }
export const werkClip = (name: string): Clip => ablauf('Werktag-Ablauf', name);

/** Griffpunkte im Raum des Werkzeugs: zuerst die linke Hand (+x, die Figuren sind innen gespiegelt), dann die rechte; fehlt ein Punkt, hält nur eine Hand. */
export const GRIFFE: Record<string, readonly [readonly [number, number, number] | null, (readonly [number, number, number])?]> = {
  'WT-schaufel': [[0, 1.3, 0], [0, 1.0, 0]], 'WT-besen': [[0, 1.34, 0], [0, 1.1, 0]], 'WT-rechen': [[0, 1.8, 0], [0, 1.54, 0]], 'WT-hammer': [[0.22, 1.03, 0], [-0.22, 1.03, 0]],
  'WT-ruettelplatte': [[0.18, 0.98, -0.97], [-0.18, 0.98, -0.97]], 'WT-laubblaeser': [null, [0, 0.98, 0.12]], 'WT-fahne': [[0, 0.08, 0]],
};
const U = BODY.upperArm, F = BODY.foreArm + 0.05, ziel = new THREE.Vector3(), a0 = new THREE.Vector3(), p0 = new THREE.Vector3(), a1 = new THREE.Vector3(), p1 = new THREE.Vector3(), c0 = new THREE.Vector3(), c1 = new THREE.Vector3(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), qa = new THREE.Quaternion();
/** Legt die Hand an den Punkt `p` (Welt); liegt er zu weit weg, streckt sich der Arm dorthin. Nach `animate` aufrufen. */
export function greife(h: Human, seite: 'L' | 'R', p: THREE.Vector3) {
  const arm = h.group.getObjectByName(`arm${seite}`)!, ell = h.group.getObjectByName(`elbow${seite}`)!, rumpf = arm.parent!, s = seite === 'R' ? 1 : -1;
  rumpf.updateWorldMatrix(true, false); rumpf.worldToLocal(ziel.copy(p)).sub(arm.position); const d = Math.min(U + F - 0.004, Math.max(0.1, ziel.length()));
  const e = Math.acos(Math.max(-1, Math.min(1, (U * U + F * F - d * d) / (2 * U * F)))) - Math.PI; // Beuge im Ellbogen, 0 = gestreckt
  a0.set(0, -U - F * Math.cos(e), -F * Math.sin(e)).normalize(); p0.set(0, -1, 0); p0.addScaledVector(a0, -p0.dot(a0)); if (p0.lengthSq() < 1e-6) p0.set(0, 0, -1); p0.normalize();
  a1.copy(ziel).normalize(); p1.set(s * 0.55, -0.6, -0.7); p1.addScaledVector(a1, -p1.dot(a1)).normalize();
  m0.makeBasis(a0, p0, c0.crossVectors(a0, p0)); m1.makeBasis(a1, p1, c1.crossVectors(a1, p1)); m1.multiply(m0.transpose()); arm.rotation.setFromQuaternion(qa.setFromRotationMatrix(m1), arm.rotation.order); ell.rotation.set(e, 0, 0);
}

export type Tracht = Partial<HumanOpts>;
/** Fahrer auf dem Sitz der Walze (Kind der Walze `g`, die schon an ihrem Platz steht), Hände am Lenkrad. */
export function walzenfahrer(g: THREE.Object3D, saat: number): Human {
  const h = ownRandom(() => createHuman({ ...LOOKS.works, ...uniformTraits(saat), hair: 0xf2efe6, hairStyle: 3 })); h.group.position.set(0, 1.0, -0.55); g.add(h.group); h.sit(1); h.animate(0, 0.02); g.updateMatrixWorld(true);
  for (const [s, x] of [['L', 0.17], ['R', -0.17]] as const) greife(h, s, g.localToWorld(griff.set(x, 1.78, 0))); return h;
}
const griff = new THREE.Vector3();
/** Ein Arbeiter mit Werkzeug: Standpunkt, Blick und Ablauf setzt die Baustelle. */
export class Arbeiter {
  readonly h: Human; readonly werk: THREE.Object3D; readonly meissel: THREE.Mesh | null = null; private klumpen: THREE.Mesh | null = null;
  x = 0; z = 0; y = 0; ry = 0; t: number; tempo = 0; /** läuft weg */ flucht: { x: number; z: number; rest: number } | null = null; private c: Clip; private far = false;
  constructor(private scene: THREE.Object3D, readonly name: string, readonly tut: string, saat: number, tracht: Tracht = {}) {
    this.h = ownRandom(() => createHuman({ ...LOOKS.works, ...uniformTraits(saat), hair: 0xf2efe6, hairStyle: 3, ...tracht })); this.c = werkClip(tut); this.t = (saat * 7.31) % this.c.dur; this.werk = new THREE.Group(); this.werk.rotation.order = 'YXZ'; this.werk.add(stueck(name));
    if (name === 'WT-hammer') this.werk.add((this.meissel = stueck('WT-meissel'))); if (name === 'WT-schaufel') { this.klumpen = stueck('WT-klumpen'); this.werk.add(this.klumpen); }
    if (name === 'WT-laubblaeser') this.h.group.getObjectByName('spine')!.add(Object.assign(stueck('WT-blaeserruecken'), { name: 'ruecken' })), this.h.group.getObjectByName('ruecken')!.position.set(0, 0.26, 0);
    this.h.group.add(this.werk); scene.add(this.h.group);
  }
  stell(x: number, y: number, z: number, ry: number) { this.x = x; this.y = y; this.z = z; this.ry = ry; const g = this.h.group; g.position.set(x, y, z); g.rotation.y = ry; }
  /** Spitze des Werkzeugs in der Welt. */
  spitze(out: THREE.Vector3) { this.werk.updateWorldMatrix(true, false); return out.setFromMatrixPosition(this.werk.matrixWorld); }
  /** @param uhr Spielzeit für das Zittern, `d` Abstand zum Spieler */
  update(dt: number, uhr: number, d: number) {
    const far = d > 24; if (far !== this.far) { this.far = far; this.h.setFar(far); } const { h, c, werk } = this;
    if (this.flucht) { werk.visible = false; h.crouch(0); h.animate(4.4, dt); return; }
    const t = (this.t += dt), k = (n: string) => c.at(n, t), zitt = c.has('zittern') ? k('zittern') * Math.sin(uhr * 150) * 0.007 : 0; h.crouch(k('down')); h.animate(this.tempo, dt);
    const sp = h.group.getObjectByName('spine')!; sp.rotation.x = k('lean') + zitt; sp.rotation.y = k('twist'); const kopf = h.group.getObjectByName('head')!; kopf.rotation.x = Math.max(-0.2, 0.3 - k('lean') * 0.5);
    werk.visible = true; werk.position.set(k('x'), k('y') + zitt, k('z')); werk.rotation.set(k('kipp'), k('dreh'), c.has('roll') ? k('roll') : 0); if (c.has('wende')) werk.rotateY(k('wende')); if (this.meissel) this.meissel.position.y = zitt ? Math.abs(Math.sin(uhr * 95)) * 0.05 : 0; if (this.klumpen) { const l = k('last'); this.klumpen.visible = l > 0.05; this.klumpen.scale.setScalar(Math.max(0.05, l)); }
    if (d > 60) return; werk.updateWorldMatrix(true, false); const g = GRIFFE[this.name]; if (g[0]) greife(h, 'L', werk.localToWorld(griff.set(...g[0]))); if (g[1]) greife(h, 'R', werk.localToWorld(griff.set(...g[1])));
  }
  weg() { this.scene.remove(this.h.group); }
}

/** Fuß des Auslegers (Höhe, vor dem Drehkranz), Längen von Ausleger und Stiel, Höhe des Drehkranzes; dieselben Zahlen wie im Blender-Skript. */
export const ARM = { hoch: 1.72, vor: 0.62, l1: 3.25, l2: 1.75, kranz: 1.08 } as const;
const nullp = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3();
/** Mobilbagger: Gelenke nach dem Ablauf `bagger-graben`, Zylinder strecken sich zwischen ihren Bolzen. */
export class Bagger {
  readonly group = new THREE.Group(); readonly oben = new THREE.Group(); readonly loeffel = new THREE.Group(); private ausleger = new THREE.Group(); private stiel = new THREE.Group(); private erde = stueck('WT-loeffel-erde', false); private rundum: THREE.Mesh; private c = werkClip('bagger-graben'); t: number; last = 0;
  private zyl: { rohr: THREE.Mesh; stange: THREE.Mesh; a: THREE.Object3D; pa: THREE.Vector3; b: THREE.Object3D; pb: THREE.Vector3 }[] = [];
  constructor(start: number) {
    this.t = start; const { group, oben, ausleger, stiel, loeffel } = this; group.name = 'Bagger'; group.add(stueck('WT-bagger-unten'), oben); oben.position.y = ARM.kranz; oben.add(stueck('WT-bagger-oben'), ausleger); ausleger.position.set(0, ARM.hoch - ARM.kranz, ARM.vor); ausleger.add(stueck('WT-ausleger'), stiel); stiel.position.z = ARM.l1; stiel.add(stueck('WT-stiel'), loeffel); loeffel.position.z = ARM.l2; loeffel.add(stueck('WT-loeffel'), this.erde);
    this.rundum = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 6), rundumMat); this.rundum.position.set(-0.66, 2.1, -0.45); this.rundum.scale.y = 1.4; oben.add(this.rundum);
    for (const [a, p, b, q] of [[oben, [0.2, 0.42, 1.0], ausleger, [0.2, 0.42, 1.4]], [oben, [-0.2, 0.42, 1.0], ausleger, [-0.2, 0.42, 1.4]], [ausleger, [0, 0.8, 1.55], stiel, [0, 0.24, -0.52]]] as const) { const rohr = stueck('WT-zylinder', false), stange = stueck('WT-kolben', false); oben.add(rohr, stange); this.zyl.push({ rohr, stange, a, pa: new THREE.Vector3(...p), b, pb: new THREE.Vector3(...q) }); }
    this.zeige();
  }
  private zeige() {
    const { c, t } = this, r = c.at('ruck', t); this.oben.rotation.y = c.at('dreh', t); this.ausleger.rotation.x = c.at('ausleger', t); this.stiel.rotation.x = c.at('stiel', t); this.loeffel.rotation.x = c.at('loeffel', t); this.last = c.at('last', t); this.erde.visible = this.last > 0.03; this.erde.scale.setScalar(Math.max(0.05, this.last));
    this.group.children[0].rotation.x = this.oben.rotation.x = Math.sin(t * 31) * 0.0035 * r; this.oben.updateWorldMatrix(true, true);
    for (const z of this.zyl) { this.oben.worldToLocal(z.a.localToWorld(pa.copy(z.pa))); this.oben.worldToLocal(z.b.localToWorld(pb.copy(z.pb))); const l = pa.distanceTo(pb); for (const [m, von, s] of [[z.rohr, pa, Math.min(0.75, l * 0.62)], [z.stange, pb, l * 0.6]] as const) { m.position.copy(von); qa.setFromUnitVectors(nullp.set(0, 0, 1), a1.copy(m === z.rohr ? pb : pa).sub(von).normalize()); m.quaternion.copy(qa); m.scale.set(1, 1, s); } }
  }
  /** `an`: arbeitet; sonst läuft der Ablauf bis zur Ruhelage weiter (Löffel am Boden) und bleibt dort stehen. */
  update(dt: number, an: boolean, uhr: number) { const vorher = this.last; this.rundum.visible = an && uhr % 0.7 < 0.4; const p = this.t % this.c.dur; if (an || p > 2.02 || p < 1.8) { this.t += dt; this.zeige(); } return vorher - this.last; }
}

/** Fliegende Krümel (Erde, Asphaltsplitter, Laub, Wasser): eine Instanzgruppe je Ort. */
export class Kruemel {
  readonly mesh: THREE.InstancedMesh; private teile: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; l: number; g: number; s: number; boden: number }[] = []; private i = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private f = new THREE.Color(); private saat = 1;
  constructor(private n: number, flach = false) { this.mesh = new THREE.InstancedMesh(flach ? form0.flach : form0.brocken, mattMat, n); this.mesh.frustumCulled = false; for (let i = 0; i < n; i++) { this.teile.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, l: 0, g: 9, s: 0, boden: 0 }); this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.mesh.setColorAt(i, this.f.setHex(0xffffff)); } }
  private z() { this.saat = (this.saat * 16807) % 2147483647; return this.saat / 2147483647; }
  wirf(x: number, y: number, z: number, vx: number, vy: number, vz: number, o: { farbe: number; streu?: number; g?: number; l?: number; s?: number; boden: number }) { const st = o.streu ?? 0.5, r = () => (this.z() - 0.5) * 2 * st, i = this.i++ % this.n; this.teile[i] = { x: x + r() * 0.15, y, z: z + r() * 0.15, vx: vx + r(), vy: vy + r() * 0.5, vz: vz + r(), t: 0, l: (o.l ?? 1) * (0.7 + 0.6 * this.z()), g: o.g ?? 9.8, s: (o.s ?? 1) * (0.6 + 0.8 * this.z()), boden: o.boden }; this.mesh.setColorAt(i, this.f.setHex(o.farbe)); this.mesh.instanceColor!.needsUpdate = true; }
  update(dt: number) {
    let da = false; this.teile.forEach((p, i) => { if (p.t >= p.l) { if (p.s) { p.s = 0; this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); da = true; } return; } da = true; p.t += dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; if (p.y < p.boden) { p.y = p.boden; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; } this.mesh.setMatrixAt(i, this.m.compose(this.v.set(p.x, p.y, p.z), this.q.setFromEuler(this.e.set(p.t * 5 + i, i, p.t * 4)), this.s.setScalar(p.s * Math.min(1, (p.l - p.t) * 5)))); }); if (da) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const form0 = { brocken: paint(new THREE.IcosahedronGeometry(0.05, 0), 0xffffff), flach: paint(new THREE.BoxGeometry(0.09, 0.008, 0.06), 0xffffff) };

/** Muster zum Vorbereiten der Shader. */
export function werkMuster(): THREE.Group { const g = new THREE.Group(), b = paint(new THREE.BoxGeometry(0.01, 0.01, 0.01), 0xffffff), a = new THREE.InstancedMesh(b, lackMat, 1), l = new THREE.InstancedMesh(b, blitzMat, 1), eins = new THREE.Matrix4(); const k = new THREE.InstancedMesh(b, mattMat, 1), o = new THREE.Mesh(b, mattMat); o.castShadow = o.receiveShadow = true; g.add(o); for (const m of [a, l, k]) { m.setMatrixAt(0, eins); m.setColorAt(0, new THREE.Color(1, 1, 1)); g.add(m); } const n = new THREE.InstancedMesh(b, lackMat, 1); n.setMatrixAt(0, eins); n.castShadow = n.receiveShadow = true; g.add(n, new THREE.Mesh(b, rundumMat)); return g; }
