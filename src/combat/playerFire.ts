/**
 * Schießen des Spielers (aus main.ts ausgelagert): Waffe zu Fuß mit Fadenkreuz-Zielhilfe, aus dem Auto (vorn oder seitlich,
 * Arm mit Waffe am Fenster), Granate werfen, Kanone des Kampfpanzers und das rote Fadenkreuz bei erfasstem Ziel.
 * Zustand und Abhängigkeiten kommen über ein Env-Objekt aus Gettern und Rückrufen.
 */
import * as THREE from 'three';
import { gearGeometry, gearMat } from '../traffic/gearModels';
import type { Bullets } from './bullets';
import type { Grenades } from './grenades';
import type { Loadout, WeaponId, WeaponSpec } from './weapons';
import { QUIET_ALARM, modSpec, quiet } from './mods';
import { Recoil, stance } from './recoil';
import { weaponMesh } from './models';
import { TANK_RANGE, TANK_RELOAD, TANK_SHELL_SPEED, shellImpact, turnTurret } from './tankGun';
import type { Vehicle } from '../vehicles/vehicle';
import { type DriveByAim, driveByAim, driveByMuzzle } from './driveBy';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import type { Particles } from '../render/particles';
import type { Sfx } from '../audio/sfx';
import type { PedestrianManager } from '../npc/pedestrians';

type V3 = { x: number; y: number; z: number };
type Dir = { dx: number; dy: number; dz: number };

export interface PlayerFireEnv {
  camera: THREE.Camera;
  scene: THREE.Scene;
  bullets: Bullets;
  grenades: Grenades;
  particles: Particles;
  sfx: Sfx;
  pedestrians: PedestrianManager;
  loadout: Loadout;
  city: ChunkManager;
  vehicles: Vehicle[];
  player: () => THREE.Object3D;
  driving: () => Vehicle | null;
  indoors: () => boolean;
  /** Zielt der Spieler (G oder rechte Maustaste)? */
  gunDown: () => boolean;
  /** Abzug (G oder linke Maustaste) gehalten? */
  triggerDown: () => boolean;
  /** Freies Zielen aus dem Auto (rechte Maustaste oder rechter Stick): Schuss in Blickrichtung aus dem passenden Fenster. */
  carAim: () => boolean;
  /** Kamerawinkel (Kamera sitzt bei yaw, blickt nach yaw + π). */
  yaw: () => number;
  aimAssist: (fx: number, fz: number, ox: number, oy: number, oz: number, cone?: number) => Dir | null;
  crosshairAssist: (cam: V3, dir: V3, muzzle: V3) => (Dir & V3) | null;
  crosshairPoint: (cam: V3, dir: V3, far?: number) => V3;
  shotHeard: (x: number, z: number, muffled?: boolean) => boolean;
  /** Schuss gezählt und Fahndung je nach Lautstärke. */
  onShot: (crime: number, muffled: boolean) => void;
  /** Geduckt? Zielt mit der rechten Maustaste (sonst aus der Hüfte)? */
  crouched: () => boolean;
  aimed: () => boolean;
  /** Rückstoß an der Figur (0..1) und ausgeworfene Hülse. */
  kick: (k: number) => void;
  casing: (id: WeaponId, x: number, y: number, z: number, fx: number, fz: number) => void;
  /** Marktstände merken sich Schüsse (Händler ducken sich). */
  noteShot: (x: number, z: number) => void;
  /** Granatwurf erhöht die Fahndung. */
  crime: (n: number) => void;
  /** Hemdfarbe des Spielers für den Arm am Autofenster. */
  sleeve?: () => number;
  recoil: (t: number) => void;
  shake: (t: number) => void;
  /** Panzergranate im Flug: schlägt nach t Sekunden bei (x, y, z) ein. */
  shell: (s: { t: number; x: number; y: number; z: number; byPlayer: boolean }) => void;
}

export function createPlayerFire(env: PlayerFireEnv) {
  const { camera, bullets, particles, sfx, pedestrians, loadout, city, vehicles } = env;
  const aimDir = new THREE.Vector3(), recoil = new Recoil();
  /** Schussrichtung aus dem Auto relativ zur Fahrtrichtung: 0 = vorn, -1 = links (Z), 1 = rechts (C). */
  let carFireSide = 0;
  /** Schießender Arm samt Waffe, der beim Schuss aus dem Autofenster ragt. */
  const carArm = new THREE.Group();
  {
    const bx = (w: number, h: number, d: number, c: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); carArm.add(m); };
    bx(0.2, 0.2, 0.4, 0xd9531e, 0, 0, 0.1); // Ärmel
    bx(0.13, 0.13, 0.4, 0xf0c8a0, 0, 0, 0.45); // Unterarm und Hand
    carArm.visible = false;
  }
  /** Arm aus Blender, Ärmel in der Farbe der Kleidung (0 = noch der einfache). */
  let sleeve = 0, armMesh: THREE.Mesh | null = null;
  function dressArm() {
    const want = env.sleeve?.() ?? 0xd9531e, g = want === sleeve ? null : gearGeometry('Fahrerarm', want);
    if (!g) return;
    sleeve = want;
    if (armMesh) { armMesh.geometry = g; return; }
    carArm.clear(); carArm.add(armMesh = new THREE.Mesh(g, gearMat)); if (carGun) carArm.add(carGun.mesh);
  }
  /** Waffe in der Hand des Arms (dasselbe Modell wie zu Fuß, Lauf entlang +z). */
  let carGun: { key: string; mesh: THREE.Mesh } | null = null;
  let carArmT = 0;
  /** Freies Zielen im Auto: Fenster und Armwinkel aus der Blickrichtung (null = feste Seite über Z/C). */
  let freeAim: DriveByAim | null = null;
  /** Kampfpanzer: Nachladezeit der Kanone. */
  let tankCd = 0;
  const tankMuzzle = new THREE.Vector3();
  /** Einschlagmarkierung der Kanone: Ring am Boden (rot = bereit, grau = lädt nach), nur im Panzer sichtbar. */
  const markMat = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 28).rotateX(-Math.PI / 2), markMat);
  mark.add(new THREE.Mesh(new THREE.CircleGeometry(0.16, 12).rotateX(-Math.PI / 2), markMat));
  mark.visible = false; mark.renderOrder = 5;
  env.scene.add(mark);

  /** Einschlag entlang des Rohrs: Abstand und Punkt (Mündung bei tankMuzzle). */
  function aimPoint(v: Vehicle, dx: number, dz: number) {
    v.muzzle!.getWorldPosition(tankMuzzle);
    const { x: mx, y: my, z: mz } = tankMuzzle;
    const targets = vehicles.filter((o) => o !== v && !o.wrecked && Math.hypot(o.x - mx, o.z - mz) < TANK_RANGE + 6).map((o) => ({ x: o.x, z: o.z, r: o.spec.width * 0.6 }));
    const t = shellImpact(mx, my, mz, dx, dz, TANK_RANGE, (len) => city.rayHit({ ox: mx, oy: my, oz: mz, dx, dy: 0, dz }, len)?.t ?? null, targets, (x, z) => groundHeight(x, z, my));
    const ix = mx + dx * t, iz = mz + dz * t, gy = groundHeight(ix, iz, my);
    return { t, mx, my, mz, ix, iz, gy, iy: Math.max(gy + 0.4, my - 0.6) };
  }

  function showCarArm() {
    const driving = env.driving();
    if (!driving) return;
    const sp = driving.spec;
    if (carArm.parent !== driving.group) driving.group.add(carArm);
    dressArm();
    const mods = loadout.mods[loadout.current], key = loadout.current + (mods ?? '');
    if (carGun?.key !== key) {
      if (carGun) carArm.remove(carGun.mesh);
      carGun = { key, mesh: weaponMesh(loadout.current, mods) };
      carGun.mesh.rotation.x = -Math.PI / 2; carGun.mesh.position.set(0, 0.02, 0.64);
      carArm.add(carGun.mesh);
    }
    // Fahrzeug-lokal: +z vorn, -x rechts
    const side = freeAim ? freeAim.side : carFireSide;
    if (side === 0) { carArm.position.set(0.35, 1.05, sp.length / 2 - 0.9); carArm.rotation.y = freeAim ? freeAim.rel : 0; }
    else { carArm.position.set(-side * (sp.width / 2 - 0.1), 1.0, 0.3); carArm.rotation.y = freeAim ? freeAim.rel : -side * Math.PI / 2; }
    carArm.visible = true; carArmT = Math.max(carArmT, 0.22);
  }

  /** Schuss mit der gewählten Waffe: bei Schrot mehrere Kugeln, jede mit eigener Streuung (Kegel). */
  function fireWeapon(id: WeaponId, base: WeaponSpec) {
    const player = env.player(), driving = env.driving(), indoors = env.indoors(), spec = modSpec(loadout, id, base);
    pedestrians.alarm(player.position.x, player.position.z, quiet(loadout, id) ? QUIET_ALARM : 40, 5); // Schüsse: Passanten fliehen
    // Aus dem Auto: Schuss in Fahrtrichtung oder seitlich aus dem Fenster, größerer Zielassistent
    const hs = driving ? Math.sin(driving.heading) : 0, hc = driving ? Math.cos(driving.heading) : 0;
    const fx = driving ? (carFireSide === 0 ? hs : -carFireSide * hc) : Math.sin(player.rotation.y);
    const fz = driving ? (carFireSide === 0 ? hc : carFireSide * hs) : Math.cos(player.rotation.y);
    const off = driving ? (carFireSide === 0 ? driving.spec.length / 2 : driving.spec.width / 2) + 0.5 : 0.7;
    const bx0 = driving ? driving.x : player.position.x, bz0 = driving ? driving.z : player.position.z;
    const mx = bx0 + fx * off, my = (driving ? driving.group.position.y + 1.2 : player.position.y + 1.35), mz = bz0 + fz * off;
    let bx = fx, bz = fz, by = 0;
    if (driving && freeAim) { // freies Zielen: Mündung am gewählten Fenster, Ziel unter dem Fadenkreuz (nach hinten begrenzt)
      const d = freeAimShot(driving, freeAim);
      fireFrom(id, spec, d.mx, d.my, d.mz, d.bx, d.by, d.bz, d.bx, d.bz, 0.8 * (1 + recoil.bloom));
      return;
    }
    if (!driving && !indoors) { // Zu Fuß: Ziel unter dem Fadenkreuz (Kamerastrahl), Zielhilfe nur in einem engen Kegel darum
      camera.getWorldDirection(aimDir);
      const muzzle = { x: mx, y: my, z: mz };
      const lock = env.crosshairAssist(camera.position, aimDir, muzzle);
      if (lock) { bx = lock.dx; by = lock.dy; bz = lock.dz; }
      else {
        const t = env.crosshairPoint(camera.position, aimDir, Math.max(90, spec.speed * spec.life)); // Scharfschützengewehr: ganze Reichweite
        const l = Math.hypot(t.x - mx, t.y - my, t.z - mz) || 1;
        bx = (t.x - mx) / l; by = (t.y - my) / l; bz = (t.z - mz) / l;
        if (bx * fx + bz * fz < 0.2) { bx = fx; bz = fz; by = 0; } // Punkt hinter der Figur (Wand direkt neben der Kamera): geradeaus
      }
    } else {
      const assist = env.aimAssist(fx, fz, mx, my, mz, driving ? 0.35 : 0.3);
      if (assist) { bx = assist.dx; bz = assist.dz; by = assist.dy; }
    }
    fireFrom(id, spec, mx, my, mz, bx, by, bz, fx, fz, (!driving && env.gunDown() ? 0.45 * stance(id, env.crouched(), env.aimed()) : 1) * (1 + recoil.bloom)); // Zielen: deutlich weniger Streuung; geduckt ruhiger, bei Dauerfeuer wächst sie
  }

  /** Mündung und Richtung beim freien Zielen aus dem Auto. */
  function freeAimShot(v: Vehicle, aim: DriveByAim) {
    const m = driveByMuzzle(aim.side, aim.rel, v.spec.width, v.spec.length);
    const s = Math.sin(v.heading), c = Math.cos(v.heading);
    const mx = v.x + c * m.x + s * m.z, mz = v.z - s * m.x + c * m.z, my = v.group.position.y + 1.15;
    camera.getWorldDirection(aimDir);
    const muzzle = { x: mx, y: my, z: mz };
    const lock = env.crosshairAssist(camera.position, aimDir, muzzle);
    let bx: number, by: number, bz: number;
    if (lock) { bx = lock.dx; by = lock.dy; bz = lock.dz; }
    else {
      const t = env.crosshairPoint(camera.position, aimDir);
      const l = Math.hypot(t.x - mx, t.y - my, t.z - mz) || 1;
      bx = (t.x - mx) / l; by = (t.y - my) / l; bz = (t.z - mz) / l;
    }
    // Waagerecht nie weiter nach hinten als erlaubt und nicht quer durch den Wagen (Versatz zwischen Kamera und Fenster): dann Blickrichtung
    const h = Math.hypot(bx, bz) || 1, lim = driveByAim(v.heading, bx / h, bz / h);
    if (lim.clamped || lim.side !== aim.side) { bx = aim.dx * h; bz = aim.dz * h; }
    return { mx, my, mz, bx, by: Math.max(-0.6, Math.min(0.6, by)), bz };
  }

  /** Feuert alle Kugeln eines Schusses mit Streuung (k: Faktor auf die Streuung) und zeigt Mündungsfeuer, Rückstoß, Fahndung. */
  function fireFrom(id: WeaponId, spec: WeaponSpec, mx: number, my: number, mz: number, bx: number, by: number, bz: number, fx: number, fz: number, aimK: number) {
    const player = env.player(), driving = env.driving(), muffled = quiet(loadout, id);
    for (let i = 0; i < spec.pellets; i++) {
      const a = (Math.random() - 0.5) * 2 * spec.spread * aimK, e = (Math.random() - 0.5) * 2 * spec.spread * 0.6 * aimK;
      const c = Math.cos(a), s = Math.sin(a);
      const b = bullets.fire(mx, my, mz, bx * c - bz * s, by + e, bx * s + bz * c, spec.speed, spec.damage, 'player', spec.life);
      if (id === 'rpg') b.rocket = true;
    }
    if (driving) showCarArm();
    sfx.shot(spec.sound);
    if (muffled) particles.emit(mx, my, mz, bx * 1.4, 0.4, bz * 1.4, 0xc4c4c4, 0.14, 0.4, 0.9, 0.35); // Schalldämpfer: ein Rauchfähnchen statt Mündungsfeuer
    else { env.noteShot(player.position.x, player.position.z); particles.flash(mx, my, mz); }
    env.casing(id, mx, my, mz, fx, fz);
    const heavy = id === 'rpg' || id === 'shotgun' || id === 'autoshot' || id === 'sniper' || id === 'dmr' || id === 'revolver';
    if (heavy && !muffled) particles.flash(mx + fx * 0.3, my, mz + fz * 0.3);
    if (!env.indoors()) recoil.shot(id, driving ? 0.5 : stance(id, env.crouched(), env.aimed()), Math.random()); // zieht das Ziel hoch
    env.kick(heavy ? 1 : 0.45);
    if (id === 'rpg') for (let i = 0; i < 6; i++) particles.smoke(mx - bx * 0.8 + (Math.random() - 0.5) * 0.6, mz - bz * 0.8 + (Math.random() - 0.5) * 0.6, my + (Math.random() - 0.3) * 0.4, 0x8a8a8a); // Rückstoßwolke
    env.recoil(id === 'rpg' ? 0.3 : id === 'sniper' ? 0.12 : heavy ? 0.08 : 0.03);
    env.onShot(env.shotHeard(player.position.x, player.position.z, muffled) ? (heavy ? 0.4 : 0.15) : 0, muffled); // Schüsse fallen in der Stadt oder vor Zeugen auf
  }

  function throwGrenade() {
    const player = env.player();
    const fx = Math.sin(player.rotation.y), fz = Math.cos(player.rotation.y);
    env.grenades.throw(player.position.x + fx * 0.6, player.position.y + 1.6, player.position.z + fz * 0.6, fx, fz, 15);
    env.crime(0.5);
  }

  /** Panzer: Turm folgt der Kamera (Maus), Abzug feuert die Kanone (Einschlag an Wand, Fahrzeug oder Gelände). */
  function updateTankGun(dt: number, v: Vehicle) {
    const tur = v.turret!;
    tankCd = Math.max(0, tankCd - dt);
    tur.rotation.y = turnTurret(tur.rotation.y, v.heading, env.yaw() + Math.PI, dt).yaw;
    const a = v.heading + tur.rotation.y, dx = Math.sin(a), dz = Math.cos(a);
    const p = aimPoint(v, dx, dz);
    mark.visible = !v.wrecked;
    const back = Math.max(0, p.t - 1.2); // vor die Wand bzw. das Ziel, nicht in den Mauerfuß
    const bx = p.mx + dx * back, bz = p.mz + dz * back;
    mark.position.set(bx, groundHeight(bx, bz, p.my) + 0.08, bz);
    mark.scale.setScalar(1 + p.t / 60);
    markMat.color.setHex(tankCd > 0 ? 0x9a9a9a : 0xff3b30);
    if (!env.triggerDown() || tankCd > 0 || v.wrecked) return;
    tankCd = TANK_RELOAD;
    const { t, mx, my, mz, ix, iz, iy } = p;
    bullets.fire(mx, my, mz, dx, (iy - my) / Math.max(1, t), dz, TANK_SHELL_SPEED, 0, 'player', t / TANK_SHELL_SPEED);
    env.shell({ t: t / TANK_SHELL_SPEED, x: ix, y: iy, z: iz, byPlayer: true });
    sfx.shot('boom'); particles.flash(mx, my, mz); particles.sparks(mx, my, mz, 10);
    for (let k = 0; k < 5; k++) particles.smoke(mx + dx * k * 0.5, mz + dz * k * 0.5, my, 0x9a9a92);
    v.vx -= dx * 1.2; v.vz -= dz * 1.2; // Rückstoß
    env.shake(0.25); env.recoil(0.15);
    pedestrians.alarm(mx, mz, 80, 8);
    env.onShot(env.shotHeard(mx, mz) ? 0.6 : 0, false);
  }

  /** Je Bild: Arm im Auto ausblenden, Seite aus Z/C, rotes Fadenkreuz, wenn die Zielhilfe ein Ziel erfasst. */
  function update(dt: number, side: number, reticle: HTMLElement | null, aiming: boolean) {
    const driving = env.driving();
    if (!driving || driving.spec.kind !== 'tank') mark.visible = false;
    carFireSide = side;
    freeAim = null;
    if (driving && env.carAim()) { // freies Zielen: Arm hält die Waffe aus dem Fenster in Blickrichtung
      camera.getWorldDirection(aimDir);
      const h = Math.hypot(aimDir.x, aimDir.z) || 1;
      freeAim = driveByAim(driving.heading, aimDir.x / h, aimDir.z / h);
      carArmT = Math.max(carArmT, 0.15);
      showCarArm();
    }
    if ((carArmT > 0 && (carArmT -= dt) <= 0) || !driving) carArm.visible = false;
    if (!reticle) return;
    if (driving && freeAim) {
      const d = freeAimShot(driving, freeAim);
      reticle.classList.toggle('lock', !!env.crosshairAssist(camera.position, aimDir, { x: d.mx, y: d.my, z: d.mz }));
      reticle.classList.toggle('blocked', freeAim.clamped);
    } else if (aiming && loadout.current !== 'grenade') {
      camera.getWorldDirection(aimDir);
      const p = env.player().position, f = env.player().rotation.y;
      reticle.classList.toggle('lock', !!env.crosshairAssist(camera.position, aimDir, { x: p.x + Math.sin(f) * 0.7, y: p.y + 1.35, z: p.z + Math.cos(f) * 0.7 }));
    } else reticle.classList.remove('lock');
    if (!freeAim) reticle.classList.remove('blocked');
  }

  return { recoil, fireWeapon, throwGrenade, updateTankGun, update, get carFireSide() { return carFireSide; }, get tankCd() { return tankCd; } };
}
