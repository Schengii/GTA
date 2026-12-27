import * as THREE from 'three';
import { gearMat, gearMesh } from './gearModels';
import { createHuman, type Human } from '../npc/human';
import { helmAuf } from '../npc/helm';
import type { Vehicle } from '../vehicles/vehicle';

/**
 * Löschtrupp der Feuerwehr: drei Feuerwehrleute steigen aus dem Löschfahrzeug (Tür geht auf, Schritt hinaus), der Strahlrohrführer
 * zieht einen Schlauch vom Fahrzeug zur Brandstelle, ein zweiter stützt den Schlauch, der dritte bedient die Pumpe am Wagen.
 * Wenn das Feuer aus ist, wird der Schlauch eingeholt, alle gehen zurück, steigen ein, die Tür schließt.
 */

export type FirePhase = 'doors' | 'exit' | 'attack' | 'spray' | 'retreat' | 'board' | 'done';
export interface FireHooks { spray: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => void }

type Mode = 'inside' | 'out' | 'go' | 'work' | 'back' | 'in';
interface Man { h: Human; mode: Mode; route: { x: number; z: number }[]; wait: number; y: number; k: number }

const WALK = 1.9, TURN = 7;
const HOSE_SEGS = 24;
/** Abstand der Strahlrohrstellung zur Brandstelle (m). */
const ATTACK_DIST = 7.5;
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class FireCrew {
  phase: FirePhase = 'doors';
  readonly men: Man[];
  private t = 0;
  private doorK = 0;
  private hose: THREE.InstancedMesh;
  private nozzle: THREE.Mesh;
  private reel: { x: number; y: number; z: number };
  private attack: { x: number; z: number };
  private doorOut: { x: number; z: number };
  private doorIn: { x: number; z: number };
  private bob = 0;
  private pace = new WeakMap<Man, number>();
  private hoseLen = 0;

  constructor(private scene: THREE.Scene, private truck: Vehicle, private fire: { x: number; z: number }, private ground: (x: number, z: number) => number, private hooks: FireHooks, private aimY = 0.6) {
    const look = { shirt: 0xd8a000, pants: 0x1f2328, skin: 0xe0b48c, scale: 1.1, top: 6 as const, accent: 0xe8e4d0, hair: 0xb52a1c };
    this.men = [look, { ...look, skin: 0xc49068, hair: 0xb52a1c }, { ...look, skin: 0xf0c8a0, hair: 0xb52a1c }].map((l) => {
      const h = createHuman({ ...l, ...truck.spec.tracht });
      if (truck.spec.tracht) helmAuf(h);
      h.group.visible = false;
      scene.add(h.group);
      return { h, mode: 'inside' as Mode, route: [], wait: 0, y: 0, k: 0 };
    });
    // Schlauch: gelbe Segmente in einem Zeichenaufruf
    this.hose = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), new THREE.MeshLambertMaterial({ color: 0xd9b01c }), HOSE_SEGS);
    this.hose.frustumCulled = false; this.hose.visible = false; this.hose.count = 0;
    scene.add(this.hose);
    this.nozzle = gearMesh('Strahlrohr', () => new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.6, 8).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xb02a1c })));
    const L = truck.spec.length, W = truck.spec.width, s = Math.sin(truck.heading), c = Math.cos(truck.heading);
    // Schlauchhaspel hinten links, Tür links vorn (Fahrertür)
    this.reel = { x: truck.x - s * (L / 2 - 1.2) + c * (W / 2 - 0.2), y: 0.9, z: truck.z - c * (L / 2 - 1.2) - s * (W / 2 - 0.2) };
    this.doorOut = truck.doorPoint(1.0, 1);
    this.doorIn = truck.doorPoint(-0.35, 1);
    // Angriffspunkt: auf der Linie Wagen–Brandstelle, ATTACK_DIST vor dem Brand (nicht weiter als der Wagen selbst)
    const dx = truck.x - fire.x, dz = truck.z - fire.z, d = Math.hypot(dx, dz) || 1, r = Math.min(ATTACK_DIST, Math.max(4, d - 3));
    this.attack = { x: fire.x + (dx / d) * r, z: fire.z + (dz / d) * r };
  }

  get done() { return this.phase === 'done'; }
  /** Wasser läuft: der Brand nimmt jetzt ab. */
  get spraying() { return this.phase === 'spray'; }
  /** Alle draußen oder noch beim Aussteigen/Aufbauen (Fahrzeug muss stehen bleiben). */
  get active() { return this.phase !== 'done'; }

  /** Feuer ist aus: Rückzug einleiten. */
  finish() { if (this.phase === 'spray' || this.phase === 'attack' || this.phase === 'exit' || this.phase === 'doors') this.retreat(); }

  private retreat() {
    this.phase = 'retreat';
    this.men.forEach((m, i) => {
      if (m.mode === 'inside' || m.mode === 'in') return;
      m.mode = 'back'; m.wait = i * 0.5;
      const here = { x: m.h.group.position.x, z: m.h.group.position.z };
      m.route = i === 2 ? [this.doorOut] : [this.sideFront(), this.doorOut].filter((p) => Math.hypot(p.x - here.x, p.z - here.z) > 0.3);
    });
  }

  /** Punkt links vor dem Wagen: von dort geht es an der Fahrerseite vorbei nach vorn. */
  private sideFront() {
    const t = this.truck, s = Math.sin(t.heading), c = Math.cos(t.heading);
    return { x: t.x + s * (t.spec.length / 2 + 1.2) + c * (t.spec.width / 2 + 1.4), z: t.z + c * (t.spec.length / 2 + 1.2) - s * (t.spec.width / 2 + 1.4) };
  }

  /** Mann i weich zum nächsten Routenpunkt gehen lassen; true, wenn die Route abgearbeitet ist. */
  private walk(m: Man, dt: number, face?: number): boolean {
    const g = m.h.group;
    const turn = (a: number) => { const d = angDiff(a, g.rotation.y); g.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN * dt); return Math.abs(d) < 0.06; };
    const next = m.route[0];
    if (next) {
      const dx = next.x - g.position.x, dz = next.z - g.position.z, d = Math.hypot(dx, dz);
      if (d < 0.12) { m.route.shift(); return false; }
      // weich anlaufen, vor dem Routenende abbremsen (Zwischenpunkte der Route zählen nicht als Halt)
      const last = m.route.length === 1, goal = last ? Math.min(WALK, 0.4 + Math.sqrt(2 * 3 * d)) : WALK;
      const v0 = this.pace.get(m) ?? 0, v = v0 + Math.max(-6 * dt, Math.min(3.5 * dt, goal - v0));
      this.pace.set(m, v);
      const st = Math.min(d, v * dt);
      const nx = g.position.x + (dx / d) * st, nz = g.position.z + (dz / d) * st;
      g.position.set(nx, m.y > 0.001 ? g.position.y : this.ground(nx, nz), nz);
      turn(Math.atan2(dx, dz));
      m.h.animate(v, dt);
      return false;
    }
    this.pace.set(m, 0);
    const ok = face === undefined ? true : turn(face);
    m.h.animate(ok ? 0 : 0.6, dt);
    return ok;
  }

  private setDoor(k: number) { this.doorK = Math.max(0, Math.min(1, k)); this.truck.setDoor(this.doorK); }

  /** Schlauch von der Haspel zur Hand des Strahlrohrführers legen: flach am Boden mit seitlichem Durchhang. */
  private layHose(end: { x: number; y: number; z: number } | null, frac = 1) {
    if (!end) { this.hose.visible = false; this.hose.count = 0; return; }
    const a = this.reel, dx = end.x - a.x, dz = end.z - a.z, len = Math.hypot(dx, dz) || 1;
    this.hoseLen = len;
    const px = -dz / len, pz = dx / len, slack = Math.min(1.6, 0.1 * len) * (0.4 + 0.6 * frac);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= HOSE_SEGS; i++) {
      const u = i / HOSE_SEGS, off = Math.sin(Math.PI * u) * slack;
      const x = a.x + dx * u + px * off, z = a.z + dz * u + pz * off;
      const gy = this.ground(x, z) + 0.06;
      const fromReel = Math.max(0, 1 - (u * len) / 1.4), toHand = Math.max(0, 1 - ((1 - u) * len) / 0.7); // an den Enden aus der Haspel bzw. in die Hand
      pts.push(new THREE.Vector3(x, gy + (a.y - gy) * fromReel * fromReel + (end.y - gy) * toHand * toHand, z));
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    const n = Math.max(2, Math.round(HOSE_SEGS * Math.min(1, Math.max(0.15, frac))));
    for (let i = 0; i < n; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      dir.subVectors(p1, p0); const l = dir.length() || 0.01;
      q.setFromUnitVectors(up, dir.divideScalar(l));
      m.compose(new THREE.Vector3((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2), q, new THREE.Vector3(1, l * 1.05, 1));
      this.hose.setMatrixAt(i, m);
    }
    this.hose.count = n; this.hose.instanceMatrix.needsUpdate = true; this.hose.visible = true;
  }

  update(dt: number) {
    this.t += dt;
    const [nozzleMan, helper, pump] = this.men;
    switch (this.phase) {
      case 'doors':
        this.setDoor(this.doorK + dt * 1.6);
        if (this.t > 0.75) { this.phase = 'exit'; this.t = 0; this.men.forEach((m, i) => { m.wait = i * 0.55; }); }
        break;
      case 'exit': {
        this.setDoor(1);
        let allOut = true;
        this.men.forEach((m, i) => {
          if (m.mode === 'inside') {
            m.wait -= dt; allOut = false;
            if (m.wait <= 0) { // steigt aus: Start in der Tür, Stufe hinunter
              m.mode = 'out'; m.k = 0; m.y = 0.42;
              m.h.group.visible = true; m.h.group.position.set(this.doorIn.x, this.ground(this.doorIn.x, this.doorIn.z) + m.y, this.doorIn.z);
              m.h.group.rotation.y = Math.atan2(this.doorOut.x - this.doorIn.x, this.doorOut.z - this.doorIn.z);
              m.route = [this.doorOut];
            }
            return;
          }
          if (m.mode === 'out') {
            m.k = Math.min(1, m.k + dt * 1.7);
            m.y = 0.42 * (1 - m.k); // Stufe: Höhe sinkt beim Austreten
            const g = m.h.group; g.position.y = this.ground(g.position.x, g.position.z) + m.y;
            const done = this.walk(m, dt);
            if (m.k >= 1 && done) {
              m.y = 0;
              m.mode = 'go';
              const sf = this.sideFront();
              m.route = i === 0 ? [sf, this.attack] : i === 1 ? [sf, { x: (sf.x + this.attack.x) / 2, z: (sf.z + this.attack.z) / 2 }] : [this.pumpSpot()];
              if (i === 0) { m.h.grip(1); m.h.hold(this.nozzle); }
              if (i === 1) m.h.grip(1);
            } else allOut = false;
            return;
          }
        });
        if (allOut || this.men.every((m) => m.mode !== 'inside' && m.mode !== 'out')) { this.setDoor(1 - Math.min(1, this.t * 0.6) * 0); this.phase = 'attack'; this.t = 0; }
        break;
      }
      case 'attack': {
        this.setDoor(this.doorK - dt * 1.4); // Tür schließen
        const faceFire = Math.atan2(this.fire.x - nozzleMan.h.group.position.x, this.fire.z - nozzleMan.h.group.position.z);
        const a = this.walk(nozzleMan, dt, faceFire);
        const b = this.walk(helper, dt, Math.atan2(this.attack.x - helper.h.group.position.x, this.attack.z - helper.h.group.position.z));
        const c = this.walk(pump, dt, Math.atan2(this.truck.x - pump.h.group.position.x, this.truck.z - pump.h.group.position.z));
        this.layHose(this.hand(nozzleMan));
        if (a && b && c) { this.phase = 'spray'; this.t = 0; nozzleMan.mode = helper.mode = pump.mode = 'work'; }
        break;
      }
      case 'spray': {
        this.bob += dt;
        const g = nozzleMan.h.group, fx = this.fire.x - g.position.x, fz = this.fire.z - g.position.z, face = Math.atan2(fx, fz);
        g.rotation.y += angDiff(face + Math.sin(this.bob * 0.9) * 0.12, g.rotation.y) * Math.min(1, dt * 6); // schwenkt den Strahl leicht über das Wrack
        nozzleMan.h.animate(0, dt);
        helper.h.group.rotation.y += angDiff(Math.atan2(this.attack.x - helper.h.group.position.x, this.attack.z - helper.h.group.position.z), helper.h.group.rotation.y) * Math.min(1, dt * 4);
        helper.h.animate(0, dt); pump.h.animate(0, dt);
        const tip = this.tip(nozzleMan);
        // Strahl wandert gleichmäßig über das Wrack (Bahn aus zwei Schwingungen), dazu nur leichte Streuung
        const sw = Math.sin(this.bob * 0.9), sw2 = Math.sin(this.bob * 1.7 + 1);
        for (let k = 0; k < 3; k++) this.hooks.spray(tip.x, tip.y, tip.z, this.fire.x + sw * 1.1 + (Math.random() - 0.5) * 0.5, this.aimY + 0.25 + sw2 * 0.25 + (this.aimY > 1 ? Math.random() * 3 : 0), this.fire.z + sw2 * 0.9 + (Math.random() - 0.5) * 0.5);
        this.layHose(this.hand(nozzleMan));
        break;
      }
      case 'retreat': {
        let all = true;
        this.men.forEach((m) => {
          if (m.mode === 'back') {
            if ((m.wait -= dt) > 0) { m.h.animate(0, dt); all = false; return; }
            m.h.grip(0); if (m.h.group.children.length && m === nozzleMan) m.h.hold(null);
            if (!this.walk(m, dt, m.route.length ? undefined : this.truckFace(m))) all = false;
            else if (!m.route.length) { m.mode = 'in'; m.k = 0; }
            else all = false;
          } else if (m.mode !== 'inside' && m.mode !== 'in') all = false;
        });
        // Schlauch wird eingeholt: er folgt dem Strahlrohrführer und verkürzt sich, je näher er dem Wagen kommt
        const hnd = this.hand(nozzleMan);
        if (nozzleMan.mode === 'back') { const d = Math.hypot(hnd.x - this.reel.x, hnd.z - this.reel.z); this.layHose(hnd, Math.max(0.15, Math.min(1, d / Math.max(this.hoseLen, 1)))); }
        else this.layHose(null);
        this.setDoor(this.doorK + dt * 1.6);
        if (all || this.men.every((m) => m.mode === 'in' || m.mode === 'inside')) { this.phase = 'board'; this.t = 0; }
        break;
      }
      case 'board': {
        this.setDoor(1);
        let hidden = 0;
        for (const m of this.men) {
          if (m.mode === 'in') { // Schritt über die Schwelle in den Wagen
            m.k = Math.min(1, m.k + dt * 1.5);
            const g = m.h.group, ix = this.doorOut.x + (this.doorIn.x - this.doorOut.x) * m.k, iz = this.doorOut.z + (this.doorIn.z - this.doorOut.z) * m.k;
            g.position.set(ix, this.ground(ix, iz) + 0.42 * m.k, iz);
            g.rotation.y = Math.atan2(this.doorIn.x - this.doorOut.x, this.doorIn.z - this.doorOut.z);
            m.h.animate(1.2, dt);
            if (m.k >= 1) { g.visible = false; m.mode = 'inside'; hidden++; }
          } else if (m.mode === 'inside') hidden++;
        }
        // nacheinander einsteigen: nur der nächste wartende
        if (hidden === this.men.length) { this.setDoor(this.doorK - dt * 1.4); if (this.doorK <= 0.02 || this.t > 4) { this.setDoor(0); this.phase = 'done'; } }
        break;
      }
      default: break;
    }
  }

  private pumpSpot() {
    const t = this.truck, s = Math.sin(t.heading), c = Math.cos(t.heading);
    return { x: t.x + c * (t.spec.width / 2 + 1.1) - s * 0.5, z: t.z - s * (t.spec.width / 2 + 1.1) - c * 0.5 };
  }
  private truckFace(m: Man) { return Math.atan2(this.truck.x - m.h.group.position.x, this.truck.z - m.h.group.position.z); }
  /** Hände des Strahlrohrführers (Schlauchende). */
  private hand(m: Man) { const g = m.h.group, s = Math.sin(g.rotation.y), c = Math.cos(g.rotation.y); return { x: g.position.x + s * 0.45, y: g.position.y + 1.05, z: g.position.z + c * 0.45 }; }
  /** Spitze des Strahlrohrs. */
  private tip(m: Man) { const g = m.h.group, s = Math.sin(g.rotation.y), c = Math.cos(g.rotation.y); return { x: g.position.x + s * 0.95, y: g.position.y + 1.2, z: g.position.z + c * 0.95 }; }

  dispose() {
    this.setDoor(0);
    for (const m of this.men) { m.h.hold(null); this.scene.remove(m.h.group); }
    this.scene.remove(this.hose);
    this.hose.geometry.dispose(); (this.hose.material as THREE.Material).dispose(); this.hose.dispose();
    if (this.nozzle.material !== gearMat) { this.nozzle.geometry.dispose(); (this.nozzle.material as THREE.Material).dispose(); }
  }
}
