import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { pickHeading } from '../npc/police';

/** Zustand der einfachen Zielfahrt (Ausweichseite, Zeit ohne Fortschritt, Rückwärtsfahren). */
export interface DriveState { side: number; stuckT: number; reverseT: number; /** Rückwärts-Versuche in Folge ohne freie Fahrt und wo der erste war */ jams?: number; jamAt?: { x: number; z: number } }
/** So weit (m) muss ein festgefahrener Wagen vom ersten Versuch wegkommen, bis er als frei gilt: Rangieren allein zählt nicht. */
const JAM_FREE = 16;

/** Verzögerung (m/s²), mit der ein Wagen vor dem Ziel einplant. */
export const APPROACH_DECEL = 7;
/** Am Einsatzort (letzte `SCENE_R` m vor dem Ziel) fährt ein Wagen höchstens `SCENE_SPEED` m/s (rund 36 km/h). */
export const SCENE_R = 40, SCENE_SPEED = 10;
/** Einreihen: Abstand (m) zwischen zwei hintereinander haltenden Wagen zusätzlich zu den halben Längen. */
export const QUEUE_GAP = 1.8;

/** Fahrzeug mit Lage, Maßen und Tempo (für das Einreihen hinter haltenden Wagen). */
type Other = { x: number; z: number; heading: number; speed: number; wrecked?: boolean; spec: { length: number; width: number } };

/** Liegt der Punkt (x, z) mit Abstand `pad` in der Grundfläche eines der Fahrzeuge (außer `skip`)? */
export function hitsVehicle(x: number, z: number, pad: number, others: readonly Other[], ...skip: readonly unknown[]): boolean {
  for (const o of others) {
    if (skip.includes(o)) continue;
    const by = (o as { towedBy?: unknown }).towedBy;
    if (by && skip.includes(by)) continue; // das Wrack am eigenen Haken
    const dx = x - o.x, dz = z - o.z, s = Math.sin(o.heading), c = Math.cos(o.heading);
    if (Math.abs(dx * c - dz * s) < o.spec.width / 2 + pad && Math.abs(dx * s + dz * c) < o.spec.length / 2 + pad) return true;
  }
  return false;
}

/** Prüfkreise eines Wagens wie in `collideVehicles` (vehicles/vehicle.ts): Punkte auf der Längsachse, Radius 0,55 × Breite. */
function bodyPoints(x: number, z: number, heading: number, spec: { width: number; length: number }): [number, number][] {
  const s = Math.sin(heading), c = Math.cos(heading), o = spec.length * 0.25;
  const p: [number, number][] = [[x + s * o, z + c * o], [x - s * o, z - c * o]];
  if (spec.length > 6) p.push([x, z], [x + s * o * 1.8, z + c * o * 1.8], [x - s * o * 1.8, z - c * o * 1.8]);
  return p;
}
/** Sicherheitsabstand über die Berührung der Prüfkreise hinaus (m). */
const FOOTPRINT_MARGIN = 0.3;
/**
 * Läge `v` mit Fahrtrichtung `heading` (wahlweise an der Stelle `x`, `z`) frei von anderen Wagen? Nutzt dieselben Prüfkreise wie
 * die Fahrzeugkollision: ein langer Wagen, der gedreht oder versetzt wird, darf mit keinem Ende in einem anderen landen, sonst
 * stößt ihn die Kollision im nächsten Bild meterweit weg.
 */
export function footprintFree(v: { x: number; z: number; spec: { width: number; length: number } }, heading: number, others: readonly Other[], x = v.x, z = v.z): boolean {
  const mine = bodyPoints(x, z, heading, v.spec);
  for (const o of others) {
    if (o === v || (o as { towedBy?: unknown }).towedBy === v || Math.hypot(o.x - x, o.z - z) > (v.spec.length + o.spec.length) / 2 + 1) continue;
    const min = 0.55 * (v.spec.width + o.spec.width) + FOOTPRINT_MARGIN;
    for (const [bx, bz] of bodyPoints(o.x, o.z, o.heading, o.spec)) for (const [ax, az] of mine) if (Math.hypot(ax - bx, az - bz) < min) return false;
  }
  return true;
}

/**
 * Steht ein anderer Wagen (fast still) auf der Linie zwischen `v` und dem Ziel, hält `v` dahinter statt hineinzufahren:
 * liefert den nötigen Halteabstand zum Ziel (mindestens `stop`).
 */
export function queueStop(v: Other, tx: number, tz: number, stop: number, others: readonly Other[]): number {
  const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
  if (d < 0.5) return stop;
  const ux = dx / d, uz = dz / d;
  let eff = stop;
  for (const o of others) {
    if (o === v || o.speed > 1.5) continue;
    const ox = o.x - v.x, oz = o.z - v.z, along = ox * ux + oz * uz, lat = Math.abs(ox * -uz + oz * ux);
    if (along <= 0 || along > d + 2 || lat > (v.spec.width + o.spec.width) / 2 + 0.9) continue;
    eff = Math.max(eff, d - along + (v.spec.length + o.spec.length) / 2 + QUEUE_GAP);
  }
  return eff;
}
/** Abstand des Bugfühlers vor der Front (m) und Tempo, unter dem ein Wagen davor als stehend gilt (m/s). */
export const NOSE_PROBE = 1.4, NOSE_STILL = 1;
/** Steht ein (fast) stillstehender Wagen unmittelbar vor der Front von `v`? */
export function noseBlocked(v: Other, others: readonly Other[]): boolean {
  const s = Math.sin(v.heading), c = Math.cos(v.heading), f = v.spec.length / 2 + NOSE_PROBE * 0.5;
  const still = others.filter((o) => o !== v && o.speed < NOSE_STILL && !o.wrecked);
  if (!still.length) return false;
  const fx = v.x + s * f, fz = v.z + c * f, w = v.spec.width * 0.4;
  for (const k of [0, -1, 1]) if (hitsVehicle(fx + c * w * k, fz - s * w * k, NOSE_PROBE * 0.5, still)) return true;
  return false;
}
/** Tempo (m/s), mit dem ein Einsatzwagen mindestens weiterrollt: um stehende Wagen lenkt er herum. */
export const LEAD_CREEP = 3.5;
/**
 * Höchsttempo hinter dem Vordermann: `v` bremst so, dass er 1,5 m hinter einem Wagen in seinem Fahrschlauch dessen Tempo hat. Ein
 * Wagen, der rechts herangefahren ist, liegt außerhalb und bremst niemanden. `Infinity` bei freier Fahrt.
 */
export function leadCap(v: Other, others: readonly Other[]): number {
  const s = Math.sin(v.heading), c = Math.cos(v.heading);
  let cap = Infinity;
  for (const o of others) {
    if (o === v || (o as { towedBy?: unknown }).towedBy === v) continue;
    const dx = o.x - v.x, dz = o.z - v.z, along = dx * s + dz * c;
    if (along <= 0 || along > 60) continue;
    const turn = o.heading - v.heading, cs = Math.abs(Math.cos(turn)), sn = Math.abs(Math.sin(turn)), L = o.spec.length / 2, W = o.spec.width / 2;
    if (Math.abs(dx * c - dz * s) > v.spec.width / 2 + cs * W + sn * L + 0.05) continue;
    const gap = along - v.spec.length / 2 - cs * L - sn * W, vl = Math.max(0, Math.cos(turn) * o.speed);
    if (gap < -1) continue; // schon nebeneinander
    cap = Math.min(cap, Math.sqrt(vl * vl + 2 * APPROACH_DECEL * Math.max(0, gap - 1.5)));
  }
  return cap === Infinity ? cap : Math.max(LEAD_CREEP, cap);
}
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * Fährt ein Fahrzeug einen Schritt zum Ziel, weicht Hindernissen aus und hält `stop` Meter davor. Gibt die Entfernung zurück.
 * Mit `others` (Einsatzfahrt zu einem Unfallort) reiht sich der Wagen hinter haltenden Fahrzeugen auf seiner Linie ein und fährt
 * die letzten `SCENE_R` m höchstens `SCENE_SPEED`; die gelieferte Entfernung zählt dann bis zu seinem Halteplatz (plus `stop`),
 * damit die Ankunftsprüfungen der Aufrufer unverändert gelten. `nudgeOthers` (Standard `others`): Wagen, in die das Versetzen eines
 * festgefahrenen Wagens nie führen darf (`driveRoute` gibt sie an Zwischenpunkten mit, ohne das Einreihen einzuschalten).
 */
export function driveTo(v: Vehicle, st: DriveState, tx: number, tz: number, stop0: number, dt: number, world: ChunkManager | null, passSpeed?: number, others?: readonly Other[], nudgeOthers: readonly Other[] | undefined = others, steerAt?: { x: number; z: number; max: number }): number {
  if (v.staged) return Math.hypot(tx - v.x, tz - v.z); // rückt gerade aus der Wache aus
  const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
  const stop = others && passSpeed === undefined && d < SCENE_R ? queueStop(v, tx, tz, stop0, others) : stop0;
  let onLane = !!steerAt;
  let want = steerAt ? Math.atan2(steerAt.x - v.x, steerAt.z - v.z) : Math.atan2(dx, dz); // `steerAt`: Punkt auf der Spur, Tempo und Ankunft zählen zum Ziel
  // Unterwegs hält sich ein Wagen an seine Fahrlinie; hat ihn dort ein stehender Wagen festgesetzt, fährt er um ihn herum (sonst rangiert er endlos davor)
  const cars = others ?? (st.jams ? nudgeOthers : undefined);
  if (world && (v.speed > 2.5 || (cars && st.reverseT <= 0)) && d > 12) { // Einsatzfahrt: auch beim Anfahren um stehende Wagen herum
    const look = Math.max(st.jams ? v.spec.length / 2 + 9 : 6, Math.min(24, v.speed * 0.9)); // festgesetzt: über die eigene Front hinaus vorausschauen
    const vy = v.group.position.y; // eigene Höhe: Brüstungen auf Überführungen gelten nicht für Wagen darunter
    const blocked = cars ? (bx: number, bz: number) => !!world.pushOutCircle(bx, bz, 1.8, vy) || hitsVehicle(bx, bz, 1.1, cars, v) : (bx: number, bz: number) => !!world.pushOutCircle(bx, bz, 1.8, vy);
    const res = pickHeading(blocked, v.x, v.z, want, st.side, st.jams ? [look * 0.3, look * 0.55, look * 0.78, look] : [look * 0.3, look * 0.6, look]);
    st.side = res.angle === want ? 0 : res.side; if (res.angle !== want) onLane = false; want = res.angle;
  }
  const delta = angleDelta(v.heading, want);
  let throttle = 0, steer = 0;
  if (st.reverseT > 0) { st.reverseT -= dt; throttle = -1; steer = -Math.sign(delta) * 0.8; }
  else {
    steer = onLane ? steerTo(v, v.forwardSpeed, steerAt!.x, steerAt!.z) : THREE.MathUtils.clamp(delta * 2.2, -1, 1);
    throttle = d <= stop ? 0 : Math.abs(delta) > 1.9 ? 0.4 : d > 45 ? 0.9 : d > stop + 10 ? 0.5 : 0.25;
    // Vor dem Ziel rechtzeitig bremsen (sonst kreist ein Wagen mit Höchsttempo um den Haltepunkt): erlaubtes Tempo fällt mit der Reststrecke
    if (steerAt && steerAt.max < Infinity) { if (v.speed > steerAt.max + 0.5) throttle = -1; else if (v.speed > steerAt.max) throttle = 0; } // Fahrlinie: vorausschauend auf Kurventempo
    else if (passSpeed !== undefined) { if (d < 30 && v.speed > passSpeed) throttle = -1; } // Zwischenpunkt: nur vor Kurven bremsen, nicht anhalten
    else if (d < (others ? 90 : 70) && d > stop) {
      const scene = !others ? Infinity : d < SCENE_R ? SCENE_SPEED : Math.sqrt(SCENE_SPEED * SCENE_SPEED + 2 * APPROACH_DECEL * (d - SCENE_R)); // Einsatzfahrt: am Ort langsam
      if (v.speed > Math.max(4, Math.min(scene, Math.sqrt(2 * APPROACH_DECEL * (d - stop))))) throttle = -1;
    }
    if (nudgeOthers && throttle > -1 && v.speed > LEAD_CREEP) { // nicht auf langsamere Wagen vor sich auffahren
      const cap = leadCap(v, nudgeOthers);
      if (v.speed > cap + 0.5) throttle = -1; else if (v.speed > cap) throttle = 0;
    }
    if (v.speed < 1 && d > stop + 2) { st.stuckT += dt;
      // Einsatzfahrt: kurz vor dem Ziel an einem stehenden Wagen fest -> gilt als angekommen (nicht rangieren und schieben)
      if (others && st.stuckT > 1 && d < SCENE_R && hitsVehicle(v.x + Math.sin(v.heading) * (v.spec.length / 2 + 1.2), v.z + Math.cos(v.heading) * (v.spec.length / 2 + 1.2), 0.4, others, v)) {
        st.stuckT = 0; v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        return stop0;
      }
      if (st.stuckT > 1.5) {
        if (!st.jams || !st.jamAt) st.jamAt = { x: v.x, z: v.z };
        st.jams = (st.jams ?? 0) + 1;
        // Zweiter erfolgloser Rückwärtsgang: ein Stück frei in Zielrichtung versetzen (enge Kurve, Baumstamm, Mast am Rand)
        // Mit einem Wrack am Haken erst viel später: Gespann und Last würden sichtbar springen
        const loaded = !!nudgeOthers?.some((o) => (o as { towedBy?: unknown }).towedBy === v);
        if (st.jams >= (loaded ? 5 : 2) && world) {
          // ab dem fünften Versuch ganz am Hindernis vorbei in Richtung des Ziels: sonst rangiert er endlos vor demselben Hindernis
          const tries = st.jams >= 5 ? [[8, 0], [8, -2], [8, 2], [13, 0], [13, -2], [13, 2], [17, 0]] : [[2.5, 0]], to = st.jams >= 5 ? Math.atan2(dx, dz) : want, sn = Math.sin(to), cs = Math.cos(to);
          const spot = tries.map(([f, q]) => ({ x: v.x + sn * f - cs * q, z: v.z + cs * f + sn * q })).find((p) => !world.pushOutCircle(p.x, p.z, v.spec.width * 0.5 + 0.1, v.group.position.y) && !(nudgeOthers && !footprintFree(v, to, nudgeOthers, p.x, p.z)));
          if (spot) { v.x = spot.x; v.z = spot.z; v.heading = to; v.sync(); st.jams = 0; st.stuckT = 0; }
          else { st.reverseT = 1.4; st.stuckT = 0; }
        } else { st.reverseT = 1.4; st.stuckT = 0; }
      }
    } else { st.stuckT = 0; if (st.jams && st.jamAt && v.speed > 4 && Math.hypot(v.x - st.jamAt.x, v.z - st.jamAt.z) > JAM_FREE) st.jams = 0; }
    // Einsatzfahrt: steht ein Wagen direkt vor der Front, bremsen statt schieben (der Rückwärtsgang oben löst den Stau dann auf)
    if (others && throttle > 0 && noseBlocked(v, others)) { throttle = 0; v.update(dt, { throttle: 0, steer, handbrake: true }, world); return d - (stop - stop0); }
  }
  v.update(dt, { throttle, steer, handbrake: d <= stop }, world);
  return d - (stop - stop0);
}

/** Abfahrt vom Einsatzort bei (x, z): bis `SCENE_R` m Abstand höchstens `SCENE_SPEED`, danach zügig frei. */
export function leaveSlow(v: { x: number; z: number; vx: number; vz: number; speed: number }, x: number, z: number) {
  const d = Math.hypot(v.x - x, v.z - z);
  if (d < SCENE_R + 30) capSpeed(v, SCENE_SPEED + Math.max(0, d - SCENE_R) * 0.6);
}

/** Gestaffeltes Abrücken: so viele rollende Wagen im Umkreis `SCENE_R` lassen einen abrückenden Wagen warten, höchstens `LEAVE_WAIT` s. */
export const LEAVE_ROLLING = 2, LEAVE_WAIT = 15;
/** Rollen am Einsatzort (x, z) gerade so viele andere Wagen, dass `v` mit dem Abrücken warten soll? */
export function sceneBusy(v: unknown, x: number, z: number, others: readonly { x: number; z: number; speed: number }[]): boolean {
  let n = 0;
  for (const o of others) if (o !== v && o.speed > 1.5 && Math.hypot(o.x - x, o.z - z) < SCENE_R && ++n >= LEAVE_ROLLING) return true;
  return false;
}

/** Tempo auf `max` m/s begrenzen (Abfahrt vom Einsatzort, Wrack am Haken). */
export function capSpeed(v: { vx: number; vz: number; speed: number }, max: number) {
  const sp = v.speed;
  if (sp > max) { v.vx *= max / sp; v.vz *= max / sp; }
}

import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter } from './trafficAI';
import { LONG, PathSamples, STEP, junctionPath, lookahead, steerTo, type Dir, type Pt } from './lanePath';
import { dirIndexOfHeading, netRoute, passableForEmergency, nodeIndex } from './netRoute';
import { areaRoute, isWild, wildRoute } from './wildAccess';
import { LANE_MAIN, laneInto } from '../world/network';
import { hasRoundabout, mainStyle } from '../world/city';

/** Zustand der Routenfahrt: Wegpunkte über Kreuzungen und das Ziel, für das sie berechnet wurden. */
export interface RouteState extends DriveState, LaneState { /** Weg durch eine ummauerte Anlage: bis zum Ende folgen, auch nahe am Ziel */ area?: boolean; /** Schon beim Losfahren in Richtung des ersten Wegpunkts gedreht? */ aligned?: boolean; route?: { x: number; z: number }[]; routeTo?: { x: number; z: number }; /** Sekunden, die das Fahrzeug schon dicht (unter ORBIT_DIST) am nächsten Wegpunkt kreist */ nearT?: number; /** Nächster Abstand zum aktuellen Wegpunkt und Sperrzeit fürs Neuplanen (verpasste Abbiegung) */ aimRef?: { x: number; z: number }; aimBest?: number; replanCd?: number }
/** Kreist ein Fahrzeug (enger Wendekreis) so lange um den Wegpunkt, wird er übersprungen. */
export const ORBIT_DIST = 30, ORBIT_TIME = 5;
/** Wie weit voraus der Wagen die Startkreuzung seiner Route sucht (m). */
export const ROUTE_LOOKAHEAD = 20;
/** Entfernt sich der Wagen so weit vom aktuellen Wegpunkt (verpasste Abbiegung), wird die Route ab hier neu geplant; höchstens alle MISS_COOLDOWN s. */
export const MISS_REPLAN = 15, MISS_COOLDOWN = 4;

/** Kreuzungsweg (erst in x-, dann in z-Richtung) von der Kreuzung nahe (ax, az) zu der nahe (bx, bz). */
export function gridRoute(ax: number, az: number, bx: number, bz: number): { x: number; z: number }[] {
  const i0 = Math.round((ax - ROAD_CENTER) / CELL), j0 = Math.round((az - ROAD_CENTER) / CELL);
  const i1 = Math.round((bx - ROAD_CENTER) / CELL), j1 = Math.round((bz - ROAD_CENTER) / CELL);
  const out: { x: number; z: number }[] = [];
  const horizFirst = Math.abs(bx - ax) >= Math.abs(bz - az);
  const push = (i: number, j: number) => out.push(intersectionCenter(i, j));
  let i = i0, j = j0;
  push(i, j);
  if (horizFirst) { while (i !== i1) { i += Math.sign(i1 - i); push(i, j); } while (j !== j1) { j += Math.sign(j1 - j); push(i, j); } }
  else { while (j !== j1) { j += Math.sign(j1 - j); push(i, j); } while (i !== i1) { i += Math.sign(i1 - i); push(i, j); } }
  return out;
}

/** Einfädeln vom Grundstück: Abstand zur Straßenmitte (m), in dem es gilt, und wie weit in Fahrtrichtung der Wagen auf die Straße trifft. */
const JOIN_MIN = 8, JOIN_MAX = 40, JOIN_AHEAD = 11;
/**
 * Steht der Wagen neben den Straßen und fährt quer auf eine zu (Abschleppwagen vom Grundstück), kommen beide Enden dieses Abschnitts
 * in Frage: Es gewinnt der kürzere Gesamtweg. Die nächste Kreuzung allein hieße oft, dort sofort zu wenden. Leer, wenn es nicht passt.
 */
export function joinRoute(v: { x: number; z: number; heading: number }, tx: number, tz: number): { x: number; z: number }[] {
  const sn = Math.sin(v.heading), cs = Math.cos(v.heading), alongZ = Math.abs(cs) > Math.abs(sn), fwd = Math.sign(alongZ ? cs : sn);
  const a = alongZ ? v.z : v.x, b = alongZ ? v.x : v.z; // a: in Fahrtrichtung, b: entlang der Straße voraus
  const line = (t: number) => ROAD_CENTER + CELL * Math.round((t - ROAD_CENTER) / CELL);
  if (Math.abs(b - line(b)) < JOIN_MIN || Math.abs(a - line(a)) < JOIN_MIN) return []; // schon auf einer Straße
  const n = fwd > 0 ? Math.ceil((a - ROAD_CENTER) / CELL) : Math.floor((a - ROAD_CENTER) / CELL), road = ROAD_CENTER + CELL * n;
  if (Math.abs(road - a) > JOIN_MAX) return [];
  const m = Math.floor((b - ROAD_CENTER) / CELL);
  if (!(alongZ ? passableForEmergency(m, n, 1, 0) : passableForEmergency(n, m, 0, 1))) return [];
  let best: { x: number; z: number }[] = [], bestLen = Infinity;
  for (const e of [-1, 1]) {
    const node = ROAD_CENTER + CELL * (e < 0 ? m : m + 1), at = (t: number) => (alongZ ? { x: t, z: road } : { x: road, z: t });
    const start = at(node), r = netRoute(start.x, start.z, tx, tz, (alongZ ? 0 : 2) + (e < 0 ? 1 : 0));
    if (!r.length) continue;
    let l = Math.abs(node - b);
    for (let i = 1; i < r.length; i++) l += Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z);
    if (l < bestLen) { bestLen = l; best = Math.abs(node - b) > JOIN_AHEAD * 2 ? [at(b + e * JOIN_AHEAD), ...r] : r; }
  }
  return best;
}

/**
 * Route über das Straßennetz (gesperrte Abschnitte und Sackgassen werden umfahren, `netRoute`). Der Start liegt an der Kreuzung 20 m voraus.
 * Steht der Wagen (`free`), wird er beim Losfahren ohnehin in Routenrichtung gedreht: dann zählt auch der Start 20 m hinter ihm,
 * es gewinnt der kürzere Gesamtweg. Ohne Ergebnis (nie im zusammenhängenden Netz) gilt das einfache Raster.
 */
export function planRoute(v: { x: number; z: number; heading: number }, tx: number, tz: number, free: boolean): { x: number; z: number }[] {
  if (isWild(tx, tz)) return wildRoute(v, tx, tz); // Umland: kein Straßenraster
  const joined = free ? [] : joinRoute(v, tx, tz);
  if (joined.length) return joined;
  const len = (r: { x: number; z: number }[], x0: number, z0: number) => { let s = r.length ? Math.hypot(r[0].x - x0, r[0].z - z0) : Infinity; for (let i = 1; i < r.length; i++) s += Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z); return s; };
  const sn = Math.sin(v.heading), cs = Math.cos(v.heading), di = dirIndexOfHeading(v.heading);
  const ahead = netRoute(v.x + sn * ROUTE_LOOKAHEAD, v.z + cs * ROUTE_LOOKAHEAD, tx, tz, di);
  let best = ahead;
  if (free) {
    const behind = netRoute(v.x - sn * ROUTE_LOOKAHEAD, v.z - cs * ROUTE_LOOKAHEAD, tx, tz, di ^ 1);
    if (!ahead.length || (behind.length && len(behind, v.x, v.z) < len(ahead, v.x, v.z))) best = behind;
  }
  return best.length ? best : gridRoute(v.x + sn * ROUTE_LOOKAHEAD, v.z + cs * ROUTE_LOOKAHEAD, tx, tz);
}

/** Spur eines Einsatzwagens (m rechts der Straßenmitte): Rettungsgasse knapp neben der Mittellinie, so passt er an Bussen vorbei, die rechts halten. */
const GASSE_MEDIAN = 2.7, GASSE_MAIN = 0.8, GASSE_SIDE = 0.4;
/** Querbeschleunigung (m/s²), mit der Einsatzwagen Kurven nehmen: lange Wagen, übrige. */
const TURN_LONG = 4.5, TURN_CAR = 6.5;
/** Fahrlinie zur Kreuzung `c` und durch sie hindurch bis in die Straße zur nächsten (`n`): schon passierter Punkt und der Rest. */
export interface LaneState { lane?: { c: Pt; n: Pt | null; d: Dir; end: Dir; prev: Pt; q: Pt[] } }
const SAMPLES = new PathSamples(), same = (a: Pt | null | undefined, b: Pt | null | undefined) => (!a && !b) || (!!a && !!b && a.x === b.x && a.z === b.z);
/**
 * Lenkziel auf der eigenen Fahrbahnhälfte für die Fahrt über `route`: geradeaus auf der Spur, an Kreuzungen auf demselben Bogen wie der
 * übrige Verkehr (`junctionPath`), damit lange Wagen nicht über die Gehwegecke fahren. `max`: Höchsttempo für die Kurve voraus.
 * Quer zur Straße (Anfahrt vom Grundstück, Umland) gilt der Wegpunkt selbst.
 */
export function laneAim(v: { x: number; z: number; speed: number; spec: { width: number; length: number } }, st: LaneState, route: readonly Pt[]): Pt & { max: number } {
  const c = route[0], next = route[1] ?? null, plain = { x: c.x, z: c.z, max: Infinity };
  if (isWild(v.x, v.z) || isWild(c.x, c.z)) { st.lane = undefined; return plain; }
  let L = st.lane;
  while (L?.q.length) {
    const t = L.q[0], ux = t.x - L.prev.x, uz = t.z - L.prev.z, len = Math.hypot(ux, uz);
    if (len > 0.05 && ((v.x - L.prev.x) * ux + (v.z - L.prev.z) * uz) / len < len) break;
    L.prev = L.q.shift()!;
  }
  // Gilt noch, solange die Kreuzung dieselbe ist oder der Wagen gerade noch im Bogen zur nächsten steckt
  if (!L?.q.length || !((same(L.c, c) && same(L.n, next)) || same(L.n, c))) {
    const ex = c.x - v.x, ez = c.z - v.z, alongX = Math.abs(ex) > Math.abs(ez), d = alongX ? { dx: Math.sign(ex), dz: 0 } : { dx: 0, dz: Math.sign(ez) };
    if (Math.abs(alongX ? ez : ex) > 8) { st.lane = undefined; return plain; }
    const side = (n: Pt, e: Dir) => {
      const [i, j] = nodeIndex(n.x, n.z);
      if (laneInto(i, j, e.dx, e.dz) !== LANE_MAIN) return GASSE_SIDE;
      return mainStyle(e.dx ? 'x' : 'z', e.dx ? j : i) <= 1 ? GASSE_MEDIAN : GASSE_MAIN;
    };
    const a = side(c, d), rest = Math.abs(alongX ? ex : ez), prev = { x: c.x - d.dx * (rest + 2) - d.dz * a, z: c.z - d.dz * (rest + 2) + d.dx * a };
    const nx = next ? next.x - c.x : 0, nz = next ? next.z - c.z : 0, e = !next ? d : Math.abs(nx) > Math.abs(nz) ? { dx: Math.sign(nx), dz: 0 } : { dx: 0, dz: Math.sign(nz) };
    const back = e.dx === -d.dx && e.dz === -d.dz, [i, j] = nodeIndex(c.x, c.z);
    const q = next && !back ? junctionPath(c, d, e, a, side(next, e), v.spec.width, v.spec.length, hasRoundabout(i, j)) : [{ x: c.x - d.dz * a, z: c.z + d.dx * a }];
    L = st.lane = { c, n: back ? null : next, d, end: back ? d : e, prev, q };
  }
  const k = Math.round(lookahead(v.speed, v.spec.length) / STEP), p = SAMPLES;
  p.build(v.x, v.z, L.prev, L.q, L.end, Math.min(40, Math.max(k + 5, Math.ceil(v.speed * 2))));
  let max = Infinity;
  for (let s = 0; s + 4 < p.n; s++) {
    const bend = Math.abs(p.tx[s] * p.tz[s + 4] - p.tz[s] * p.tx[s + 4]);
    if (bend > 0.12) max = Math.min(max, Math.sqrt(((v.spec.length > LONG ? TURN_LONG : TURN_CAR) * STEP * 4) / bend + 2 * APPROACH_DECEL * s * STEP));
  }
  return { x: p.x[k], z: p.z[k], max };
}

/**
 * Fährt wie driveTo, aber über das Straßenraster: bei größerer Entfernung über Kreuzungen (statt Luftlinie durch Häuser),
 * auf den letzten 30 m direkt zum Ziel.
 */
export function driveRoute(v: Vehicle, st: RouteState, tx: number, tz: number, stop: number, dt: number, world: ChunkManager | null, others?: readonly Other[]): number {
  const dist = Math.hypot(tx - v.x, tz - v.z);
  if (v.staged) return dist; // rückt gerade aus der Wache aus
  if (dist < 30 && !(st.area && (st.route?.length ?? 0) > 1)) { st.route = undefined; st.area = false; return driveTo(v, st, tx, tz, stop, dt, world, undefined, others); }
  if (!st.route || !st.routeTo || Math.hypot(st.routeTo.x - tx, st.routeTo.z - tz) > 25) {
    // Start an der Kreuzung VOR dem Wagen (20 m in Fahrtrichtung), nicht an der nächsten: ein Wagen kurz hinter einer Kreuzung
    // würde sonst zuerst dorthin zurückfahren (Wenden, Umweg von 30 bis 60 m)
    const y = v.group.position.y, inside = world && (isWild(v.x, v.z) || isWild(tx, tz)) ? areaRoute(v, { x: tx, z: tz }, (x, z, r) => !!world.pushOutCircle(x, z, r, y)) : null;
    st.area = !!inside;
    st.route = inside ?? planRoute(v, tx, tz, !st.aligned && v.speed < 2);
    st.routeTo = { x: tx, z: tz };
  }
  while (st.route.length > 0 && Math.hypot(st.route[0].x - v.x, st.route[0].z - v.z) < (st.area ? 5 : 12)) st.route.shift();
  let aim = st.route[0];
  if (aim && Math.hypot(aim.x - v.x, aim.z - v.z) < ORBIT_DIST) { st.nearT = (st.nearT ?? 0) + dt; if (st.nearT > ORBIT_TIME && st.route.length > 1) { st.route.shift(); st.nearT = 0; aim = st.route[0]; } } else st.nearT = 0;
  if (!aim) return driveTo(v, st, tx, tz, stop, dt, world, undefined, others);
  st.replanCd = Math.max(0, (st.replanCd ?? 0) - dt);
  const da = Math.hypot(aim.x - v.x, aim.z - v.z);
  if (st.aimRef !== aim) { st.aimRef = aim; st.aimBest = da; }
  else if (da < st.aimBest!) st.aimBest = da;
  else if (da > st.aimBest! + MISS_REPLAN && st.replanCd === 0) { // Abbiegung verpasst: sonst steuert der Wagen quer durch Blöcke auf den Wegpunkt zu
    st.route = undefined; st.aimRef = undefined; st.replanCd = MISS_COOLDOWN;
    return driveRoute(v, st, tx, tz, stop, dt, world, others);
  }
  if (!st.aligned && v.speed < 2) { // Start mit dem Heck zum Ziel: einmal in Fahrtrichtung drehen, statt im großen Kreis zu kreisen
    st.aligned = true;
    const want = Math.atan2(aim.x - v.x, aim.z - v.z);
    // Nur drehen, wenn der gedrehte Umriss frei ist: sonst stößt die Kollision den Wagen (lange Feuerwehr neben dem Rettungswagen) weg
    if (Math.abs(angleDelta(v.heading, want)) > 1.9 && (!others || footprintFree(v, want, others))) { v.heading = want; v.sync(); }
  }
  let pass: number | undefined;
  if (st.route.length > 1) { // nicht der letzte Wegpunkt: durchfahren, vor einer Kurve auf Kurventempo
    const next = st.route[1], a1 = Math.atan2(aim.x - v.x, aim.z - v.z), a2 = Math.atan2(next.x - aim.x, next.z - aim.z);
    const turn = Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1)));
    pass = st.area ? (turn > 0.5 ? 5 : 11) : turn > 0.6 && isWild(aim.x, aim.z) ? 9 : 40; // in der Stadt gibt die Fahrlinie das Kurventempo vor
  }
  const at = laneAim(v, st, st.route);
  // Ohne Spurlinie (Umland, quer zur Straße) scharf auf den Wegpunkt lenken: der sanfte Bogen verfehlt sonst enge Tore
  driveTo(v, st, aim.x, aim.z, 0.5, dt, world, pass, undefined, others, st.lane ? at : undefined); // Wegpunkte: nicht einreihen, aber nie in einen Wagen versetzen
  if (others && dist < 90) capSpeed(v, Math.sqrt(SCENE_SPEED * SCENE_SPEED + 2 * APPROACH_DECEL * Math.max(0, dist - SCENE_R))); // Einsatzfahrt: vor dem Ort auch auf dem Weg über Kreuzungen langsam
  return dist;
}
