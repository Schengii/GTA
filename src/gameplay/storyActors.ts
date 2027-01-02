/**
 * Darsteller der Missionen (nachgeladen über `quests.ts`): fahrende Ziele (Beschatten, Geleitschutz mit Verfolgern, Flucht), Wachen
 * mit Sichtkegel und Rundgang, Gegner im Schusswechsel samt Anführer und Verstärkung, wartende Gruppen für Fotoaufträge.
 * Die Regeln der Ziele stehen in `story.ts`; hier entsteht nur der Zustand (`ActorState`), den der `StoryRunner` auswertet.
 */
import { gelaende, type Taktik } from '../npc/gelaende';
import * as THREE from 'three';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { aufBonn, fahre, fluchtziel, startplatz, verfolger, weiter } from '../bonn/auftrag';
import type { ChunkManager } from '../world/chunkManager';
import { createHuman, randomLook, type Human } from '../npc/human';
import { KNOCK_TIME, RUN_OVER_DAMAGE, thrown, underWheels } from '../npc/underWheels';
import { AIM_POSES, weaponMesh } from '../combat/models';
import { capSpeed, driveTo, type RouteState } from '../traffic/autodrive';
import type { MapDot } from '../ui/minimap';
import type { ActorDef, ActorState, GangMember, GangMood } from './story';

/** Fahrt: Tempo (m/s) beim Beschatten, im Geleit und auf der Flucht; ab `START_DIST` fährt der wartende Wagen los, ab `WAIT_DIST` wartet das Geleit. */
export const TAIL_SPEED = 12, ESCORT_SPEED = 13, FLEE_SPEED = 21, START_DIST = 48, WAIT_DIST = 85;
/** Geleit: Lebenspunkte des Wagens (gewöhnlich 100). Flucht: weiter weg als `FLEE_EASE` m fährt er langsamer (einholbar), unter `STOP_HP` gibt er auf; eingekeilt nach `CORNER_TIME` s. */
export const ESCORT_HP = 150, FLEE_EASE = 110, STOP_HP = 38, CORNER_TIME = 3.5;
/** Wachen: Reichweite (m) und halber Winkel des Sichtkegels, geduckt nur `CROUCH_K` der Reichweite und `CROUCH_SLOW` des Tempos; Entdeckung baut sich in rund 1 bis 3 s auf. */
export const SIGHT = 15, SIGHT_HALF = 0.55, CROUCH_K = 0.5, CROUCH_SLOW = 0.6, ALERT_DECAY = 0.22;
/** Rennen hört man so weit (m), Schüsse ohne Schalldämpfer so weit. */
export const STEP_NOISE = 7, SHOT_NOISE = 70, QUIET_NOISE = 9;
/** Schaden an ahnungslosen Wachen zählt mehrfach (leise ausschalten). */
export const AMBUSH_MULT = 5;

type Weapon = NonNullable<GangMember['weapon']>;
/** Feuerkampf je Waffe: Schaden, Trefferchance auf 12 m, Pause zwischen Salven, Schüsse je Salve, Wunschabstand. */
const FIRE: Record<Weapon, { dmg: number; hit: number; cd: number; burst: number; range: number }> = {
  pistol: { dmg: 8, hit: 0.32, cd: 1.3, burst: 1, range: 13 },
  smg: { dmg: 5, hit: 0.28, cd: 1.5, burst: 4, range: 12 },
  shotgun: { dmg: 16, hit: 0.4, cd: 1.9, burst: 1, range: 8 },
  rifle: { dmg: 9, hit: 0.34, cd: 1.6, burst: 3, range: 19 },
};
const FIRE_REACH = 34, WALK = 1.35, RUN = 3.7;
/** Weiter weg als `ENGAGE` m bleiben Gegner an ihrem Platz; mehr als `SHOOTERS` zielen nie gleich gut (sonst entscheidet nur die Zahl). */
export const ENGAGE = 75, SHOOTERS = 3;

export interface ActorEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  world: ChunkManager | null;
  player(): { x: number; y: number; z: number };
  playerCar(): Vehicle | null;
  crouched(): boolean;
  groundHeight(x: number, z: number, hint?: number): number;
  blocked(x: number, z: number): boolean;
  /** Freie Sicht von A nach B (Häuser, geduckt auch Wagen). */
  sees(ax: number, az: number, bx: number, bz: number): boolean;
  /** Draußen und treffbar. */
  canBeShot(): boolean;
  hurt(dmg: number): void;
  shot(x: number, y: number, z: number, weapon: Weapon): void;
  sparks(x: number, y: number, z: number, n: number): void;
  banner(t: string): void;
  xp(n: number): void;
  ranOver(x: number, y: number, z: number, v: Vehicle): void;
  rnd(): number;
}

interface Driver {
  kind: 'car'; tag: string; def: Extract<ActorDef, { kind: 'car' }>; v: Vehicle; st: RouteState;
  waiting: boolean; arrived: boolean; out: boolean; alert: number; corner: number;
  /** Flucht: aktuelles Ziel. */ goal: { x: number; z: number } | null;
  /** Geleit: Strecke zu Beginn, nächste Welle, Verfolger. */ total: number; wave: number; raiders: Raider[];
  hp: number; still: number; ref: { x: number; z: number }; person: Human | null; yieldT: number;
}
interface Raider { v: Vehicle; st: RouteState; cd: number; still: number; ref: { x: number; z: number }; out: boolean }
interface Member {
  /** Klettern und Deckung (`npc/gelaende.ts`) */ taktik?: Taktik;
  m: GangMember; h: Human; x: number; y: number; z: number; face: number; hp: number; max: number;
  /** Rundgang: nächster Punkt, Pause dort. */ leg: number; rest: number;
  alert: number; downT: number; stun: number; cd: number; burst: number; strafe: number; strafeT: number; look: number; sees: boolean; lookT: number;
}
interface Gang { kind: 'gang'; tag: string; mood: GangMood; members: Member[]; /** Verstärkung, die noch nicht da ist */ later: GangMember[]; wave: number; alert: number; hostile: boolean; /** Anführer gestellt: Zeit, seit die übrigen aufgeben (0 = Kampf läuft) */ over: number; /** abgestellte Wagen (Deckung) */ cars: Vehicle[]; /** zielen gerade */ aiming: number }
type Actor = Driver | Gang;

const angle = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const GUARD = { shirt: 0x2b2d33, pants: 0x1e2026, hair: 0x15100c };

/** Zuwachs der Entdeckung je Sekunde, wenn die Wache den Spieler sieht: nah schnell, am Rand des Blickfelds langsam. */
export const alertRate = (d: number, range: number) => 0.45 + 1.5 * Math.max(0, 1 - d / range);
/** Sieht eine Wache mit Blick `face` bei Abstand (dx, dz) hin? `range` schon mit Ducken verrechnet; ganz nah (2 m) spürt sie jeden. */
export function inCone(dx: number, dz: number, face: number, range: number): boolean {
  const d = Math.hypot(dx, dz);
  return d < range && (d < 2 || Math.abs(angle(face, Math.atan2(dx, dz))) < SIGHT_HALF);
}

/** Abstand (m) eines Punkts von der Karosserie, innen 0 bis negativ. */
export function carGap(v: Vehicle, x: number, z: number): number {
  const s = Math.sin(v.heading), c = Math.cos(v.heading), dx = x - v.x, dz = z - v.z;
  const l = Math.abs(dx * s + dz * c) - v.spec.length / 2, w = Math.abs(dx * c - dz * s) - v.spec.width / 2;
  return l > 0 && w > 0 ? Math.hypot(l, w) : Math.max(l, w);
}

export function createStoryActors(env: ActorEnv) {
  const actors = new Map<string, Actor>();
  /** Freigegebene Figuren: verschwinden, sobald der Spieler weg ist. */
  let leftovers: { h: Human; x: number; z: number; t: number }[] = [];
  let last = { x: 0, z: 0 }, pace = 0; // Tempo des Spielers (Schritte hört man)

  // ---------------------------------------------------------------- Sichtkegel am Boden
  const CONES = 12, coneGeo = new THREE.CircleGeometry(1, 14, Math.PI / 2 - SIGHT_HALF, SIGHT_HALF * 2).rotateX(Math.PI / 2).scale(1, 1, 1);
  const coneMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, CONES);
  cones.count = 0; cones.frustumCulled = false; cones.visible = false; cones.renderOrder = 2;
  cones.setColorAt(0, new THREE.Color(1, 1, 1));
  env.scene.add(cones);
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), pos3 = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color();
  function drawCones() {
    let n = 0;
    const range = SIGHT * (env.crouched() ? CROUCH_K : 1);
    for (const a of actors.values()) if (a.kind === 'gang' && a.mood === 'guard' && !a.hostile) for (const m of a.members) {
      if (m.hp <= 0 || n >= CONES) continue;
      quat.setFromAxisAngle(UP, m.look);
      mat4.compose(pos3.set(m.x, m.y + 0.07, m.z), quat, scl.set(range, 1, range));
      cones.setMatrixAt(n, mat4);
      cones.setColorAt(n++, col.setRGB(1, 0.95 - 0.85 * m.alert, 0.35 - 0.3 * m.alert));
    }
    cones.count = n; cones.visible = n > 0;
    if (n) { cones.instanceMatrix.needsUpdate = true; cones.instanceColor!.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- Fahrzeuge
  const nearCar = (x: number, z: number, r: number, skip?: Vehicle) => env.vehicles.some((o) => o !== skip && Math.hypot(o.x - x, o.z - z) < r);
  function spawnCar(spec: keyof typeof VEHICLE_SPECS, x: number, z: number, heading: number, color?: number): Vehicle {
    const base = VEHICLE_SPECS[spec], v = new Vehicle(color === undefined ? base : { ...base, color }, x, z, heading);
    v.aiControlled = true; v.disposable = false;
    env.scene.add(v.group); env.vehicles.push(v);
    return v;
  }
  /** Freier Platz auf der rechten Spur, in Fahrtrichtung `h`; notfalls ein Stück weiter hinten. */
  function laneSpot(x: number, z: number, h: number, len: number): { x: number; z: number } {
    const s = Math.sin(h), c = Math.cos(h);
    for (const back of [0, 8, 16, -8, 24]) {
      const px = x - s * back - c * 2.3, pz = z - c * back + s * 2.3;
      if (!nearCar(px, pz, len / 2 + 3) && !env.world?.pushOutCircle(px, pz, 1.4)) return { x: px, z: pz };
    }
    return { x: x - c * 2.3, z: z + s * 2.3 };
  }
  const freshState = (): RouteState => ({ side: 0, stuckT: 0, reverseT: 0 });

  function startCar(tag: string, def: Extract<ActorDef, { kind: 'car' }>): Driver {
    const aim = def.to ?? fleeGoal(def.x, def.z), dx = aim.x - def.x, dz = aim.z - def.z;
    const h = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : dz > 0 ? 0 : Math.PI; // längs der Straße
    const len = VEHICLE_SPECS[def.spec].length, p = aufBonn(def.x, def.z) ? startplatz(def.x, def.z, aim, (x, z) => !nearCar(x, z, len / 2 + 3) && !env.world?.pushOutCircle(x, z, 1.1)) : { ...laneSpot(def.x, def.z, h, len), h };
    const v = spawnCar(def.spec, p.x, p.z, p.h, def.mode === 'escort' ? 0x3a5f8a : def.mode === 'tail' ? 0x2a2c30 : 0x7a2420);
    if (def.mode === 'escort') v.hp = ESCORT_HP;
    return { kind: 'car', tag, def, v, st: freshState(), waiting: true, arrived: false, out: false, alert: 0, corner: 0, goal: def.to, total: Math.hypot(dx, dz), wave: 0, raiders: [], hp: v.hp, still: 0, ref: { x: v.x, z: v.z }, person: null, yieldT: 0 };
  }

  /** Fluchtziel: Kreuzung 250 bis 420 m entfernt, vom Spieler weg, in der Stadt. */
  function fleeGoal(x: number, z: number): { x: number; z: number } {
    const p = env.player();
    if (aufBonn(x, z)) return fluchtziel(x, z, p, env.rnd);
    let best = { x: x + 248, z }, score = -Infinity;
    for (let i = 0; i < 10; i++) {
      const a = env.rnd() * Math.PI * 2, d = 250 + env.rnd() * 170;
      const gx = 55 + Math.round((x + Math.sin(a) * d - 55) / 62) * 62, gz = 55 + Math.round((z + Math.cos(a) * d - 55) / 62) * 62;
      if (Math.abs(gx) > 620 || Math.abs(gz) > 620) continue;
      const s = Math.hypot(gx - p.x, gz - p.z) - Math.hypot(p.x - x, p.z - z) + env.rnd() * 60;
      if (s > score) { score = s; best = { x: gx, z: gz }; }
    }
    return best;
  }

  const halt = (v: Vehicle, dt: number) => v.update(dt, { throttle: v.forwardSpeed > 1 ? -1 : 0, steer: 0, handbrake: true }, env.world);

  function updateCar(a: Driver, dt: number) {
    const v = a.v, p = env.player(), d = Math.hypot(p.x - v.x, p.z - v.z);
    if (env.playerCar() === v) { a.out = true; return; } // der Spieler hat ihn übernommen
    if (v.wrecked) { a.out = true; updateRaiders(a, dt); return; }
    if (a.def.mode === 'flee') return updateFlee(a, dt, d);
    if (a.def.mode === 'tail' && v.hp < a.hp - 12 && d < 60) a.alert = 1; // gerammt oder beschossen
    a.hp = v.hp;
    if (a.arrived) { halt(v, dt); updateRaiders(a, dt); return; }
    if (a.waiting) { if (d < (a.total && a.def.mode === 'escort' && a.wave ? WAIT_DIST * 0.6 : START_DIST)) a.waiting = false; }
    else if (a.def.mode === 'escort' && d > WAIT_DIST) a.waiting = true;
    if (a.waiting) { halt(v, dt); updateRaiders(a, dt); return; }
    const to = a.def.to!;
    const rest = fahre(v, a.st, to.x, to.z, 4, dt, env.world, env.vehicles, false);
    capSpeed(v, a.def.mode === 'tail' ? TAIL_SPEED : ESCORT_SPEED);
    unstick(a, dt, to, d);
    if (rest < 7 || (rest < 16 && a.still > 5)) { a.arrived = true; a.still = 0; }
    if (a.def.mode === 'escort' && a.def.raiders > 0 && a.wave < a.def.raiders) { // Verfolger gleichmäßig über die Strecke
      const done = 1 - Math.hypot(to.x - v.x, to.z - v.z) / Math.max(1, a.total);
      if (done > (a.wave + 1) / (a.def.raiders + 1.6)) { a.wave++; spawnRaider(a); }
    }
    updateRaiders(a, dt);
  }

  /** Festgefahren (Poller, Sperre): neu planen, außer Sicht des Spielers ein Stück voraus weiterfahren. */
  function unstick(a: { v: Vehicle; st: RouteState; still: number; ref: { x: number; z: number } }, dt: number, to: { x: number; z: number }, playerDist: number) {
    if (Math.hypot(a.v.x - a.ref.x, a.v.z - a.ref.z) > 5) { a.ref = { x: a.v.x, z: a.v.z }; a.still = 0; return; }
    const before = a.still;
    a.still += dt;
    if (before < 6 && a.still >= 6) { a.st.route = undefined; a.st.reverseT = 1.2; }
    if (a.still > 14 && playerDist > 55) {
      const w = aufBonn(a.v.x, a.v.z) ? weiter(a.v, to) : a.st.route?.[0] ?? to;
      if (!nearCar(w.x, w.z, 6, a.v)) { a.v.x = w.x; a.v.z = w.z; a.v.vx = 0; a.v.vz = 0; a.v.sync(); a.st.route = undefined; a.still = 0; a.ref = { x: w.x, z: w.z }; }
    }
  }

  function updateFlee(a: Driver, dt: number, d: number) {
    const v = a.v;
    if (a.yieldT > 0) { // gibt auf: rollt aus, Fahrer steigt mit erhobenen Händen aus
      a.yieldT += dt;
      halt(v, dt);
      if (v.speed < 1.2 && !a.person) {
        const h = createHuman({ ...randomLook(), shirt: 0x7a1f1a }), q = v.doorPoint(0.9);
        h.group.position.set(q.x, env.groundHeight(q.x, q.z, v.group.position.y + 0.5), q.z);
        env.scene.add(h.group);
        a.person = h; a.out = true;
      }
      if (a.person) { const p = env.player(); a.person.group.rotation.y = Math.atan2(p.x - a.person.group.position.x, p.z - a.person.group.position.z); a.person.handsUp(1); a.person.animate(0, dt); }
      return;
    }
    if (a.waiting && d < START_DIST) a.waiting = false;
    if (a.waiting) { halt(v, dt); return; }
    if (!a.goal || Math.hypot(a.goal.x - v.x, a.goal.z - v.z) < 40) { a.goal = fleeGoal(v.x, v.z); a.st.route = undefined; }
    fahre(v, a.st, a.goal.x, a.goal.z, 0, dt, env.world, undefined, true);
    capSpeed(v, d > FLEE_EASE ? 13 : FLEE_SPEED);
    unstick(a, dt, a.goal, d);
    a.corner = v.speed < 2 && d < 11 ? a.corner + dt : 0;
    if (v.hp < STOP_HP || a.corner > CORNER_TIME) { a.yieldT = 0.01; v.hp = Math.max(v.hp, 12); }
  }

  /** Verfolger: kommt aus einer Querstraße von hinten, rammt den Wagen und schießt auf den Spieler. */
  function spawnRaider(a: Driver) {
    const v = a.v, p = env.player();
    let best: { x: number; z: number; heading?: number } | null = aufBonn(v.x, v.z) ? verfolger(v, p, (x, z) => !nearCar(x, z, 7) && !env.world?.pushOutCircle(x, z, 1.4), env.rnd) : null, bd = Infinity;
    const ci = Math.round((v.x - 55) / 62), cj = Math.round((v.z - 55) / 62);
    if (!aufBonn(v.x, v.z)) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const x = 55 + (ci + i) * 62, z = 55 + (cj + j) * 62, d = Math.hypot(x - v.x, z - v.z), ahead = ((x - v.x) * Math.sin(v.heading) + (z - v.z) * Math.cos(v.heading)) / (d || 1);
      if (d < 75 || d > 170 || Math.hypot(x - p.x, z - p.z) < 60 || nearCar(x, z, 9) || env.world?.pushOutCircle(x, z, 2)) continue;
      const s = Math.abs(d - 100) + (ahead > 0.4 ? 60 : 0);
      if (s < bd) { bd = s; best = { x, z }; }
    }
    if (!best) return;
    const r = spawnCar(a.raiders.length % 2 ? 'muscle' : 'suv', best.x, best.z, best.heading ?? Math.atan2(v.x - best.x, v.z - best.z), 0x16171a);
    a.raiders.push({ v: r, st: freshState(), cd: 2, still: 0, ref: { x: r.x, z: r.z }, out: false });
    env.banner('VERFOLGER!');
  }
  function updateRaiders(a: Driver, dt: number) {
    const v = a.v, p = env.player();
    for (const r of a.raiders) {
      if (r.out) { if (!r.v.wrecked && env.playerCar() !== r.v) halt(r.v, dt); continue; }
      if (r.v.wrecked || r.v.hp < 35 || env.playerCar() === r.v) { r.out = true; r.v.aiControlled = false; r.v.disposable = true; env.xp(20); continue; }
      const d = Math.hypot(v.x - r.v.x, v.z - r.v.z);
      if (a.out || a.arrived) { r.out = true; r.v.disposable = true; continue; }
      if (d < 30) driveTo(r.v, r.st, v.x + v.vx * 0.4, v.z + v.vz * 0.4, 0, dt, env.world, 14); else fahre(r.v, r.st, v.x, v.z, 0, dt, env.world, undefined, true);
      capSpeed(r.v, d > 40 ? 24 : 17);
      unstick(r, dt, v, Math.hypot(p.x - r.v.x, p.z - r.v.z));
      r.cd -= dt;
      const dp = Math.hypot(p.x - r.v.x, p.z - r.v.z);
      if (r.cd <= 0 && (dp < 30 || d < 22) && env.sees(r.v.x, r.v.z, dp < 30 ? p.x : v.x, dp < 30 ? p.z : v.z)) {
        r.cd = 1.2 + env.rnd() * 0.7;
        const y = r.v.group.position.y + 1.2;
        env.shot(r.v.x, y, r.v.z, 'smg');
        if (dp < 30 && env.canBeShot()) { if (env.rnd() < 0.3) env.hurt(6); }
        else if (d < 22) { v.damage(3); env.sparks(v.x, v.group.position.y + 1, v.z, 3); }
      }
    }
  }

  // ---------------------------------------------------------------- Figuren
  function addMember(g: Gang, m: GangMember) {
    const look = m.boss ? { shirt: 0xe9e4d8, pants: 0xe0dacb, skin: 0xd9a577, hair: 0x15100c, shoes: 0x3a2a18, scale: 1.06, beard: true, ...(m.shirt === undefined ? {} : { shirt: m.shirt, pants: m.shirt, beard: false }) } : { ...randomLook(), ...GUARD, ...(m.shirt === undefined ? {} : { shirt: m.shirt }) };
    const h = createHuman(look), y = env.groundHeight(m.x, m.z), hp = m.hp ?? 80;
    h.group.position.set(m.x, y, m.z);
    if (g.mood !== 'meeting') h.hold(weaponMesh(m.weapon ?? 'pistol'));
    env.scene.add(h.group);
    const face = m.face ?? 0;
    g.members.push({ m, h, x: m.x, y, z: m.z, face, look: face, hp, max: hp, leg: 0, rest: env.rnd() * 2, alert: 0, downT: 0, stun: 0, cd: 0.7 + env.rnd(), burst: 0, strafe: env.rnd() < 0.5 ? -1 : 1, strafeT: env.rnd() * 2, sees: false, lookT: env.rnd() * 0.15 });
  }
  function startGang(tag: string, def: Extract<ActorDef, { kind: 'gang' }>): Gang {
    const g: Gang = { kind: 'gang', tag, mood: def.mood, members: [], later: def.list.filter((m) => m.wave), wave: 0, alert: def.mood === 'hostile' ? 1 : 0, hostile: def.mood === 'hostile', over: 0, cars: [], aiming: 0 };
    for (const c of def.cars ?? []) if (!nearCar(c.x, c.z, 3)) { const v = spawnCar(c.spec, c.x, c.z, c.h, c.color); v.aiControlled = false; g.cars.push(v); }
    for (const m of def.list) if (!m.wave) addMember(g, m);
    return g;
  }
  const alive = (g: Gang) => g.members.filter((m) => m.hp > 0);
  function makeHostile(g: Gang) { if (g.mood === 'meeting') return; g.hostile = true; g.alert = 1; }

  /** Steht (x, z) in einem der Wagen? Näher heran als bisher zählt; heraus darf man immer. */
  const inCar = (cars: readonly Vehicle[], m: Member, x: number, z: number) => cars.some((v) => carGap(v, x, z) < 0.35 && carGap(v, x, z) < carGap(v, m.x, m.z));
  /** Ein Schritt in Richtung `h`, an Hindernissen und Wagen seitlich vorbei. */
  function walk(m: Member, h: number, speed: number, dt: number, cars: readonly Vehicle[]): boolean {
    for (const off of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
      const a = h + off, nx = m.x + Math.sin(a) * speed * dt, nz = m.z + Math.cos(a) * speed * dt;
      if (env.blocked(m.x + Math.sin(a) * 0.6, m.z + Math.cos(a) * 0.6) || inCar(cars, m, nx, nz)) continue;
      m.x = nx; m.z = nz; m.y = env.groundHeight(nx, nz, m.y);
      return true;
    }
    return false;
  }

  function updateGang(g: Gang, dt: number) {
    const cars = env.vehicles.filter((v) => g.members.some((m) => Math.hypot(v.x - m.x, v.z - m.z) < 8)); // im Weg stehende Wagen
    const p = env.player(), car = env.playerCar(), range = SIGHT * (env.crouched() && !car ? CROUCH_K : 1);
    const boss = g.members.find((m) => m.m.boss);
    if (boss && boss.hp <= 0) { g.over += dt; g.later = []; } // ohne Anführer geben alle auf
    if (g.later.length && g.hostile) { // Verstärkung
      const left = alive(g).length, k = boss ? boss.hp / boss.max : 0, w = Math.min(...g.later.map((m) => m.wave!));
      if (boss ? k < 1 - 0.32 * w || left <= 1 : left <= 1) {
        const come = g.later.filter((m) => m.wave === w);
        g.later = g.later.filter((m) => m.wave !== w); g.wave = w;
        for (const m of come) addMember(g, m);
        env.banner(boss ? `${boss.m.boss!.toUpperCase()} RUFT VERSTÄRKUNG` : 'VERSTÄRKUNG!');
      }
    }
    let top = 0, aiming = 0;
    for (const m of g.members) {
      const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz) || 1;
      if (m.hp > 0 && m.stun <= 0) runOver(g, m);
      if (m.hp <= 0 || m.stun > 0) {
        if (m.taktik) { m.taktik = undefined; m.h.crouch(0); m.h.handsUp(0); m.y = env.groundHeight(m.x, m.z, m.y + 0.5); m.h.group.position.y = m.y; } // fällt von der Mauer
        m.downT += dt;
        if (m.hp <= 0 && m.m.boss) { m.h.setAim(false); m.h.hold(null); m.h.kneel(Math.min(1, m.downT / 0.6)); m.h.handsUp(Math.min(1, m.downT / 0.6)); } // der Anführer gibt auf
        else m.h.fall(Math.min(1, m.downT / 0.35));
        m.h.animate(0, dt);
        if (m.stun > 0 && (m.stun -= dt) <= 0 && m.hp > 0) { m.stun = 0; m.downT = 0; m.h.fall(0); }
        continue;
      }
      m.lookT -= dt;
      if (m.lookT <= 0 && aufBonn(m.x, m.z)) { m.y = env.groundHeight(m.x, m.z); m.h.group.position.y = m.y; } // die Kachel lädt oft erst nach der Figur
      if (m.lookT <= 0) { m.lookT = 0.15; m.sees = d < (g.hostile ? FIRE_REACH : range + 2) && env.sees(m.x, m.z, p.x, p.z); }
      let speed = 0;
      if (g.mood === 'meeting') { m.h.group.rotation.y = m.face; m.h.phone(m.m.weapon === undefined && Math.sin(m.x * 7) > 0.6); m.h.animate(0, dt); continue; }
      if (g.over) { // Waffe weg, Hände hoch, Blick zum Spieler
        if (m.burst >= 0) { m.burst = -1; m.h.setAim(false); m.h.hold(null); }
        m.face += angle(m.face, Math.atan2(dx, dz)) * Math.min(1, dt * 4); m.h.handsUp(Math.min(1, g.over / 0.5));
      } else if (g.hostile) { speed = d > ENGAGE && !m.sees ? 0 : fight(m, dt, dx, dz, d, Math.min(1, SHOOTERS / Math.max(1, g.aiming)), cars); if (m.sees && d < FIRE_REACH) aiming++; }
      else {
        speed = patrol(m, dt, cars);
        const visible = m.sees && inCone(dx, dz, m.look, range), body = g.members.some((o) => o !== m && o.hp <= 0 && !o.m.boss && inCone(o.x - m.x, o.z - m.z, m.look, SIGHT * 0.8) && env.sees(m.x, m.z, o.x, o.z));
        const heard = pace > 4.4 && d < STEP_NOISE && !car;
        m.alert = Math.max(0, Math.min(1, m.alert + (visible ? dt * alertRate(d, range) * (range < SIGHT ? CROUCH_SLOW : 1) : heard ? dt * 0.6 : body ? dt * 0.8 : -dt * ALERT_DECAY)));
        if (visible || heard || m.alert > 0.35) { if (visible || heard) m.look += angle(m.look, Math.atan2(dx, dz)) * Math.min(1, dt * 4); m.rest = Math.max(m.rest, 0.8); }
        if (m.alert >= 1) makeHostile(g);
        top = Math.max(top, m.alert);
      }
      m.h.group.position.set(m.x, m.y, m.z);
      m.h.group.rotation.y = g.hostile ? m.face : m.look;
      m.h.animate(speed, dt);
    }
    if (!g.hostile) g.alert = top;
    g.aiming = aiming;
  }

  function patrol(m: Member, dt: number, cars: readonly Vehicle[]): number {
    m.h.setAim(false);
    const w = m.m.walk;
    if (m.rest > 0) { // steht: Blick schwenkt langsam hin und her
      m.rest -= dt;
      if (m.alert < 0.05) m.look = m.face + Math.sin((m.x + m.z) * 0.7 + performance_t * 0.8) * 0.55;
      return 0;
    }
    if (!w?.length) { m.rest = 2; return 0; }
    const t = w[m.leg % w.length], dx = t.x - m.x, dz = t.z - m.z;
    if (Math.hypot(dx, dz) < 0.5) { m.leg++; m.rest = 1.5 + env.rnd() * 2; m.face = m.look; return 0; }
    const h = Math.atan2(dx, dz);
    m.look += angle(m.look, h) * Math.min(1, dt * 5); m.face = m.look;
    return walk(m, h, WALK, dt, cars) ? WALK : (m.leg++, 0);
  }

  /** Feuerkampf: auf Schussweite heran, seitlich ausweichen, Salven; ohne Sicht dem Spieler nach. */
  function fight(m: Member, dt: number, dx: number, dz: number, d: number, crowd: number, cars: readonly Vehicle[]): number {
    const f = FIRE[m.m.weapon ?? 'pistol'], to = Math.atan2(dx, dz);
    let speed = 0; const G = gelaende.an, p = env.player();
    const platz = G?.deckung(m, m.h, m.y, p.x, p.z, dt, d > 5 && d < f.range + 6 && !m.m.boss && !env.playerCar() && m.taktik?.y == null) ?? null, kletter = platz ? null : m.sees ? (m.taktik?.y != null ? G?.klettern(m, m.h, m.y, p.x, p.z, dt) : null) : G?.klettern(m, m.h, m.y, p.x, p.z, dt);
    if (kletter === 'klettert') { m.h.setAim(false); m.y = m.taktik?.y ?? env.groundHeight(m.x, m.z, m.y + 0.5); return 0; }
    m.strafeT -= dt;
    if (m.strafeT <= 0) { m.strafeT = 1.4 + env.rnd() * 2.2; m.strafe = env.rnd() < 0.35 ? 0 : -m.strafe || (env.rnd() < 0.5 ? 1 : -1); }
    if (platz) { const a = platz.x - m.x, b = platz.z - m.z, w = Math.hypot(a, b); if (!platz.da) { const s = Math.min(RUN, w / dt); m.x += (a / (w || 1)) * s * dt; m.z += (b / (w || 1)) * s * dt; m.y = env.groundHeight(m.x, m.z, m.y); speed = RUN; } }
    else if (kletter === 'gerade') { m.x += Math.sin(to) * RUN * dt; m.z += Math.cos(to) * RUN * dt; m.y = env.groundHeight(m.x, m.z, m.y); speed = RUN; }
    else if (!m.sees || d > f.range + 5) { if (walk(m, to + (m.sees ? 0 : m.strafe * 0.5), RUN, dt, cars)) speed = RUN; }
    else if (d < f.range * 0.45) { if (walk(m, to + Math.PI, WALK * 1.6, dt, cars)) speed = WALK * 1.6; }
    else if (m.strafe && m.burst <= 0) { if (walk(m, to + m.strafe * Math.PI / 2, WALK * 1.5, dt, cars)) speed = WALK * 1.5; }
    m.face = to; m.look = to;
    const aiming = m.sees && d < FIRE_REACH && !(platz && platz.da && !platz.auf);
    m.h.setAim(aiming, AIM_POSES[m.m.weapon ?? 'pistol']);
    m.cd -= dt;
    if (!aiming || m.cd > 0 || !env.canBeShot()) return speed;
    if (m.burst <= 0) m.burst = f.burst;
    m.burst--;
    m.cd = m.burst > 0 ? 0.11 : f.cd * (0.8 + env.rnd() * 0.6);
    env.shot(m.x + Math.sin(to) * 0.7, m.y + 1.35, m.z + Math.cos(to) * 0.7, m.m.weapon ?? 'pistol');
    const chance = f.hit * crowd * Math.min(1.3, 14 / Math.max(6, d)) * (pace > 4 ? 0.65 : 1) * (env.crouched() ? 0.7 : 1) * (env.playerCar() ? 0.6 : 1);
    if (env.rnd() < chance) env.hurt(f.dmg);
    return speed;
  }

  function wound(g: Gang, m: Member, dmg: number, byPlayer = true): 'hit' | 'killed' {
    if (m.hp <= 0) return 'hit';
    const sneaky = !g.hostile && g.mood === 'guard' && m.alert < 0.9;
    m.hp -= sneaky ? dmg * AMBUSH_MULT : dmg;
    if (m.hp > 0) { makeHostile(g); return 'hit'; }
    m.hp = 0; m.downT = 0; m.h.setAim(false); m.h.hold(null);
    if (byPlayer) env.xp(m.m.boss ? 120 : 15);
    return 'killed';
  }
  function runOver(g: Gang, m: Member) {
    const v = underWheels(env.vehicles, m.x, m.y, m.z);
    if (!v) return;
    const push = thrown(v);
    env.ranOver(m.x, m.y, m.z, v);
    m.x += push.x; m.z += push.z; m.h.group.position.set(m.x, m.y, m.z);
    m.stun = KNOCK_TIME; m.downT = 0;
    makeHostile(g);
    wound(g, m, Math.abs(v.speed) * RUN_OVER_DAMAGE * (m.m.boss ? 0.5 : 1), env.playerCar() === v);
  }

  let performance_t = 0; // eigene Uhr (Blickschwenk), ohne `performance.now` für Tests
  function removeGang(g: Gang, now: boolean) {
    for (const m of g.members) if (now) env.scene.remove(m.h.group); else leftovers.push({ h: m.h, x: m.x, z: m.z, t: 0 });
  }

  return {
    /** Darsteller aufstellen; eine Gruppe mit gleichem Namen wird übernommen (Wachen werden zu Gegnern). */
    start(tag: string, def: ActorDef) {
      const old = actors.get(tag);
      if (old?.kind === 'gang' && def.kind === 'gang') { if (def.mood === 'hostile') { old.mood = 'hostile'; makeHostile(old); } if (alive(old).length || old.later.length) return; }
      if (old) this.drop(tag, false);
      actors.set(tag, def.kind === 'car' ? startCar(tag, def) : startGang(tag, def));
    },
    has: (tag: string) => actors.has(tag),
    /** Aufräumen: `keep` lässt Wagen und Figuren stehen, bis der Spieler weg ist. */
    drop(tag: string, keep: boolean) {
      const a = actors.get(tag);
      if (!a) return;
      actors.delete(tag);
      if (a.kind === 'gang') removeGang(a, !keep);
      for (const v of a.kind === 'gang' ? a.cars : [a.v, ...a.raiders.map((r) => r.v)]) {
        if (env.playerCar() === v) { v.aiControlled = false; v.disposable = true; continue; }
        v.aiControlled = false; v.disposable = true;
        if (!keep) { env.scene.remove(v.group); const k = env.vehicles.indexOf(v); if (k >= 0) env.vehicles.splice(k, 1); }
      }
      if (a.kind === 'car' && a.person) { if (keep) leftovers.push({ h: a.person, x: a.person.group.position.x, z: a.person.group.position.z, t: 0 }); else env.scene.remove(a.person.group); }
    },
    state(tag: string): ActorState | null {
      const a = actors.get(tag);
      if (!a) return null;
      if (a.kind === 'car') return { x: a.v.x, z: a.v.z, arrived: a.arrived, out: a.out, alert: a.alert, alive: a.raiders.filter((r) => !r.out).length, waiting: a.waiting };
      const live = alive(a), boss = a.members.find((m) => m.m.boss && m.hp > 0), p = env.player();
      const near = boss ?? live.sort((q, r) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(r.x - p.x, r.z - p.z))[0] ?? a.members[0];
      // Ist der Anführer gestellt, geben auch die übrigen auf
      const lost = a.members.some((m) => m.m.boss && m.hp <= 0);
      return { x: near?.x ?? 0, z: near?.z ?? 0, arrived: false, out: false, alert: a.alert, alive: lost ? 0 : live.length + a.later.length, boss: boss ? { name: boss.m.boss!, k: boss.hp / boss.max } : undefined };
    },
    update(dt: number) {
      const p = env.player();
      performance_t += dt;
      if (dt > 0) { const v = Math.hypot(p.x - last.x, p.z - last.z) / dt; pace += ((v > 40 ? 0 : v) - pace) * Math.min(1, dt * 8); last = { x: p.x, z: p.z }; }
      for (const a of actors.values()) if (a.kind === 'car') updateCar(a, dt); else updateGang(a, dt);
      if (leftovers.length) leftovers = leftovers.filter((l) => { l.t += dt; if (Math.hypot(l.x - p.x, l.z - p.z) < 70 && l.t < 60) return true; env.scene.remove(l.h.group); return false; });
      drawCones();
    },
    /** Schuss des Spielers bei (x, z): Wachen in Hörweite greifen an. */
    noise(x: number, z: number, muffled: boolean) {
      const r = muffled ? QUIET_NOISE : SHOT_NOISE;
      for (const a of actors.values()) if (a.kind === 'gang' && !a.hostile && a.mood === 'guard' && a.members.some((m) => m.hp > 0 && Math.hypot(m.x - x, m.z - z) < r)) makeHostile(a);
    },
    /** Treffbare Figuren (`threat` nur, wer angreift). */
    foes() {
      const out: { x: number; z: number; feetY: number; hockt?: boolean; threat: boolean; hit(dmg: number): 'hit' | 'killed' }[] = [];
      for (const a of actors.values()) if (a.kind === 'gang') for (const m of a.members) if (m.hp > 0) out.push({ x: m.x, z: m.z, feetY: m.y, hockt: m.taktik?.hockt, threat: a.mood !== 'meeting' && !a.over, hit: (dmg) => wound(a, m, dmg) });
      return out;
    },
    /** Schüsse im Umkreis laufender Kämpfe sind Teil des Auftrags (keine Fahndung). */
    selfDefense(x: number, z: number) {
      for (const a of actors.values()) {
        if (a.kind === 'gang' && a.mood !== 'meeting' && !a.over && a.members.some((m) => m.hp > 0 && Math.hypot(m.x - x, m.z - z) < 80)) return true;
        if (a.kind === 'car' && a.def.mode !== 'tail' && (a.def.mode === 'flee' || a.raiders.some((r) => !r.out)) && Math.hypot(a.v.x - x, a.v.z - z) < 120) return true;
      }
      return false;
    },
    /** Gegner und Verfolger auf der Minikarte. */
    dots(out: MapDot[]) {
      for (const a of actors.values()) {
        if (a.kind === 'gang') { if (a.mood !== 'meeting' && !a.over) for (const m of a.members) if (m.hp > 0) out.push({ x: m.x, z: m.z, color: a.hostile ? '#ff4a3a' : '#ffb84a', r: 3 }); }
        else for (const r of a.raiders) if (!r.out) out.push({ x: r.v.x, z: r.v.z, color: '#ff4a3a', r: 4 });
      }
    },
    clear() { for (const t of [...actors.keys()]) this.drop(t, false); },
    /** Für Tests. */
    get all() { return actors; },
    meshes: [cones] as THREE.Object3D[],
  };
}
export type StoryActors = ReturnType<typeof createStoryActors>;
