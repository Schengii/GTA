/** Zwischenanimationen (Einsteigen, Türen, Festnahme, Sturz, Aufwachen); aus `main.ts` ausgelagert. */
import * as THREE from 'three';
import { gearGeometry, gearMat } from '../traffic/gearModels';
import type { Human } from '../npc/human';
import type { Vehicle } from '../vehicles/vehicle';
import { angleDelta } from '../util/angle';

export interface Cine { kind: 'car' | 'exit' | 'door' | 'fade' | 'bust' | 'fall' | 'wake' | 'jailIn' | 'release' | 'freed'; veh?: Vehicle; t: number; dur: number; sx: number; sz: number; tx: number; tz: number; face: number; done: () => void; faded: boolean }
export interface CineStart { kind: Cine['kind']; tx?: number; tz?: number; face?: number; done: () => void; veh?: Vehicle; from?: { x: number; z: number } }

export interface CineEnv {
  scene: THREE.Object3D;
  /** Laden am Eingang (für das Türblatt). */
  shopAt(x: number, z: number): { x: number; z: number; nx: number; nz: number } | undefined;
  groundHeight(x: number, z: number, hint?: number): number;
  player: THREE.Object3D;
  human(): Pick<Human, 'animate' | 'crouch' | 'handsUp' | 'kneel' | 'fall'> & { grip?: Human['grip'] };
  health(): number;
  interior(): boolean;
  /** Schwarzblende und Blaulicht-Blitz (nur `style.opacity` wird gesetzt). */
  fade: { style: { opacity: string } };
  blink: { style: { opacity: string } };
  hint: { textContent: string | null };
  keys: Set<string>;
  stopDrag(): void;
  door(open: boolean): void;
}

export function createCine(env: CineEnv) {
  const { player } = env;
  let cine: Cine | null = null;
  /** Türen, die nach dem Ein- oder Aussteigen noch zufallen. */
  const closingDoors: { v: Vehicle; k: number }[] = [];
  /** Türblatt für die Eintritts-Animation: schwingt am Ladeneingang nach außen auf. */
  const animDoor = new THREE.Group();
  const animDoorPivot = new THREE.Group();
  {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 0.08), new THREE.MeshLambertMaterial({ color: 0x5a7fa6 }));
    leaf.position.set(0.6, 1.2, 0);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.2), new THREE.MeshLambertMaterial({ color: 0xd8d8d8 }));
    handle.position.set(1.05, 1.1, 0);
    animDoorPivot.add(leaf, handle);
    animDoorPivot.position.x = -0.6;
    animDoor.add(animDoorPivot);
    animDoor.visible = false;
    env.scene.add(animDoor);
  }
  let fineDoor = false;
  const placeAnimDoor = (tx: number, tz: number) => {
    const leaf = fineDoor ? null : gearGeometry('Tuerblatt', 0x4d5a63);
    if (leaf) { fineDoor = true; animDoorPivot.clear(); animDoorPivot.add(new THREE.Mesh(leaf, gearMat)); }
    const sh = env.shopAt(tx, tz);
    if (!sh) { animDoor.visible = false; return; }
    animDoor.position.set(sh.x - sh.nx * 0.82, env.groundHeight(sh.x, sh.z), sh.z - sh.nz * 0.82);
    animDoor.rotation.y = Math.atan2(sh.nx, sh.nz);
    animDoor.visible = true;
  };
  const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function start(o: CineStart) {
    if (cine) return;
    const sx = o.from?.x ?? player.position.x, sz = o.from?.z ?? player.position.z, tx = o.tx ?? sx, tz = o.tz ?? sz;
    const dist = Math.hypot(tx - sx, tz - sz);
    cine = { kind: o.kind, t: 0, dur: o.kind === 'fade' ? 0.45 : o.kind === 'bust' ? 3.2 : o.kind === 'jailIn' ? 2.4 : o.kind === 'release' ? 2.0 : o.kind === 'freed' ? 1.8 : o.kind === 'fall' ? 1.15 : o.kind === 'wake' ? 1.8 : Math.max(0.35, Math.min(0.8, dist / 4.5 + 0.2)), sx, sz, tx, tz, face: o.face ?? player.rotation.y, done: o.done, veh: o.veh, faded: false };
    env.stopDrag();
    env.keys.clear();
    if (o.kind === 'door' || o.kind === 'exit') env.door(true); else if (o.kind === 'fade') env.door(false);
    if (o.kind === 'door') placeAnimDoor(tx, tz); else animDoor.visible = false;
    if (o.kind === 'exit') { player.position.set(sx, env.groundHeight(sx, sz, player.position.y + 0.5), sz); player.visible = true; }
    if (o.kind === 'jailIn' || o.kind === 'freed') env.fade.style.opacity = '1'; // beginnt schwarz und blendet auf
  }

  function update(dt: number) {
    const c = cine!;
    const human = env.human();
    if (env.health() <= 0 && c.kind !== 'fall') { cine = null; env.fade.style.opacity = '0'; return; }
    c.t += dt;
    env.hint.textContent = '';
    const k = Math.min(1, c.t / c.dur);
    if (c.kind !== 'fade') { // zum Ziel gehen
      const walk = Math.min(1, k / 0.75);
      player.position.x = c.sx + (c.tx - c.sx) * walk; player.position.z = c.sz + (c.tz - c.sz) * walk;
      if (!env.interior()) player.position.y = env.groundHeight(player.position.x, player.position.z, player.position.y + 0.5);
      const mv = Math.atan2(c.tx - c.sx, c.tz - c.sz);
      player.rotation.y += angleDelta(player.rotation.y, k < 0.75 && Math.hypot(c.tx - c.sx, c.tz - c.sz) > 0.3 ? mv : c.face) * Math.min(1, dt * 14);
      human.animate(k < 0.75 ? 3 : 0, dt);
      if (c.kind === 'car') { // Tür auf, hineinbeugen
        human.crouch(k > 0.6 ? (k - 0.6) / 0.4 * 0.7 : 0);
        c.veh?.setDoor(ss(0.2, 0.55, k));
      } else if (c.kind === 'bust') { // Festnahme: Hände hoch (Waffenarm), in die Knie, Beamte stehen rundum
        // Hände hoch, auf die Knie, Handschellen (Hände vor dem Körper, Kopf gesenkt), Abblenden zur Zelle
        const cuffed = ss(0.5, 0.64, k);
        human.handsUp(ss(0, 0.14, k) * (1 - cuffed));
        human.kneel(ss(0.2, 0.45, k));
        human.grip?.(cuffed);
        human.crouch(0.25 * cuffed);
        env.blink.style.opacity = String(0.25 + 0.25 * Math.sin(c.t * 14));
        env.fade.style.opacity = String(ss(0.82, 1, k));
      } else if (c.kind === 'jailIn') { // Wache führt in die Zelle: Aufblenden, Gang zum Bett, Zellentür fällt zu
        human.grip?.(1 - ss(0.7, 0.95, k));
        human.crouch(0.12 * (1 - ss(0.6, 0.9, k)));
        env.fade.style.opacity = String(1 - ss(0, 0.35, k));
      } else if (c.kind === 'release') { // Tür auf, zum Ausgang gehen, Abblenden
        human.grip?.(0);
        env.fade.style.opacity = String(ss(0.55, 1, k));
      } else if (c.kind === 'freed') { // draußen: Aufblenden, ein paar Schritte vom Tor weg
        env.fade.style.opacity = String(1 - ss(0, 0.4, k));
      } else if (c.kind === 'fall') { // Tod: bricht zusammen, bleibt liegen
        human.fall(ss(0, 0.8, k));
      } else if (c.kind === 'wake') { // Aufwachen nach dem Krankenhaus: liegt, richtet sich auf
        human.fall(1 - ss(0.25, 0.95, k));
        env.fade.style.opacity = String(Math.max(0, 1 - k * 2.2));
      } else if (c.kind === 'exit') { // Tür auf, aufstehen, Tür zu
        human.crouch(0.7 * (1 - ss(0, 0.35, k)));
        c.veh?.setDoor(k < 0.5 ? ss(0, 0.25, k) : 1 - ss(0.65, 0.95, k));
      }
    }
    if (c.kind === 'door') animDoorPivot.rotation.y = -1.75 * Math.min(1, Math.max(0, (k - 0.05) / 0.4));
    if ((c.kind === 'door' || c.kind === 'fade') && !c.faded && k > (c.kind === 'fade' ? 0.35 : 0.55)) { c.faded = true; env.fade.style.opacity = '1'; }
    if (c.t >= c.dur) {
      cine = null;
      animDoor.visible = false;
      if (c.kind === 'bust') { env.blink.style.opacity = '0'; human.handsUp(0); human.kneel(0); human.grip?.(0); human.crouch(0); } // das Schwarz bleibt: die Zelle blendet auf
      if (c.kind === 'jailIn' || c.kind === 'freed') env.fade.style.opacity = '0';
      if (c.kind === 'wake') { human.fall(0); env.fade.style.opacity = '0'; }
      c.done();
      if (c.veh) { if (c.kind === 'car') closingDoors.push({ v: c.veh, k: 1 }); else c.veh.setDoor(0); }
      human.crouch(0);
      if (c.faded) env.fade.style.opacity = '0'; // Überblendung wieder auf
    }
  }

  /** Zwischenanimation abbrechen (Teleport, Tod, Menüwechsel): Überblendung und Türen zurücksetzen. */
  function cancel() {
    const human = env.human();
    animDoor.visible = false;
    env.blink.style.opacity = '0'; human.handsUp(0); human.kneel(0); human.grip?.(0);
    if (cine?.kind === 'wake') human.fall(0);
    if (cine?.veh) cine.veh.setDoor(0);
    cine = null;
    env.fade.style.opacity = '0';
    human.crouch(0);
  }

  function updateDoors(dt: number) {
    for (let i = closingDoors.length - 1; i >= 0; i--) {
      const d = closingDoors[i];
      d.k -= dt * 4;
      d.v.setDoor(Math.max(0, d.k));
      if (d.k <= 0) closingDoors.splice(i, 1);
    }
  }

  return { get current() { return cine; }, start, update, cancel, updateDoors };
}
