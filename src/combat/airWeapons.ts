/**
 * Bewaffnung der Militärmaschinen (nachgeladen): Bordkanone mit Mündungsfeuer und Leuchtspur, Raketen mit Triebwerksflamme,
 * Rauchfahne und Explosion. Die Kanone nutzt die normalen Geschosse (Treffer, Fahndung wie bei jeder Waffe), Raketen prüfen
 * dieselben Trefferkörper und zünden beim ersten Treffer, am Boden oder nach Ablauf der Flugzeit.
 */
import * as THREE from 'three';
import { gearMesh } from '../traffic/gearModels';
import { merge, paint, rod, vbox } from '../render/vcGeo';
import type { Aircraft } from '../vehicles/aircraft';
import type { Bullet, Bullets } from './bullets';
import type { Particles } from '../render/particles';

export const GUN_INTERVAL = 0.08;
export const GUN_SPEED = 220;
export const GUN_DAMAGE = 14;
export const GUN_RANGE = 220;
export const ROCKET_MAX = 8;
export const ROCKET_RELOAD = 3;
export const ROCKET_INTERVAL = 0.35;
const ROCKET_LIFE = 4;
const ROCKET_BOOST = 110;
/** Erst nach dieser Flugstrecke prüft die Rakete Treffer (sonst zündet sie an der eigenen Maschine). */
const ARM_DIST = 9;

/** Flugrichtung der Waffen: Nase der Maschine. Beim Hubschrauber heißt positive Neigung „nach vorn geneigt“, also nach unten. */
export function aimDir(a: { kind: 'plane' | 'heli'; heading: number; pitch: number }) {
  const p = a.kind === 'heli' ? -a.pitch * 0.9 - 0.07 : a.pitch;
  return { x: Math.sin(a.heading) * Math.cos(p), y: Math.sin(p), z: Math.cos(a.heading) * Math.cos(p) };
}

/** Abschussort `side` (-1 links, +1 rechts) unter dem Flügel bzw. am Waffenträger. */
export function muzzle(a: { kind: 'plane' | 'heli'; x: number; y: number; z: number; heading: number }, side: number) {
  const off = a.kind === 'heli' ? 1.8 : 2.6, fwd = a.kind === 'heli' ? 1.2 : 2;
  const s = Math.sin(a.heading), c = Math.cos(a.heading);
  return { x: a.x + s * fwd + c * side * off, y: a.y + 1, z: a.z + c * fwd - s * side * off };
}

/** Zielerfassung: höchste seitliche Abweichung (rad) und Reichweite. */
const LOCK_CONE = 0.16, LOCK_RANGE = 180;

/** Nächstes Ziel knapp vor der Nase (seitlich innerhalb LOCK_CONE, nicht senkrecht darunter), sonst null. */
export function lockTarget<T extends { x: number; y: number; z: number }>(from: { x: number; y: number; z: number }, heading: number, targets: Iterable<T>, visible: (t: T) => boolean = () => true): T | null {
  let best: T | null = null, bd = LOCK_RANGE;
  for (const t of targets) {
    const dx = t.x - from.x, dz = t.z - from.z, d = Math.hypot(dx, dz);
    if (d < 12 || d >= bd) continue;
    const off = Math.atan2(dx, dz) - heading, elev = Math.atan2(t.y - from.y, d);
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > LOCK_CONE || elev < -0.9 || elev > 0.5 || !visible(t)) continue;
    best = t; bd = d;
  }
  return best;
}

export interface AirArmsEnv {
  /** Erfassbare Ziele (Fahrzeuge), y = Mitte, mit Geschwindigkeit für den Vorhalt. */
  targets: () => Iterable<{ x: number; y: number; z: number; vx?: number; vz?: number }>;
  /** Freie Sicht (keine Hauswand dazwischen)? */
  sight: (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => boolean;
  scene: THREE.Scene;
  bullets: Bullets;
  particles: Particles;
  groundHeight: (x: number, z: number, y: number) => number;
  /** Erster Treffer auf der Strecke (Abstand), mit denselben Körpern wie bei Geschossen des Spielers. */
  trace: (b: Bullet, x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number) => { t: number } | null;
  /** Verkehrsmaschine getroffen? */
  airHit: (x: number, y: number, z: number, r: number) => boolean;
  explode: (x: number, y: number, z: number) => void;
  sound: (kind: 'gun' | 'rocket') => void;
  shake: (s: number) => void;
  fireHeld: () => boolean;
  rocketHeld: () => boolean;
}

const rocketMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb030 });
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe36b, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
const markMat = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.85, depthTest: false });

interface Rocket { mesh: THREE.Group; x: number; y: number; z: number; dx: number; dy: number; dz: number; v: number; life: number; gone: number }

export function createAirArms(env: AirArmsEnv) {
  const tip = new THREE.ConeGeometry(0.13, 0.45, 8);
  tip.rotateX(Math.PI / 2); tip.translate(0, 0, 0.82);
  const body = merge([
    rod(0, 0, -0.7, 0, 0, 0.6, 0.13, 0xd7d9dc, 8), paint(tip, 0xc9302c),
    vbox(0.6, 0.04, 0.28, 0, 0, -0.55, 0x55584f), vbox(0.04, 0.6, 0.28, 0, 0, -0.55, 0x55584f),
  ]);
  const flameGeo = new THREE.ConeGeometry(0.14, 1.1, 8);
  flameGeo.rotateX(-Math.PI / 2); flameGeo.translate(0, 0, -1.25);
  const mark = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 24), markMat);
  mark.rotation.x = -Math.PI / 2; mark.visible = false; mark.renderOrder = 3;
  env.scene.add(mark);

  const tracerGeo = new THREE.BoxGeometry(0.18, 0.18, 3.5);
  const tracers: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];
  const rockets: Rocket[] = [];
  const dust: { t: number; x: number; y: number; z: number }[] = [];
  let ammo = ROCKET_MAX, reload = 0, gunCd = 0, rocketCd = 0, side = 1;

  /** Entfernung bis zum Boden entlang der Richtung, höchstens `range`. */
  function groundDist(x: number, y: number, z: number, d: { x: number; y: number; z: number }, range: number) {
    for (let t = 6; t < range; t += 4) if (y + d.y * t <= env.groundHeight(x + d.x * t, z + d.z * t, y + d.y * t)) return t;
    return range;
  }

  const lockFrom = (a: Aircraft, m: { x: number; y: number; z: number }) => lockTarget(m, a.heading, env.targets(), (t) => env.sight(m, t));

  /** Richtung ab `m`: zum erfassten Ziel mit Vorhalt (`flight` = Flugzeit zu einer Entfernung), sonst entlang der Nase. */
  function aimFrom(a: Aircraft, m: { x: number; y: number; z: number }, flight: (d: number) => number) {
    const t = lockFrom(a, m);
    if (!t) return aimDir(a);
    const time = flight(Math.hypot(t.x - m.x, t.y - m.y, t.z - m.z));
    const dx = t.x + (t.vx ?? 0) * time - m.x, dy = t.y - m.y, dz = t.z + (t.vz ?? 0) * time - m.z, l = Math.hypot(dx, dy, dz) || 1;
    return { x: dx / l, y: dy / l, z: dz / l };
  }

  function fireGun(a: Aircraft) {
    side = -side;
    const speed = GUN_SPEED + Math.max(0, a.speed), m = muzzle(a, side), d = aimFrom(a, m, (s) => s / speed);
    const t = groundDist(m.x, m.y, m.z, d, GUN_RANGE);
    const j = () => (Math.random() - 0.5) * 0.015;
    env.bullets.fire(m.x, m.y, m.z, d.x + j(), d.y + j(), d.z + j(), speed, GUN_DAMAGE, 'player', t / speed);
    if (t < GUN_RANGE) dust.push({ t: t / speed, x: m.x + d.x * t, y: m.y + d.y * t, z: m.z + d.z * t });
    env.particles.flash(m.x + d.x, m.y + d.y, m.z + d.z);
    env.particles.emit(m.x + d.x * 1.5, m.y + d.y * 1.5, m.z + d.z * 1.5, d.x * 6, d.y * 6, d.z * 6, 0xffb020, 0.7, 0.09, 4, 1); // Mündungsfeuer
    const mesh = new THREE.Mesh(tracerGeo, tracerMat); // Leuchtspur
    mesh.position.set(m.x + d.x * 3, m.y + d.y * 3, m.z + d.z * 3);
    mesh.lookAt(m.x + d.x * 10, m.y + d.y * 10, m.z + d.z * 10);
    env.scene.add(mesh);
    tracers.push({ mesh, vx: d.x * speed, vy: d.y * speed, vz: d.z * speed, life: Math.max(0.03, (t - 3) / speed) });
    env.sound('gun'); env.shake(0.05);
  }

  function launch(a: Aircraft) {
    side = -side;
    const v0 = Math.max(0, a.speed) + 25;
    const m = muzzle(a, side), d = aimFrom(a, m, (s) => (Math.sqrt(v0 * v0 + 280 * s) - v0) / 140); // Rakete beschleunigt mit 140 m/s²
    const mesh = new THREE.Group();
    mesh.add(gearMesh('Luftrakete', () => new THREE.Mesh(body, rocketMat)), new THREE.Mesh(flameGeo, flameMat));
    mesh.position.set(m.x, m.y, m.z);
    mesh.lookAt(m.x + d.x, m.y + d.y, m.z + d.z);
    env.scene.add(mesh);
    rockets.push({ mesh, x: m.x, y: m.y, z: m.z, dx: d.x, dy: d.y, dz: d.z, v: v0, life: ROCKET_LIFE, gone: 0 });
    ammo--;
    env.particles.flash(m.x, m.y, m.z); env.particles.sparks(m.x, m.y, m.z, 8);
    env.sound('rocket'); env.shake(0.18);
  }

  function detonate(i: number, x: number, y: number, z: number) {
    env.scene.remove(rockets[i].mesh);
    rockets.splice(i, 1);
    env.particles.fireball(x, y + 0.5, z, 2.2);
    env.explode(x, y, z);
  }

  function flyRockets(dt: number) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.v = Math.min(r.v + 140 * dt, ROCKET_BOOST + 60);
      r.dy -= 0.015 * dt; // leichter Fall
      const len = r.v * dt, armed = r.gone > ARM_DIST;
      const probe = { x: r.x, y: r.y, z: r.z, vx: 0, vy: 0, vz: 0, life: 1, damage: 0, owner: 'player' } as Bullet;
      const hit = armed ? env.trace(probe, r.x, r.y, r.z, r.dx, r.dy, r.dz, len) : null;
      const step = hit ? hit.t : len;
      r.x += r.dx * step; r.y += r.dy * step; r.z += r.dz * step; r.gone += step; r.life -= dt;
      const ground = env.groundHeight(r.x, r.z, r.y);
      if (hit || r.y <= ground || r.life <= 0 || (armed && env.airHit(r.x, r.y, r.z, 3))) { detonate(i, r.x, Math.max(r.y, ground), r.z); continue; }
      r.mesh.position.set(r.x, r.y, r.z);
      r.mesh.children[1].scale.setScalar(0.8 + Math.random() * 0.6); // flackernde Flamme
      for (let k = 0; k < 2; k++) env.particles.emit(r.x - r.dx * (1.4 + k * step / 2), r.y - r.dy * (1.4 + k * step / 2), r.z - r.dz * (1.4 + k * step / 2), (Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8, 0xbfbfbf, 0.45, 0.9, 1.4, 0.55);
    }
  }

  /** Je Bild; `a` ist die besetzte Militärmaschine oder null (Raketen in der Luft fliegen weiter). */
  function update(dt: number, a: Aircraft | null) {
    gunCd -= dt; rocketCd -= dt;
    if (ammo < ROCKET_MAX && (reload += dt) >= ROCKET_RELOAD) { reload = 0; ammo++; }
    for (let i = dust.length - 1; i >= 0; i--) if ((dust[i].t -= dt) <= 0) {
      const p = dust[i]; dust.splice(i, 1);
      env.particles.sparks(p.x, p.y + 0.2, p.z, 5); env.particles.smoke(p.x, p.z, p.y + 0.2, 0x9a8a6a);
    }
    flyRockets(dt);
    for (let i = tracers.length - 1; i >= 0; i--) {
      const tr = tracers[i];
      if ((tr.life -= dt) <= 0) { env.scene.remove(tr.mesh); tracers.splice(i, 1); continue; }
      tr.mesh.position.x += tr.vx * dt; tr.mesh.position.y += tr.vy * dt; tr.mesh.position.z += tr.vz * dt;
    }
    mark.visible = false;
    if (!a) return;
    let n = 0;
    a.group.traverse((o) => { if (o.name === 'store') o.visible = n++ < Math.ceil(ammo / 2); }); // Raketen unter den Flügeln
    const m = muzzle(a, 0), lock = lockFrom(a, m), d = aimDir(a);
    const t = lock ? 0 : groundDist(m.x, m.y, m.z, d, GUN_RANGE);
    markMat.color.setHex(lock ? 0xff3b30 : 0xffe08a);
    if (lock) { mark.visible = true; mark.position.set(lock.x, lock.y + 0.4, lock.z); mark.scale.setScalar(1.8); } // erfasst: Ring auf dem Ziel
    else if (t < GUN_RANGE) { // Zielring am Boden
      mark.visible = true;
      mark.position.set(m.x + d.x * t, env.groundHeight(m.x + d.x * t, m.z + d.z * t, m.y + d.y * t) + 0.3, m.z + d.z * t);
      mark.scale.setScalar(1 + t / 90);
    }
    if (env.fireHeld() && gunCd <= 0) { gunCd = GUN_INTERVAL; fireGun(a); }
    if (env.rocketHeld() && rocketCd <= 0 && ammo > 0) { rocketCd = ROCKET_INTERVAL; launch(a); }
  }

  return { update, get ammo() { return ammo; }, get flying() { return rockets.length; } };
}
export type AirArms = ReturnType<typeof createAirArms>;
