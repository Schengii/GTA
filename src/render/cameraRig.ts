/** Verfolgerkamera: zu Fuß, im Fahrzeug, in Bahn und Flugzeug, im Innenraum; hält Abstand zu Hauswänden und Karosserien (aus main.ts ausgelagert). */
import type * as THREE from 'three';
import { groundHeight } from '../world/city';
import type { ChunkManager } from '../world/chunkManager';
import { INTERIOR_Y, ROOM, ROOM_VIEW, clampToRoom, type RoomView } from '../world/interiorLayout';
import { TRAM_TOTAL } from '../world/tramRoute';
import { pullCameraOut, pullOutOfCrowns, type ClipBox } from './cameraClip';
import { angleDelta } from '../util/angle';
import type { Aircraft } from '../vehicles/aircraft';
import type { Vehicle } from '../vehicles/vehicle';

/** Abstand zur Hauswand, kürzester Abstand zum Drehpunkt, Tempo beim Zurückgleiten (m/s). */
export const CAM_WALL_GAP = 0.35, CAM_MIN_REACH = 0.6, CAM_EASE_OUT = 8;
/** Zu Fuß dicht an der Wand: unter diesem waagerechten Abstand zur Figur hebt sich die Kamera (m je m), damit sie über den Kopf blickt statt nur den Rücken zu zeigen. */
export const CAM_LIFT_FROM = 2.6, CAM_LIFT = 0.5;
/** So lange (s) nach der letzten Mausbewegung schwenkt die Kamera nicht von selbst hinter Fahrzeug oder Fluggerät zurück. */
export const MOUSE_LOOK_HOLD = 1.5;
/** Zielen aus dem Auto: Drehpunkt so weit über dem Dach (m) und Grundabstand der Kamera (m, plus halbe Fahrzeuglänge). */
/** Zielfernrohr: so viel Neigung (rad) weniger als die Schulterkamera, damit die übliche Neigung waagerecht durchs Fernrohr blickt. */
export const SCOPE_PITCH = 0.3;
/** Ego-Ansicht: Augenhöhe zu Fuß (m, geduckt um 0,45 weniger) und Vorsprung vor der Körperachse (Hals bleibt aus dem Bild), Höhe und Vorsprung der Flugzeugkanzel. */
export const EGO_EYE_FOOT = 1.72, EGO_FORWARD = 0.15;
export const CAR_AIM_ABOVE = 0.55, CAR_AIM_DIST = 2.2;
/** Flugzeugkamera: Abstand hinter der Maschine und Blickpunkt vor dem Bug (m). */
export const PLANE_CAM_DIST = 24, PLANE_CAM_AHEAD = 30;
/** Tempogefühl: bis zu SPEED_FOV Grad weiterer Blickwinkel, voll ab SPEED_FOV_AT m/s; mit „Bewegung reduzieren“ ein Drittel. */
export const SPEED_FOV = 9, SPEED_FOV_AT = 40;
export const speedFovFor = (speed: number, reduced: boolean) => Math.min(1, Math.abs(speed) / SPEED_FOV_AT) ** 1.5 * SPEED_FOV * (reduced ? 0.33 : 1);

/** Was die Kamera verfolgt, wenn der Spieler fährt oder mitfährt (Fahrzeug, Zug- oder Straßenbahnwagen). */
export interface CamFollow { x: number; z: number; heading: number; speed: number; spec: { kind?: string; length: number; width?: number; bodyH?: number }; group: { position: { y: number }; rotation?: { y: number }; userData?: { view?: WindowView } } }
/** Augenpunkt am Fenster (lokal): Höhe, Lage längs, seitlicher Abstand von der Wagenmitte. */
export interface WindowView { y: number; z: number; side: number; /** Fenster, zu dem der Blick schwenkt: 1 = lokal +x (wie ohne Angabe), -1 = gegenüber */ blick?: 1 | -1 }

export interface CameraCtx {
  yaw: number; pitch: number;
  /** Spieler dreht selbst (Maus ziehen, rechter Stick): kein automatisches Nachschwenken. */
  free: boolean;
  /** 0..1: Heranzoomen bei Festnahme, Sturz, Aufwachen. */
  zoom: number;
  interior: { cx: number; cz: number; /** Engere Grenzen für die Kamera (Zelle). */ view?: RoomView } | null;
  flying: Aircraft | null;
  follow: CamFollow | null;
  driving: Vehicle | null;
  player: THREE.Object3D;
  aim: boolean;
  /** Freies Zielen aus dem Auto: Schulteransicht über dem Fahrersitz statt Verfolgerkamera (Fadenkreuz über dem Dach). */
  carAim?: boolean;
  /** Zielfernrohr: zusätzlicher Zoom beim Zielen in Grad Blickwinkel (0 = keins). */
  scope?: number;
  /** Zoom eines Visiers (Grad): Kamera bleibt über der Schulter, kein Fernrohr-Rahmen. */
  sight?: number;
  crouchK: number;
  /** Tempogefühl: so viele Grad weiter wird der Blickwinkel bei hohem Tempo (0 = aus), weich nachgeführt. */
  speedFov?: number;
  /** Ego-Ansicht (Ich-Perspektive) zu Fuß, im Fahrzeug und im Flugzeug; die Maus dreht den Blick frei. */
  ego?: boolean;
  /** Kopf der Spielfigur aus- und einblenden (Ego-Ansicht zu Fuß zeigt Körper, Arme und Waffe). */
  headless?: (on: boolean) => void;
  /** Fensterblick bei der Mitfahrt in Zug, Bahn und Bus: Kamera auf Augenhöhe im Wagen, Blick frei drehbar. */
  window?: boolean;
}

/** Augenpunkt im Fahrzeug (lokal: x links, y hoch, z vorn). Mit Sitzfigur: Kopf des Fahrers; sonst aus den Maßen (Zweirad, Panzer, Boot, Lkw). */
export interface EgoSpec { kind?: string; length: number; width: number; bodyH: number; cabinH: number }
export function egoEye(spec: EgoSpec, seat: { x: number; y: number; z: number; s: number } | null): { x: number; y: number; z: number } {
  if (seat) return { x: seat.x, y: seat.y + 0.7 * seat.s, z: seat.z - 0.16 }; // Kopf der Sitzfigur (carDetail.ts), etwas dahinter, damit das Lenkrad nicht das Bild füllt
  switch (spec.kind) {
    case 'bike': return { x: 0, y: spec.bodyH + 1.0, z: -spec.length * 0.05 };
    case 'tank': return { x: 0, y: spec.bodyH + spec.cabinH + 0.8, z: spec.length * 0.05 };
    case 'boat': return { x: 0, y: spec.bodyH + 1.1, z: spec.length * 0.1 };
    case 'bus': return { x: spec.width * 0.28, y: spec.bodyH + 0.95, z: spec.length * 0.36 };
    default: return { x: spec.width * 0.24, y: spec.bodyH + Math.max(spec.cabinH * 0.55, 0.45) + 0.3, z: spec.length * 0.12 };
  }
}

/** Augenpunkt je Fahrzeugart, wenn der Wagen keinen eigenen nennt (`group.userData.view`). */
const windowView = (c: CamFollow): WindowView => c.group.userData?.view ?? (c.spec.kind === 'bus' ? { y: 1.95, z: -0.4, side: 0.75 } : { y: 1.85, z: 0, side: 0.75 });

export function createCameraRig(camera: THREE.PerspectiveCamera, city: ChunkManager, vehicles: Vehicle[]) {
  /** Erlaubter Abstand der Kamera vom Drehpunkt (zieht vor Hauswänden sofort heran, gibt danach weich nach). */
  let reach = Infinity;
  /** Weicher Übergang ins Zielen (0 = normal, 1 = über der Schulter), statt eines harten Sprungs. */
  let aimK = 0;
  /** Weicher Übergang ins Zielfernrohr (Grad Blickwinkel). */
  let scopeK = 0;
  /** Weich nachgeführte Weitung des Blickwinkels bei Tempo (Grad). */
  let speedK = 0;
  /** Fensterblick war im letzten Bild aktiv (beim Einschalten blickt die Kamera erst zur Seite). */
  let windowOn = false;
  /** Drehung des Wagens im letzten Bild: der Fensterblick schwenkt in Kurven mit. */
  let windowTurn = 0;
  /** Fensterseite zuletzt und Restwinkel beim Schwenk zur anderen Seite. */
  let windowSide = 1, windowSwing = 0;
  /** Figur fürs Zielfernrohr ausgeblendet (nur dann wieder einblenden). */
  let scopeHid = false;
  /** Kamera nicht hinter Hauswänden: Strahl vom Drehpunkt (Kopf bzw. Fahrzeug) zur Kamera; bei Treffer vor die Wand ziehen. */
  function keepOutOfWalls(px: number, py: number, pz: number, dt: number) {
    const dx = camera.position.x - px, dy = camera.position.y - py, dz = camera.position.z - pz, d = Math.hypot(dx, dy, dz);
    if (d < 0.5) return;
    const hit = city.rayHit({ ox: px, oy: py, oz: pz, dx: dx / d, dy: dy / d, dz: dz / d }, d + CAM_WALL_GAP, 'building');
    const want = hit ? Math.max(CAM_MIN_REACH, hit.t - CAM_WALL_GAP) : d;
    reach = Math.min(want, d, reach + dt * CAM_EASE_OUT);
    if (reach < d) { const k = reach / d; camera.position.set(px + dx * k, py + dy * k, pz + dz * k); }
  }

  /** Setzt die Kamera für dieses Bild; gibt den (nachgeschwenkten) Blickwinkel zurück. */
  function update(dt: number, c: CameraCtx): { yaw: number; pitch: number } {
    let { yaw, pitch } = c;
    const { interior, player } = c;
    aimK += ((c.aim && !c.flying && (!c.follow || c.follow === c.driving) ? 1 : 0) - aimK) * Math.min(1, dt * 12);
    scopeK += ((c.aim && !interior ? (c.scope ?? 0) || (c.sight ?? 0) : 0) - scopeK) * Math.min(1, dt * 10);
    speedK += ((interior ? 0 : c.speedFov ?? 0) - speedK) * Math.min(1, dt * 2.5);
    const fov = (interior && !c.ego ? 80 : c.ego && !c.follow && !c.flying ? 72 : 65) - 11 * c.zoom - (interior ? 0 : 9 * aimK) - scopeK + speedK; // im kleinen Raum weiterer Blickwinkel; beim Zielen leicht herangezoomt
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const cam = c.follow;
    const win = !!(cam && c.window && !c.flying && !c.driving && !interior);
    const wasWin = windowOn;
    if (win && !windowOn) { windowSide = windowView(cam!).blick ?? 1; windowSwing = 0; yaw = cam!.heading - (Math.PI / 2) * windowSide; pitch = 0; } // zur rechten Seite, Blick waagerecht
    windowOn = win;
    if (win) {
      const w = windowView(cam!), turn = cam!.group.rotation?.y ?? cam!.heading, eye = cam!.group.position.y + w.y, cp = Math.cos(pitch);
      if (wasWin) yaw += angleDelta(windowTurn, turn);
      windowTurn = turn;
      const blick = w.blick ?? 1; if (blick !== windowSide) { windowSide = blick; windowSwing = angleDelta(yaw, cam!.heading - (Math.PI / 2) * blick); }
      if (windowSwing) { const d = Math.abs(windowSwing) < 0.01 ? windowSwing : windowSwing * Math.min(1, dt * 2.5); yaw += d; windowSwing -= d; }
      const lx = -Math.sin(yaw), lz = -Math.cos(yaw);
      // Seitlich zur Fensterscheibe rücken (nur der Querteil des Blicks), damit das Fensterband das Bild füllt und nicht die Wagenwand
      const side = lx * Math.cos(turn) - lz * Math.sin(turn), off = w.side * Math.max(-1, Math.min(1, side * 1.5));
      const ex = cam!.x + Math.cos(turn) * off + Math.sin(turn) * w.z, ez = cam!.z - Math.sin(turn) * off + Math.cos(turn) * w.z;
      camera.position.set(ex, eye, ez);
      camera.lookAt(ex + lx * cp, eye - Math.sin(pitch), ez + lz * cp);
    } else if (c.flying && c.ego) {
      const a = c.flying, plane = a.kind === 'plane', ey = a.y + (plane ? 1.15 : 0.95), fw = plane ? 2.2 : 1.1;
      if (!c.free) { yaw += angleDelta(yaw, a.heading + Math.PI) * Math.min(1, dt * 3); pitch += (0.05 - pitch) * Math.min(1, dt * 2); }
      const ex = a.x - Math.sin(a.heading) * fw, ez = a.z - Math.cos(a.heading) * fw, cp = Math.cos(pitch);
      camera.position.set(ex, ey, ez);
      camera.lookAt(ex - Math.sin(yaw) * cp, ey - Math.sin(pitch), ez - Math.cos(yaw) * cp);
    } else if (c.flying) {
      const a = c.flying;
      if (!c.free) { yaw += angleDelta(yaw, a.heading + Math.PI) * Math.min(1, dt * 2.5); pitch += (0.2 - pitch) * Math.min(1, dt * 2); }
      // Flugzeug: weiter hinten und höher, Blick auf einen Punkt vor dem Bug, damit das Leitwerk die Sicht nach vorn nicht verdeckt
      const plane = a.kind === 'plane', dist = plane ? PLANE_CAM_DIST : 15, lift = plane ? 5 : 3.5;
      camera.position.set(a.x + Math.sin(yaw) * Math.cos(pitch) * dist, a.y + lift + Math.sin(pitch) * dist, a.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z, a.y) + 1);
      const ahead = plane ? PLANE_CAM_AHEAD : 0;
      camera.lookAt(a.x - Math.sin(yaw) * ahead, a.y + (plane ? 3 : 1.5), a.z - Math.cos(yaw) * ahead);
    } else if (cam && c.ego && c.driving) {
      // Ego-Ansicht im Fahrzeug: Auge am Kopf des Fahrers; ohne Mausblick schwenkt der Blick mit dem Wagen nach vorn
      const v = c.driving, e = v.augen ?? egoEye(v.spec, v.seat);
      if (!c.free) { yaw += angleDelta(yaw, v.heading + Math.PI) * Math.min(1, dt * 4); pitch += ((v.augen?.nick ?? 0.02) - pitch) * Math.min(1, dt * 3); }
      const s = Math.sin(v.heading), co = Math.cos(v.heading), cp = Math.cos(pitch);
      const ex = v.x + co * e.x + s * e.z, ez = v.z - s * e.x + co * e.z, ey = v.group.position.y + e.y;
      camera.position.set(ex, ey, ez);
      camera.lookAt(ex - Math.sin(yaw) * cp, ey - Math.sin(pitch), ez - Math.cos(yaw) * cp);
    } else if (cam && c.carAim && c.driving) {
      // Zielen aus dem Auto: Drehpunkt über dem Dach am Fahrerplatz, Kamera hinter dem Drehpunkt in Blickrichtung, leicht zur Schulter versetzt
      const v = c.driving, sp = v.spec;
      const top = v.group.position.y + sp.bodyH + Math.max(sp.cabinH, 0.3) + CAR_AIM_ABOVE;
      const s = Math.sin(v.heading), co = Math.cos(v.heading);
      const px = v.x + s * sp.length * 0.08 + co * 0.35, pz = v.z + co * sp.length * 0.08 - s * 0.35; // Fahrerplatz (links vorn)
      const dist = CAR_AIM_DIST + Math.max(sp.length, sp.width) * 0.5;
      const sh = 0.7, sx = Math.cos(yaw) * sh, sz = -Math.sin(yaw) * sh;
      camera.position.set(px + sx + Math.sin(yaw) * Math.cos(pitch) * dist, top + Math.sin(pitch) * dist, pz + sz + Math.cos(yaw) * Math.cos(pitch) * dist);
      camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z, v.group.position.y) + 0.7);
      keepOutOfWalls(px, top, pz, dt);
      camera.lookAt(px + sx, top, pz + sz);
    } else if (cam) {
      if (!c.free) {
        // Kamera schwenkt hinter das Fahrzeug
        yaw += angleDelta(yaw, cam.heading + Math.PI) * Math.min(1, dt * 3);
        pitch += (0.22 - pitch) * Math.min(1, dt * 3);
      }
      const dist = (cam.spec.kind === 'tram' ? 4 + TRAM_TOTAL * 0.75 : 5 + cam.spec.length) - 1.5 * aimK + cam.speed * 0.08; // beim Zielen aus dem Auto etwas näher; Straßenbahn: hinter dem letzten Wagenteil
      const ty = (cam.spec.kind === 'train' ? 3.2 : cam.spec.kind === 'tram' ? 3.6 : cam.spec.kind === 'bus' ? 2.4 : 1.4) + cam.group.position.y;
      const over = 'ring' in cam ? 4.5 : 0; // Hochbahn: über das Wagendach hinweg auf die Umgebung
      camera.position.set(cam.x + Math.sin(yaw) * Math.cos(pitch) * dist, ty + over + Math.sin(pitch) * dist, cam.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z, cam.group.position.y) + 0.7); // nicht in Hängen versinken
      keepOutOfWalls(cam.x, ty, cam.z, dt);
      camera.lookAt(cam.x, ty, cam.z);
    } else {
      const aim = c.aim, p = player.position;
      // Zielfernrohr: ab halbem Zoom Blick aus den Augen der Figur, die dafür ausgeblendet wird
      const scoped = !interior && (c.scope ?? 0) > 0 && scopeK > (c.scope ?? 0) * 0.5;
      if (scoped !== scopeHid) { if (scoped) { if (player.visible) { player.visible = false; scopeHid = true; } } else { player.visible = true; scopeHid = false; } }
      const egoFoot = !!c.ego;
      c.headless?.(egoFoot);
      if (egoFoot && !scoped) {
        const ex = p.x - Math.sin(yaw) * EGO_FORWARD, ey = p.y + EGO_EYE_FOOT - 0.45 * c.crouchK, ez = p.z - Math.cos(yaw) * EGO_FORWARD, cp = Math.cos(pitch);
        camera.position.set(ex, ey, ez);
        camera.lookAt(ex - Math.sin(yaw) * cp, ey - Math.sin(pitch), ez - Math.cos(yaw) * cp);
        return { yaw, pitch };
      }
      if (scoped) {
        const ex = p.x + Math.cos(yaw) * 0.25, ey = p.y + 1.62 - 0.45 * c.crouchK, ez = p.z - Math.sin(yaw) * 0.25;
        camera.position.set(ex, ey, ez);
        const fp = pitch - SCOPE_PITCH; // Schulterkamera blickt von oben, die Augen waagerecht
        camera.lookAt(ex - Math.sin(yaw) * Math.cos(fp), ey - Math.sin(fp), ez - Math.cos(yaw) * Math.cos(fp));
        return { yaw, pitch };
      }
      const dist = interior ? 6.4 : 7 - 3.2 * aimK;
      // Zielen: Kamera über der rechten Schulter, damit das Fadenkreuz in der Bildmitte die Schussrichtung zeigt
      const sh = 0.8 * aimK, sx = Math.cos(yaw) * sh, sz = -Math.sin(yaw) * sh;
      camera.position.set(p.x + sx + Math.sin(yaw) * Math.cos(pitch) * dist, p.y + 1.5 + Math.sin(pitch) * dist, p.z + sz + Math.cos(yaw) * Math.cos(pitch) * dist);
      if (interior) { // Kamera bleibt im Raum: auf der Linie zur Figur heranrücken statt an der Wand entlangzurutschen
        const t = roomRayLimit(p.x, p.z, camera.position.x, camera.position.z, interior.cx, interior.cz, interior.view ? 0.1 : 0.5, interior.view);
        camera.position.x = p.x + (camera.position.x - p.x) * t;
        camera.position.z = p.z + (camera.position.z - p.z) * t;
        const off = interior.view ? { x: camera.position.x - interior.cx, z: camera.position.z - interior.cz } : wallSideOffset(p.x - interior.cx, p.z - interior.cz, camera.position.x - interior.cx, camera.position.z - interior.cz);
        camera.position.x = interior.cx + off.x; camera.position.z = interior.cz + off.z;
        // seitlich mit größerem Abstand (Wand nicht formatfüllend), an Tür- und Tresenwand knapp wie bisher
        camera.position.x = clampToRoom(camera.position.x, 0, interior.cx, interior.cz, interior.view ? 0.15 : ROOM_CAM_GAP, interior.view).x;
        camera.position.z = clampToRoom(0, camera.position.z, interior.cx, interior.cz, interior.view ? 0.15 : 0.35, interior.view).z;
        camera.position.y = Math.max(INTERIOR_Y + 0.4, Math.min(camera.position.y, INTERIOR_Y + (interior.view ?? ROOM_VIEW).h - 0.3));
      } else {
        camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z, p.y) + 0.7);
        keepOutOfWalls(p.x, p.y + 1.5, p.z, dt);
        if (!aim) camera.position.y += Math.max(0, CAM_LIFT_FROM - Math.hypot(camera.position.x - p.x, camera.position.z - p.z)) * CAM_LIFT;
        // Kamera nicht in der Karosserie (z. B. am Heck eines Transporters)
        const boxes: ClipBox[] = [];
        for (const v of vehicles) {
          if (v === c.driving || Math.hypot(v.x - camera.position.x, v.z - camera.position.z) > 14) continue;
          boxes.push({ x: v.x, z: v.z, heading: v.heading, halfW: v.spec.width / 2, halfL: v.spec.length / 2, top: v.spec.bodyH + v.spec.cabinH + 0.3, y: v.group.position.y });
        }
        if (boxes.length) { const q = pullCameraOut(camera.position, { x: p.x, y: p.y + 1.5, z: p.z }, boxes); camera.position.set(q.x, q.y, q.z); }
        { // nicht in Baumkronen (die Kollision kennt nur Stämme)
          const q = pullOutOfCrowns(camera.position, { x: p.x, y: p.y + 1.5, z: p.z }, city.crownsNear(camera.position.x, camera.position.z, 4));
          camera.position.set(q.x, q.y, q.z);
        }
      }
      let ax = 0, az = 0;
      if (interior) { // im Raum etwas vor die Figur schauen, damit Tresen und Einrichtung im Bild liegen
        const fx = p.x - camera.position.x, fz = p.z - camera.position.z, fl = Math.hypot(fx, fz) || 1;
        ax = (fx / fl) * 2.4; az = (fz / fl) * 2.4;
      }
      camera.lookAt(p.x + ax + sx, p.y + (interior ? 1.1 : 1.5) - 0.45 * c.crouchK, p.z + az + sz);
    }
    return { yaw, pitch };
  }

  return { update, get reach() { return reach; }, /** Blick gerade durchs Zielfernrohr. */ get scoped() { return scopeHid; } };
}

/** Mindestabstand der Kamera zu den Innenwänden (m). */
const ROOM_CAM_GAP = 1.6;
/** Ab diesem Abstand zur Wand (m) gilt die Figur als „an der Wand“; so weit rückt die Kamera dann zur Mitte. */
const ROOM_NEAR_WALL = 2.5, ROOM_SIDE_STEP = 2.8;

/**
 * Anteil (0..1) der Strecke Figur → Kamera, der noch im Raum (mit Rand `margin`) liegt.
 * Rein, damit es ohne Renderer testbar ist.
 */
export function roomRayLimit(px: number, pz: number, cx: number, cz: number, rx: number, rz: number, margin: number, room = ROOM_VIEW): number {
  let t = 1;
  const lim = (from: number, to: number, lo: number, hi: number) => {
    const d = to - from;
    if (to > hi && d > 0) t = Math.min(t, Math.max(0, (hi - from) / d));
    if (to < lo && d < 0) t = Math.min(t, Math.max(0, (lo - from) / d));
  };
  lim(px, cx, rx + room.x0 + margin, rx + room.x1 - margin);
  lim(pz, cz, rz + room.z0 + margin, rz + room.z1 - margin);
  return t;
}

/**
 * Figur dicht an einer Seitenwand (lokal zur Raummitte): Die Kamera rückt auf der x-Achse mindestens
 * `ROOM_SIDE_STEP` zur Raummitte hin, damit sie schräg auf die Wand blickt statt an ihr entlang. Rein.
 */
export function wallSideOffset(px: number, pz: number, cx: number, cz: number): { x: number; z: number } {
  const side = (pp: number, cc: number, half: number) => {
    if (Math.abs(pp) < half - ROOM_NEAR_WALL) return cc;
    const s = Math.sign(pp);
    return s > 0 ? Math.min(cc, pp - ROOM_SIDE_STEP) : Math.max(cc, pp + ROOM_SIDE_STEP);
  };
  void pz; // nur Seitenwände: an der Tür- und Tresenwand bliebe die Kamera sonst nicht hinter der Figur
  return { x: side(px, cx, ROOM.hx), z: cz };
}
