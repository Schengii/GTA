import * as THREE from 'three';
import { coneGeometry, kitMaterial } from '../render/trafficKit';

/** Trümmerstück eines zerschlagenen Straßenmöbels: fliegt, dreht sich, prallt auf, verschwindet. */
export interface Piece { mesh: THREE.Object3D; vx: number; vy: number; vz: number; sx: number; sz: number; t: number; floor: number; /** Lebensdauer (s), sonst DEBRIS_LIFE */ life?: number; roll?: Roll }
/** Ganzes Möbelstück, das umkippt und rollt: Drehung `a` um die waagerechte Achse quer zur Fallrichtung (dx, dz), Tempo `w`, halbe Höhe und halbe Tiefe. */
export interface Roll { a: number; w: number; dx: number; dz: number; yaw: number; hh: number; hd: number; /** Ruhelage: am Fuß breiter als oben (Kegel) */ taper: number }

export const DEBRIS_LIFE = 2.2, PIECES_PER_PROP = 4;
/** Weggeschleuderter Leitkegel: bleibt so lange liegen (s). */
export const CONE_LIFE = 25;
/** Umgefahrenes Möbelstück (Mülleimer, Briefkasten, Bank …) bleibt so lange liegen (s). */
export const WHOLE_LIFE = 40;
/** Umgeknickter Mast (Laterne, Ampel): kippt in TOPPLE_TIME Sekunden um, bleibt liegen und verschwindet nach POLE_LIFE. */
export const TOPPLE_TIME = 0.8, POLE_LIFE = 8;
export interface FallingPole { pivot: THREE.Group; t: number; dx: number; dz: number; bounced: boolean; /** Bleibt liegen, bis der Bautrupp ihn aufrichtet: 0 = liegt, 1 = steht (sonst verschwindet er nach POLE_LIFE). */ lift: number; keep: boolean }
const GRAVITY = 16;
const dx0 = (p: FallingPole) => p.dx, dz0 = (p: FallingPole) => p.dz;
const AXIS = new THREE.Vector3();
const box = new THREE.BoxGeometry(1, 1, 1);
let coneGeo: THREE.BufferGeometry | null = null, coneMat: THREE.Material | null = null;
const mats = new Map<number, THREE.MeshLambertMaterial>();
const matOf = (c: number) => { let m = mats.get(c); if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); mats.set(c, m); } return m; };

/** Kleine Zerstörungsanimation: ein angefahrener Hydrant, Mülleimer oder Briefkasten zerfällt in Stücke, die wegfliegen. */
export class DebrisField {
  readonly pieces: Piece[] = [];
  readonly poles: FallingPole[] = [];
  constructor(private scene: THREE.Scene) {}

  /** Wirft Trümmer an (x, z) weg von der Stoßquelle (fx, fz); `speed` ist das Tempo des Fahrzeugs. */
  burst(x: number, z: number, h: number, color: number, fx: number, fz: number, speed: number, floor = 0.3, rnd: () => number = Math.random) {
    const away = Math.atan2(x - fx, z - fz);
    for (let i = 0; i < PIECES_PER_PROP; i++) {
      const s = 0.12 + rnd() * 0.18;
      const mesh = new THREE.Mesh(box, matOf(color));
      mesh.scale.set(s * 1.6, s, s * 1.6);
      mesh.position.set(x, floor + h * (0.2 + rnd() * 0.7), z);
      const a = away + (rnd() - 0.5) * 1.4, v = Math.min(14, 3 + speed * 0.5) * (0.6 + rnd() * 0.6);
      this.scene.add(mesh);
      this.pieces.push({ mesh, vx: Math.sin(a) * v, vy: 3 + rnd() * 4, vz: Math.cos(a) * v, sx: (rnd() - 0.5) * 12, sz: (rnd() - 0.5) * 12, t: 0, floor });
    }
  }

  /** Leitkegel fliegt als Ganzes vom Fahrzeug (fx, fz) weg, überschlägt sich und bleibt CONE_LIFE Sekunden liegen. */
  fling(x: number, z: number, h: number, fx: number, fz: number, speed: number, floor = 0.3, rnd: () => number = Math.random) {
    const mesh = new THREE.Mesh(coneGeo ??= coneGeometry(), coneMat ??= kitMaterial());
    mesh.scale.setScalar(h / 0.75);
    this.roll(mesh, x, z, h / 2, 0.12, 0.25, fx, fz, speed, 1, floor, CONE_LIFE, rnd);
  }

  /** Möbelstück als Ganzes (`Smashed.whole`, Ursprung am Fuß) umwerfen: Schweres kippt und rutscht, Leichtes überschlägt sich. */
  throwWhole(whole: THREE.Group, x: number, z: number, h: number, fx: number, fz: number, speed: number, floor = 0.3, rnd: () => number = Math.random) {
    const box3 = new THREE.Box3();
    for (const m of whole.children as THREE.InstancedMesh[]) { m.computeBoundingBox(); box3.union(m.boundingBox!); }
    const w = box3.max.x - box3.min.x, d = box3.max.z - box3.min.z, tall = box3.isEmpty() ? h : box3.max.y - box3.min.y;
    for (const m of whole.children) m.position.set(-(box3.min.x + box3.max.x) / 2, -box3.min.y, -(box3.min.z + box3.max.z) / 2); // Fuß in den Ursprung
    const cx = x + (box3.min.x + box3.max.x) / 2, cz = z + (box3.min.z + box3.max.z) / 2, along = Math.abs(x - fx) > Math.abs(z - fz) ? w : d;
    const light = Math.min(1, 0.45 / Math.max(0.1, w * d * tall)); // Volumen als Maß fürs Gewicht
    this.roll(whole, cx, cz, tall / 2, along / 2, 0, fx, fz, speed, 0.35 + 0.65 * light, floor, WHOLE_LIFE, rnd);
  }

  private roll(mesh: THREE.Object3D, x: number, z: number, hh: number, hd: number, taper: number, fx: number, fz: number, speed: number, light: number, floor: number, life: number, rnd: () => number) {
    const away = Math.atan2(x - fx, z - fz) + (rnd() - 0.5) * 0.8, v = Math.min(16, 2 + speed * 0.6) * (0.7 + rnd() * 0.5) * light, dx = Math.sin(away), dz = Math.cos(away);
    const hold = new THREE.Group();
    hold.add(mesh); hold.position.set(x, floor + hh, z);
    mesh.position.y = -hh;
    this.scene.add(hold);
    this.pieces.push({ mesh: hold, vx: dx * v, vy: (2.5 + rnd() * 3 + speed * 0.12) * light, vz: dz * v, sx: 0, sz: 0, t: 0, floor, life, roll: { a: 0, w: (3 + v / Math.max(0.3, hh)) * (0.6 + rnd() * 0.5), dx, dz, yaw: 0, hh, hd, taper } });
  }

  /**
   * Mast knickt vom Aufprall (fx, fz) weg um: Fuß bleibt stehen, der Mast kippt in Fallrichtung auf den Boden.
   * `model`: feine Modelle des Masts (`Smashed.model`), sonst ein schlichter Mast mit `head`: Leuchtenkopf (true) oder Schildtafel (Farbe, Breite, Höhe) an einem dünnen Mast.
   */
  topple(x: number, z: number, h: number, color: number, fx: number, fz: number, floor = 0.3, head: boolean | [number, number, number] = true, model?: { geo: THREE.BufferGeometry; mat: THREE.Material; ry: number }[], whole?: THREE.Group) {
    const len = Math.hypot(x - fx, z - fz) || 1, dx = (x - fx) / len, dz = (z - fz) / len;
    const pivot = new THREE.Group();
    pivot.position.set(x, floor, z);
    if (whole) pivot.add(whole); // Mast mit seinen Tafeln, wie er stand
    else if (model?.length) for (const part of model) { const m = new THREE.Mesh(part.geo, part.mat); m.rotation.y = part.ry; pivot.add(m); }
    else {
      const m = new THREE.Mesh(box, matOf(color)), thick = Array.isArray(head) ? 0.09 : 0.2;
      m.scale.set(thick, h, thick); m.position.y = h / 2;
      pivot.add(m);
    }
    if (model?.length || whole) { /* Kopf gehört zum Modell */ }
    else if (head === true) { const hd = new THREE.Mesh(box, matOf(0xf0e6b0)); hd.scale.set(0.5, 0.2, 0.5); hd.position.y = h; pivot.add(hd); }
    else if (head) { // Tafel quer zur Fallrichtung, oben am Mast
      const [c, w, ph] = head, pl = new THREE.Mesh(box, matOf(c));
      pl.scale.set(w, ph, 0.05); pl.position.set(0, h - ph / 2 - 0.05, 0); pl.rotation.y = Math.atan2(dx, dz);
      pivot.add(pl);
    }
    this.scene.add(pivot);
    const pole: FallingPole = { pivot, t: 0, dx, dz, bounced: false, lift: 0, keep: false };
    this.poles.push(pole);
    return pole;
  }
  /** Mast steht wieder (oder wird stillschweigend ersetzt): liegendes Modell weg. */
  raised(p: FallingPole) { this.scene.remove(p.pivot); const i = this.poles.indexOf(p); if (i >= 0) this.poles.splice(i, 1); }

  update(dt: number) {
    for (let i = this.poles.length - 1; i >= 0; i--) {
      const p = this.poles[i];
      p.t += dt;
      const k = Math.min(1, p.t / TOPPLE_TIME), a = (Math.PI / 2) * k * k * (1 - p.lift); // beschleunigt wie ein fallender Mast
      // Drehung um die Achse quer zur Fallrichtung (Kippen in Richtung dx/dz)
      p.pivot.rotation.set(0, 0, 0);
      p.pivot.rotateOnWorldAxis(new THREE.Vector3(dz0(p), 0, -dx0(p)), a);
      if (k >= 1 && !p.bounced) { p.bounced = true; p.pivot.position.y += 0.05; }
      if (p.t > POLE_LIFE && !p.keep) { this.scene.remove(p.pivot); this.poles.splice(i, 1); }
    }
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i], m = p.mesh;
      p.t += dt;
      p.vy -= GRAVITY * dt;
      if (p.roll) { this.rollOn(p, p.roll, dt); if (p.t > (p.life ?? DEBRIS_LIFE)) this.drop(i); continue; }
      m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
      m.rotation.x += p.sx * dt; m.rotation.z += p.sz * dt;
      const half = m.scale.y / 2;
      if (m.position.y < p.floor + half) { m.position.y = p.floor + half; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.6; p.vz *= 0.6; p.sx *= 0.5; p.sz *= 0.5; }
      if (p.t > (p.life ?? DEBRIS_LIFE)) this.drop(i);
    }
  }

  private drop(i: number) { this.scene.remove(this.pieces[i].mesh); this.pieces.splice(i, 1); }

  /** Ganzes Stück: dreht sich um die Achse quer zur Flugrichtung, stützt sich dabei auf seine Kante und kommt auf der Seite zur Ruhe. */
  private rollOn(p: Piece, r: Roll, dt: number) {
    const m = p.mesh;
    m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
    r.a += r.w * dt;
    const low = () => (r.taper ? Math.cos(r.a) ** 2 : Math.abs(Math.cos(r.a))) * r.hh + Math.abs(Math.sin(r.a)) * r.hd; // Abstand der Mitte zum Boden in dieser Lage
    if (m.position.y < p.floor + low()) {
      p.vy = Math.abs(p.vy) > 1.2 ? Math.abs(p.vy) * 0.3 : 0;
      const slip = Math.exp(-3.2 * dt); p.vx *= slip; p.vz *= slip;
      const turn = Math.round((r.a - Math.PI / 2) / Math.PI), rest = Math.PI / 2 + turn * Math.PI + r.taper * (turn % 2 ? -1 : 1), off = rest - r.a; // nächste Seitenlage
      r.w += (off * 26 - r.w * 5) * dt;
      if (Math.abs(off) < 0.02 && Math.abs(r.w) < 0.3) { r.a = rest; r.w = 0; }
      r.yaw += r.w * dt * 0.12;
      m.position.y = p.floor + low();
    }
    m.rotation.set(0, r.yaw, 0);
    m.rotateOnWorldAxis(AXIS.set(r.dz, 0, -r.dx), r.a);
  }

  clear() { for (const p of this.pieces) this.scene.remove(p.mesh); this.pieces.length = 0; for (const p of this.poles) this.scene.remove(p.pivot); this.poles.length = 0; }
}
