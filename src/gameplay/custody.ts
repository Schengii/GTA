/**
 * Festnahme, Einlieferung und Entlassung als Zwischenszenen (nachgeladen mit den Innenräumen; läuft über `createCine`, siehe `CineScene`).
 * Jede Szene ist eine Folge von Schritten mit fester Dauer; Kamera und Figuren hängen nur an der Zeit, dadurch ist alles überspringbar.
 */
import * as THREE from 'three';
import { createHuman, type Human, type HumanOpts } from '../npc/human';
import { ownRandom } from '../ownRandom';
import type { Vehicle } from '../vehicles/vehicle';
import { angleDelta } from '../util/angle';
import { single } from '../world/furnishing';
import { INTERIOR_Y } from '../world/interiorLayout';
import { BARS_Z, MY_CELL, PHOTO_SPOT, PRINT_SPOT, SAW_SPOT, WING_EDGE } from '../world/prisonLayout';
import { PRISON_FLOOR, WARDEN, type PrisonRig } from '../world/prisonRoom';
import type { CineScene, Shot } from './cine';

type Opacity = { style: { opacity: string } };
export interface CustodyEnv {
  scene: THREE.Object3D;
  /** Spielfigur; wechselt mit der Kleidung, daher immer frisch holen. */
  human(): Human;
  ground(x: number, z: number, hint?: number): number;
  /** Freier Anteil (0..1) der Strecke von a nach b (Hauswände). */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number;
  /** Nächster Beamter zu Fuß und nächster haltender Streifenwagen. */
  officer(): { x: number; z: number; group: THREE.Object3D } | null;
  car(): Vehicle | null;
  /** Aufgebautes Gefängnis (Raummitte in der Welt). */
  prison(): { rig: PrisonRig; group: THREE.Object3D; cx: number; cz: number } | null;
  dress(who: 'own' | 'inmate'): void;
  /** Tor in der Gefängnismauer: 0 zu, 1 offen, null = von selbst; Lage der Toröffnung. */
  gate(k: number | null): void;
  gateAt: { x: number; z: number };
  leave(): void;
  fade: Opacity; blink: Opacity; flash: Opacity;
  sfx: { crash(n: number): void; unlock(): void; door(open: boolean): void; shutter(): void };
  sparks(x: number, y: number, z: number, n: number): void;
  banner(text: string): void;
}

interface Step { dur: number; enter?(): void; run?(k: number, dt: number): void }
export const ease = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const POLICE: HumanOpts = { shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3, top: 2, accent: 0xc8ccd4, vest: 0x181c22 };

type Arm = [x: number, z: number, elbow: number];
/** Armhaltungen (linker Arm; der rechte spiegelbildlich): Hände auf dem Rücken, vor dem Bauch, Tafel vor der Brust, Griff nach vorn. */
export const ARMS = { back: [0.5, 0.3, -0.55], front: [-0.3, 0.3, -0.85], board: [-0.62, 0.06, -1.35], reach: [-1.0, 0.12, -0.45], hold: [-0.95, 0.1, -0.35] } as const satisfies Record<string, Arm>;
/** Mischt eine Armhaltung über die laufende Animation (nach `animate`, das setzt die Arme jedes Bild neu). */
export function pose(h: Human, a: Arm, k: number, side: 'both' | 'L' | 'R' = 'both') {
  for (const s of side === 'both' ? ['L', 'R'] : [side]) {
    const arm = h.group.getObjectByName(`arm${s}`), el = h.group.getObjectByName(`elbow${s}`), m = s === 'L' ? 1 : -1;
    if (!arm || !el) continue;
    arm.rotation.x += (a[0] - arm.rotation.x) * k; arm.rotation.y *= 1 - k; arm.rotation.z += (a[1] * m - arm.rotation.z) * k; el.rotation.x += (a[2] - el.rotation.x) * k;
  }
}

/** Führt Schritte nacheinander aus; Reste der Bildzeit gehen in den nächsten Schritt über. */
function script(steps: Step[], end: () => void, skipTo: () => void): CineScene & { shot: Shot | null } {
  let i = 0, t = 0, entered = false, over = false;
  return {
    shot: null,
    update(dt, skip) {
      if (skip) { skipTo(); return true; }
      t += dt;
      while (i < steps.length) {
        const s = steps[i];
        if (!entered) { entered = true; s.enter?.(); }
        s.run?.(Math.min(1, t / s.dur), dt);
        if (t < s.dur) return false;
        t -= s.dur; i++; entered = false; dt = 0;
      }
      return true;
    },
    end() { if (!over) { over = true; end(); } },
  };
}

export function createCustody(env: CustodyEnv) {
  const turn = (g: THREE.Object3D, face: number, dt: number, rate = 8) => { g.rotation.y += angleDelta(g.rotation.y, face) * Math.min(1, dt * rate); };
  /** Setzt die Figur auf dem Weg a → b an die Stelle k und lässt sie gehen; `yOf` = Standhöhe. */
  const go = (h: Human, a: { x: number; z: number }, b: { x: number; z: number }, k: number, v: number, dt: number, y: number) => {
    h.group.position.set(a.x + (b.x - a.x) * k, y, a.z + (b.z - a.z) * k);
    if (Math.hypot(b.x - a.x, b.z - a.z) > 0.2) turn(h.group, Math.atan2(b.x - a.x, b.z - a.z), dt, 10);
    h.animate(k < 1 ? v : 0, dt);
  };
  const wristL = new THREE.Vector3(), wristR = new THREE.Vector3();
  /** Handschellen genau zwischen die Handgelenke legen (nach der Pose). */
  const placeCuffs = (cuffs: THREE.Object3D, h: Human) => {
    h.group.updateMatrixWorld(true);
    h.group.getObjectByName('handL')?.getWorldPosition(wristL); h.group.getObjectByName('handR')?.getWorldPosition(wristR);
    cuffs.position.copy(wristL).add(wristR).multiplyScalar(0.5);
    cuffs.rotation.y = Math.atan2(-(wristR.z - wristL.z), wristR.x - wristL.x);
  };
  const relax = () => { const h = env.human(); h.handsUp(0); h.kneel(0); h.crouch(0); h.grip(0); };

  /** Festnahme draußen: Hände hoch, auf die Knie, Handschellen auf den Rücken, aufstehen, zum Streifenwagen und einsteigen. */
  function arrest(face: number): CineScene {
    const h = env.human(), me = h.group, p0 = { x: me.position.x, z: me.position.z }, y0 = me.position.y;
    const near = env.officer(), hidden = near && Math.hypot(near.x - p0.x, near.z - p0.z) < 14 ? near : null;
    const cop = ownRandom(() => createHuman(POLICE)), cuffs = single('Handschellen');
    const fx = Math.sin(face), fz = Math.cos(face), side = env.clear(p0.x, y0 + 1, p0.z, p0.x + fz * 1.6, y0 + 1, p0.z - fx * 1.6) > 0.99 ? 1 : -1;
    const from = hidden ? { x: hidden.x, z: hidden.z } : { x: p0.x + fx * 4.5, z: p0.z + fz * 4.5 };
    const beside = { x: p0.x + side * fz * 1.1, z: p0.z - side * fx * 1.1 }, behind = { x: p0.x - fx * 0.62, z: p0.z - fz * 0.62 };
    if (hidden) hidden.group.visible = false;
    h.hold(null); // Waffe ist abgelegt
    cop.group.position.set(from.x, env.ground(from.x, from.z, y0 + 0.5), from.z);
    cop.group.rotation.y = Math.atan2(p0.x - from.x, p0.z - from.z);
    env.scene.add(cop.group, cuffs);
    cuffs.visible = false;
    const wagen = env.car(), at = wagen ? { x: wagen.x, z: wagen.z, h: wagen.heading } : null;
    const door = wagen && at ? wagen.doorPoint(0.75) : null, dist = door ? Math.hypot(door.x - p0.x, door.z - p0.z) : 0;
    const ride = !!door && dist > 0.8 && dist < 16 && env.clear(p0.x, y0 + 0.9, p0.z, door.x, y0 + 0.9, door.z) > 0.99;
    const goal = ride ? door! : { x: p0.x - fx * 3, z: p0.z - fz * 3 };
    const y = (x: number, z: number) => env.ground(x, z, y0 + 0.5);
    // Kamera: erster freier Winkel schräg von vorn; bleibt beim Gang zum Wagen an der Figur
    const ang = [0.75, -0.75, 1.5, -1.5, 2.3, -2.3].find((a) => env.clear(p0.x, y0 + 1.5, p0.z, p0.x + Math.sin(face + a) * 5, y0 + 1.7, p0.z + Math.cos(face + a) * 5) > 0.95) ?? 0.75;
    let time = 0;
    const film = (dt: number, d = 4.6, look = 1.05) => {
      time += dt;
      const q = me.position, a = face + ang + time * 0.05, ex = q.x + Math.sin(a) * d, ez = q.z + Math.cos(a) * d, ey = q.y + 1.55;
      const free = Math.max(0.25, env.clear(q.x, q.y + 1.4, q.z, ex, ey, ez) - 0.06);
      s.shot = { x: q.x + (ex - q.x) * free, y: Math.max(ey, env.ground(ex, ez, q.y) + 0.5), z: q.z + (ez - q.z) * free, tx: q.x, ty: q.y + look, tz: q.z, fov: 52 };
      env.blink.style.opacity = String(0.13 + 0.13 * Math.sin(time * 13));
      if (wagen && at && ride) { wagen.x = at.x; wagen.z = at.z; wagen.heading = at.h; wagen.vx = wagen.vz = 0; } // Streifenwagen wartet
    };
    const cuffed = (k: number) => { pose(h, ARMS.back, k); if (cuffs.visible) placeCuffs(cuffs, h); };
    const w1 = Math.max(0.6, Math.min(1.5, Math.hypot(beside.x - from.x, beside.z - from.z) / 3)), walk = Math.max(1.2, Math.min(4.5, Math.hypot(goal.x - p0.x, goal.z - p0.z) / 1.7));
    const escort = { x: 0, z: 0 };
    const s = script([
      { dur: 0.9, run(k, dt) { turn(me, face, dt); h.handsUp(ease(0, 0.6, k)); h.animate(0, dt); cop.setAim(true); cop.animate(0, dt); film(dt); } },
      { dur: w1, run(k, dt) { h.kneel(ease(0, 0.8, k)); h.animate(0, dt); cop.setAim(false); go(cop, from, beside, k, 3, dt, y(cop.group.position.x, cop.group.position.z)); film(dt); } },
      { dur: 0.6, run(k, dt) { h.kneel(1); h.animate(0, dt); go(cop, beside, behind, k, 1.4, dt, y(behind.x, behind.z)); if (k > 0.5) turn(cop.group, face, dt, 14); film(dt, 4.2); } },
      { dur: 1.5, enter() { env.sfx.unlock(); }, run(k, dt) { // Arme nach hinten, erst die eine, dann die andere Schelle
        turn(cop.group, face, dt, 14); cop.crouch(0.32 * ease(0, 0.2, k)); cop.animate(0, dt); pose(cop, ARMS.reach, ease(0, 0.25, k));
        h.handsUp(1 - ease(0.05, 0.5, k)); h.animate(0, dt);
        if (!cuffs.visible && k > 0.55) { cuffs.visible = true; env.sfx.crash(0.12); }
        cuffed(ease(0.1, 0.55, k)); film(dt, 3.4, 0.85);
      } },
      { dur: 0.9, run(k, dt) { h.handsUp(0); h.kneel(1 - ease(0.1, 0.9, k)); h.animate(0, dt); cop.crouch(0.32 * (1 - ease(0, 0.6, k))); cop.animate(0, dt); pose(cop, ARMS.reach, 1); cuffed(1); film(dt, 4.2); } },
      { dur: walk, enter() { if (ride) env.sfx.door(true); }, run(k, dt) { // Beamter führt am Arm
        h.kneel(0); go(h, p0, goal, k, 1.7, dt, y(me.position.x, me.position.z)); cuffed(1);
        const r = me.rotation.y; escort.x = me.position.x - Math.sin(r) * 0.45 + Math.cos(r) * 0.42; escort.z = me.position.z - Math.cos(r) * 0.45 - Math.sin(r) * 0.42;
        cop.group.position.set(escort.x, y(escort.x, escort.z), escort.z); cop.group.rotation.y = r; cop.animate(1.7, dt); pose(cop, ARMS.hold, 1, 'R');
        if (ride) wagen!.setDoor(ease(0.55, 0.95, k)); else env.fade.style.opacity = String(ease(0.5, 1, k));
        film(dt, 5);
      } },
      ...(ride ? [{ dur: 1.0, run(k: number, dt: number) { // hinein, Kopf einziehen
        const b = { x: at!.x + (goal.x - at!.x) * 0.35, z: at!.z + (goal.z - at!.z) * 0.35 };
        h.crouch(0.7 * ease(0, 0.6, k)); me.position.set(goal.x + (b.x - goal.x) * ease(0.1, 0.8, k), me.position.y, goal.z + (b.z - goal.z) * ease(0.1, 0.8, k)); turn(me, at!.h, dt, 5); h.animate(k < 0.7 ? 1 : 0, dt); cuffed(1);
        cop.animate(0, dt); pose(cop, ARMS.reach, ease(0, 0.3, k)); film(dt, 5);
      } }, { dur: 1.1, enter() { me.visible = false; cuffs.visible = false; env.sfx.door(false); }, run(k: number, dt: number) {
        wagen!.setDoor(1 - ease(0, 0.4, k)); cop.animate(0, dt); film(dt, 5.4); env.fade.style.opacity = String(ease(0.35, 1, k));
      } }] : []),
    ], () => {
      env.scene.remove(cop.group, cuffs);
      if (hidden) hidden.group.visible = true;
      wagen?.setDoor(0);
      env.blink.style.opacity = '0'; me.visible = true; me.position.set(p0.x, y0, p0.z); relax();
    }, () => { env.fade.style.opacity = '1'; });
    return s;
  }

  /** Blickpunkt und Kamera lokal zum Gefängnis. */
  const roomShot = (c: { cx: number; cz: number }, x: number, y: number, z: number, tx: number, ty: number, tz: number, fov = 55): Shot => ({ x: c.cx + x, y: INTERIOR_Y + PRISON_FLOOR + y, z: c.cz + z, tx: c.cx + tx, ty: INTERIOR_Y + PRISON_FLOOR + ty, tz: c.cz + tz, fov });
  const Y = INTERIOR_Y + PRISON_FLOOR;
  const inCell = (c: { cx: number; cz: number }) => { const g = env.human().group; g.position.set(c.cx + MY_CELL.x + 0.25, Y, c.cz + MY_CELL.z + 0.35); g.rotation.y = 0; g.visible = true; };

  /** Sofort in die Zelle (geladener Spielstand, Tests, übersprungen). */
  function lockUp() {
    const c = env.prison();
    if (!c) return;
    env.dress('inmate'); relax(); inCell(c);
    c.rig.cellDoor(0); c.rig.sluice(0); c.rig.update(0, MY_CELL.x);
  }

  /** Einlieferung: Erkennungsfoto, Fingerabdruck, in Anstaltskleidung durch die Schleuse in die Zelle. */
  function intake(): CineScene | null {
    const c = env.prison();
    if (!c) return null;
    const { rig, cx, cz } = c, W = (x: number, z: number) => ({ x: cx + x, z: cz + z });
    const guard = ownRandom(() => createHuman({ ...WARDEN, skin: 0xd9a577, seed: 0.7 })), board = single('Namenstafel'), cuffs = single('Handschellen');
    env.scene.add(guard.group, board, cuffs);
    board.visible = cuffs.visible = false;
    const put = (h: Human, x: number, z: number, ry: number) => { h.group.position.set(cx + x, Y, cz + z); h.group.rotation.y = ry; };
    let flash = 0, me = env.human();
    const light = (dt: number) => { flash = Math.max(0, flash - dt * 3.4); env.flash.style.opacity = String(flash); rig.update(dt, me.group.position.x - cx); };
    const click = () => { flash = 0.9; env.sfx.shutter(); };
    const shoot = (k: number, dt: number, face: number) => { // vor der Messwand, Tafel vor der Brust
      turn(me.group, face, dt, 7); me.animate(0, dt); pose(me, ARMS.board, 1);
      const r = me.group.rotation.y, g = me.group.position; board.position.set(g.x + Math.sin(r) * 0.4, g.y + 1.22, g.z + Math.cos(r) * 0.4); board.rotation.y = r;
      guard.animate(0, dt); pose(guard, ARMS.reach, 1); light(dt);
      s.shot = roomShot(c, PHOTO_SPOT.x + 2.75 - k * 0.15, 1.6, PHOTO_SPOT.z + 0.95, PHOTO_SPOT.x, 1.35, PHOTO_SPOT.z, 46);
    };
    const gateX = WING_EDGE + 1.3, lane = -0.35, stop = W(MY_CELL.doorX, -1.35), inside = W(MY_CELL.doorX - 0.1, -3.3);
    const led = (dt: number, v: number) => { // Wärter schräg hinter dem Häftling, Hand am Arm
      pose(me, ARMS.front, 1); placeCuffs(cuffs, me);
      const r = me.group.rotation.y, q = me.group.position; guard.group.position.set(q.x - Math.sin(r) * 0.55 - Math.cos(r) * 0.42, Y, q.z - Math.cos(r) * 0.55 + Math.sin(r) * 0.42);
      turn(guard.group, r, dt, 9); guard.animate(v, dt); pose(guard, ARMS.hold, 1, 'L');
    };
    const s = script([
      { dur: 1.5, enter() { env.dress('own'); me = env.human(); relax(); me.group.visible = true; put(me, PHOTO_SPOT.x, PHOTO_SPOT.z, Math.PI / 2); put(guard, PHOTO_SPOT.x + 3.2, PHOTO_SPOT.z + 0.1, -Math.PI / 2); rig.sluice(0); board.visible = true; }, run(k, dt) { env.fade.style.opacity = String(1 - ease(0, 0.4, k)); if (k > 0.68 && k - dt / 1.5 <= 0.68) click(); shoot(k, dt, Math.PI / 2); } },
      { dur: 1.4, run(k, dt) { if (k > 0.62 && k - dt / 1.4 <= 0.62) click(); shoot(k, dt, Math.PI); } }, // Profil
      { dur: 2.3, enter() { board.visible = false; put(me, PRINT_SPOT.x, PRINT_SPOT.z, Math.PI); put(guard, PRINT_SPOT.x + 1.15, PRINT_SPOT.z + 0.1, -Math.PI / 2 - 0.5); }, run(k, dt) { // Finger für Finger auf den Scanner
        me.animate(0, dt); pose(me, [-0.8 - 0.06 * Math.sin(k * 26), 0.3, -0.5 + 0.06 * Math.sin(k * 26)], ease(0, 0.18, k), 'R'); me.group.getObjectByName('spine')!.rotation.x += 0.14;
        guard.animate(0, dt); pose(guard, ARMS.reach, ease(0.05, 0.25, k), 'R'); light(dt);
        s.shot = roomShot(c, -7.55, 1.8 - 0.12 * k, -3.6, PRINT_SPOT.x + 0.1, 1.12, -2.55, 50); env.fade.style.opacity = String(ease(0.88, 1, k));
      } },
      { dur: 1.3, enter() { env.dress('inmate'); me = env.human(); relax(); put(me, gateX + 1.6, lane, -Math.PI / 2); cuffs.visible = true; env.sfx.unlock(); rig.cellDoor(1); }, run(k, dt) { // umgezogen vor der Schleuse
        env.fade.style.opacity = String(1 - ease(0, 0.25, k)); go(me, W(gateX + 1.6, lane), W(gateX, lane), ease(0, 0.8, k), 1.5, dt, Y); led(dt, k < 0.8 ? 1.5 : 0); rig.sluice(ease(0.3, 1, k)); light(dt);
        s.shot = roomShot(c, WING_EDGE - 3.4, 1.75, 1.25, gateX, 1.15, lane, 50);
      } },
      { dur: 3.3, enter() { env.sfx.crash(0.1); }, run(k, dt) { // durch die Schleuse den Gang hinunter
        go(me, W(gateX, lane), stop, k, 1.7, dt, Y); led(dt, 1.7); rig.sluice(1 - ease(0.62, 0.95, k)); light(dt);
        const q = me.group.position; s.shot = roomShot(c, -14.6 - 0.5 * k, 1.75, 1.35 - 0.3 * k, q.x - cx, 1.15, q.z - cz, 50);
      } },
      { dur: 1.5, enter() { cuffs.visible = false; env.sfx.unlock(); }, run(k, dt) { // hinein
        go(me, stop, inside, ease(0, 0.9, k), 1.5, dt, Y); turn(guard.group, Math.PI, dt); guard.animate(0, dt); light(dt);
        s.shot = roomShot(c, -15.0, 1.7, 0.95, MY_CELL.doorX - 0.4, 1.15, -2.6, 50);
      } },
      { dur: 1.7, run(k, dt) { // Tür fällt zu, Schlüssel dreht sich
        const before = ease(0.05, 0.45, k - dt / 1.7), now = ease(0.05, 0.45, k); rig.cellDoor(1 - now); if (before < 0.98 && now >= 0.98) env.sfx.crash(1);
        turn(me.group, 0, dt, 5); me.animate(0, dt); guard.animate(0, dt); pose(guard, ARMS.reach, ease(0.45, 0.6, k) * (1 - ease(0.85, 1, k)), 'R'); light(dt);
        s.shot = roomShot(c, -15.0, 1.7, 0.95, MY_CELL.doorX - 0.4, 1.15, -2.6, 50);
      } },
    ], () => { env.scene.remove(guard.group, board, cuffs); env.flash.style.opacity = '0'; env.fade.style.opacity = '0'; lockUp(); }, () => {});
    env.fade.style.opacity = '1';
    return s;
  }

  /** Entlassung: Zellentür auf, eigene Sachen am Schreibtisch, draußen rollt das Tor auf und der Spieler geht hinaus. */
  function release(): CineScene | null {
    const c = env.prison();
    if (!c) return null;
    const { rig, cx, cz } = c, tray = single('Effektenkiste'), helper = ownRandom(() => createHuman({ ...WARDEN, skin: 0xd9a577, seed: 0.7 }));
    env.scene.add(tray, helper.group); tray.visible = helper.group.visible = false;
    let me = env.human();
    const p0 = { x: me.group.position.x, z: me.group.position.z }, door = { x: cx + MY_CELL.doorX - 0.1, z: cz - 3.0 }, out = { x: door.x, z: cz - 1.2 }, g = env.gateAt;
    const cell = (dt: number) => { rig.update(dt, MY_CELL.x); s.shot = roomShot(c, -15.0, 1.7, 0.95, MY_CELL.doorX - 0.5, 1.15, -2.5, 50); };
    let outside = false;
    const leave = () => { if (!outside) { outside = true; env.scene.remove(tray, helper.group); env.dress('own'); me = env.human(); rig.cellDoor(0); env.leave(); } };
    const s = script([
      { dur: 1.3, run(k, dt) { rig.patrol('coming', dt); go(me, p0, door, ease(0, 0.9, k), 1.3, dt, Y); cell(dt); } },
      { dur: 0.9, enter() { env.sfx.unlock(); env.sfx.crash(0.15); }, run(k, dt) { rig.patrol('watch', dt); rig.cellDoor(ease(0, 0.9, k)); turn(me.group, 0, dt); me.animate(0, dt); cell(dt); } },
      { dur: 1.2, run(k, dt) { rig.patrol('watch', dt); go(me, door, out, k, 1.5, dt, Y); cell(dt); env.fade.style.opacity = String(ease(0.6, 1, k)); } },
      { dur: 2.8, enter() { // Schreibtisch: Effektenkiste, wieder in eigener Kleidung
        env.dress('own'); me = env.human(); me.group.position.set(cx + 4.6, Y, cz + 1.2); me.group.rotation.y = Math.PI; tray.position.set(cx + 4.6, Y + 0.77, cz + 0.62); tray.visible = helper.group.visible = true;
        helper.group.position.set(cx + 3.25, Y, cz + 0.2); helper.group.rotation.y = 0.9;
      }, run(k, dt) {
        env.fade.style.opacity = String(Math.max(1 - ease(0, 0.18, k), ease(0.86, 1, k))); rig.update(dt, 4.6);
        me.animate(0, dt); const grab = ease(0.15, 0.3, k) * (1 - ease(0.72, 0.85, k)); pose(me, [-0.75 - 0.12 * Math.sin(k * 20), 0.1, -0.75], grab); me.group.getObjectByName('spine')!.rotation.x += 0.2 * grab;
        helper.animate(0, dt); pose(helper, ARMS.reach, ease(0, 0.1, k) * (1 - ease(0.3, 0.45, k)), 'L');
        s.shot = roomShot(c, 6.4, 1.75, -0.7 - 0.2 * k, 4.4, 1.05, 0.9, 50);
      } },
      { dur: 1.7, enter() { leave(); env.gate(0); me.group.position.set(g.x, env.ground(g.x, g.z - 4.2), g.z - 4.2); me.group.rotation.y = 0; env.sfx.crash(0.2); }, run(k, dt) { // vor dem Tor
        env.fade.style.opacity = String(1 - ease(0, 0.3, k)); env.gate(ease(0.1, 1, k)); me.animate(0, dt); film(k * 0.3);
      } },
      { dur: 3.2, run(k, dt) { const a = { x: g.x, z: g.z - 4.2 }, b = { x: g.x, z: g.z + 1.9 }; go(me, a, b, k, 1.9, dt, env.ground(me.group.position.x, me.group.position.z, me.group.position.y + 0.5)); film(0.3 + k * 0.7); } },
    ], () => { leave(); env.gate(null); env.fade.style.opacity = '0'; }, () => { leave(); me.group.position.set(g.x, env.ground(g.x, g.z + 1.9), g.z + 1.9); me.group.rotation.y = 0; });
    /** Draußen: von der Straße aufs Tor, der Spieler kommt entgegen. */
    const film = (k: number) => { const y = env.ground(g.x, g.z + 4); s.shot = { x: g.x + 2.6 - k * 0.8, y: y + 1.6, z: g.z + 7.4 + k * 0.8, tx: g.x, ty: y + 1.7 - 0.4 * k, tz: g.z - 1 + k * 2, fov: 55 }; };
    return s;
  }

  // ---- Ausbruch: Säge in der Hand, Funken am Gitter
  let saw: THREE.Group | null = null, sawT = 0;
  /** In der Haft je Bild (nach der Figuren-Animation): `on` = F gehalten. Die Figur tritt ans Gitter und sägt. */
  function sawing(on: boolean, dt: number) {
    const c = env.prison(), h = env.human();
    if (!c) return;
    if (!on) { if (saw?.parent) { saw.removeFromParent(); h.hold(null); } return; }
    const g = h.group, tx = c.cx + SAW_SPOT.x, tz = c.cz + SAW_SPOT.z, dx = tx - g.position.x, dz = tz - g.position.z, d = Math.hypot(dx, dz), step = Math.min(d, 3 * dt);
    if (d > 0.06) { g.position.x += (dx / d) * step; g.position.z += (dz / d) * step; }
    turn(g, 0, dt, 10);
    if (!saw) saw = single('Eisensaege');
    if (!saw.parent) h.hold(saw);
    sawT += dt * 11;
    const q = Math.sin(sawT);
    pose(h, [-1.15 + 0.14 * q, 0.02, -0.62 - 0.26 * q], 1, 'R'); pose(h, [-1.25, 0.1, -0.5], 1, 'L');
    if (d < 0.3 && q > 0.6 && Math.random() < dt * 14) env.sparks(c.cx + SAW_SPOT.x - 0.15, Y + 1.25, c.cz - BARS_Z, 2);
  }

  return { arrest, intake, release, lockUp, sawing };
}
export type Custody = ReturnType<typeof createCustody>;
