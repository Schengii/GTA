/**
 * Fliegen und eigene Flotte (aus main.ts ausgelagert): Steuerung von Flugzeug und Hubschrauber, Zusammenstöße mit Gebäuden
 * und Flugverkehr, Anzeige, Aussteigen nach der Landung; Kauf und Spielstand der eigenen Flugzeuge und Boote.
 * Zustand über ein Env-Objekt, ohne DOM testbar.
 */
import type * as THREE from 'three';
import { Aircraft, type FlightInput } from '../vehicles/aircraft';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { BOAT_SLOTS, FLEET, FLEET_PADS, type FleetKind, type FleetSave } from './fleet';
import { BASE_GATES } from '../world/military';
import { BASE, PIER_LEN, PIER_X, PIER_Z, airportY } from '../world/terrain';
import { RUNWAY } from '../world/airport';

/** Bis zu diesem Tempo (m/s) bremst ein Hindernis das rollende Flugzeug nur ab, statt es zu zerstören. */
export const TAXI_SAFE = 15;
/** Rollhilfe: Abseits der Landebahn (am Flughafen) rollt ein Flugzeug höchstens so schnell (m/s, rund 40 km/h). */
export const TAXI_CAP = 11;

/** Am Boden abseits der Landebahn: Richtung und Abstand zur nächsten Stelle der Bahn, sonst leer. */
export function runwayHint(x: number, z: number): string {
  const nx = Math.max(RUNWAY.x0 + 40, Math.min(RUNWAY.x1 - 200, x)), dz = RUNWAY.z - z, dx = nx - x;
  const d = Math.hypot(dx, dz);
  if (Math.abs(dz) < RUNWAY.w / 2 + 8 && x > RUNWAY.x0 && x < RUNWAY.x1) return ''; // Bahn samt Randstreifen
  if (d > 900 || (x > BASE.x0 && x < BASE.x1 && z > BASE.z0 && z < BASE.z1)) return ''; // der Fliegerhorst hat eine eigene Bahn
  const dir = Math.abs(dz) >= Math.abs(dx) ? (dz > 0 ? 'Süden' : 'Norden') : dx > 0 ? 'Osten' : 'Westen';
  return ` · Startbahn ${Math.round(d)} m nach ${dir}`;
}

/** Eingabe aus gedrückten Tasten: Flugzeug mit Gas auf W/S, Hubschrauber steigt mit Leertaste. */
export function flightInput(kind: Aircraft['kind'], down: (code: string) => boolean): FlightInput {
  const k = (c: string) => (down(c) ? 1 : 0);
  const turn = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
  return kind === 'plane'
    ? { throttle: k('KeyW') - k('KeyS'), pitch: k('ArrowDown') + k('Space') - k('ArrowUp') - k('ShiftLeft'), turn }
    : { throttle: k('Space') - k('KeyC') - k('ShiftLeft'), pitch: k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'), turn };
}

/** Anzeige unten: Name, Tempo, Höhe, beim Flugzeug Gas; gelandet der Hinweis zum Aussteigen, sonst die Steuerung. */
export function flightHint(a: Pick<Aircraft, 'name' | 'kind' | 'speed' | 'throttle' | 'y'>, ground: number, landed: boolean) {
  const alt = Math.round(a.y - ground), kmh = Math.round(Math.abs(a.speed) * 3.6);
  return `${a.name} · ${kmh} km/h · Höhe ${alt} m${a.kind === 'plane' ? ` · Gas ${Math.round(a.throttle * 100)} %` : ''}`
    + (landed ? ' · F: aussteigen' : a.kind === 'plane' ? ' · W/S Gas, A/D Kurve, Leertaste/Pfeil ↓ Nase hoch' : ' · Leertaste steigen, C sinken, W/S vor/zurück');
}

/** Richtung und Entfernung zum Auftragsziel aus dem Cockpit: Pfeil links/geradeaus/rechts/hinten (Heading wächst nach links) und Strecke. */
export function goalHint(a: { x: number; z: number; heading: number }, goal: { x: number; z: number }) {
  const dx = goal.x - a.x, dz = goal.z - a.z, d = Math.hypot(dx, dz);
  let rel = Math.atan2(dx, dz) - a.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel)); // -π..π, positiv = links
  const deg = Math.abs(rel) * 180 / Math.PI;
  const arrow = deg < 15 ? '↑ geradeaus' : deg > 150 ? '↓ hinter dir' : rel > 0 ? (deg < 70 ? '↖ links' : '← links') : (deg < 70 ? '↗ rechts' : '→ rechts');
  return `Ziel ${d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m'} ${arrow}`;
}

/** Prüfpunkte für Zusammenstöße (vorwärts, seitlich): Rumpfmitte, Bug, Heck, beim Flugzeug die Flügelspitzen. */
export function hullPoints(kind: Aircraft['kind']): [number, number][] {
  const len = kind === 'plane' ? 7 : 4;
  const pts: [number, number][] = [[0, 0], [len, 0], [-len, 0]];
  if (kind === 'plane') pts.push([0, 6], [0, -6]);
  return pts;
}

export interface FlightEnv {
  down: (code: string) => boolean;
  pressed: (code: string) => boolean;
  groundHeight: (x: number, z: number, y: number) => number;
  solidAt: (x: number, y: number, z: number, r: number) => boolean;
  /** Verkehrsmaschine in der Nähe getroffen? Liefert deren Lage (sie verunglückt mit). */
  airHit: (x: number, y: number, z: number, r: number) => { x: number; y: number; z: number } | null;
  player: () => THREE.Object3D;
  explode: (x: number, y: number, z: number) => void;
  damage: (n: number) => void;
  banner: (s: string) => void;
  hint: (s: string) => void;
  /** Aktuelles Auftragsziel (Marker), falls eins läuft: wird in der Flughinweiszeile mit Richtung und Entfernung gezeigt. */
  goal?: () => { x: number; z: number } | null;
  /** Anzeige der Bordwaffen (leer bei zivilen Maschinen). */
  arms?: (a: Aircraft) => string;
  /** Spieler verlässt das Fluggerät (Absturz oder Aussteigen): `flying` zurücksetzen, Figur zeigen. */
  leave: () => void;
}

export function createFlight(env: FlightEnv) {
  /** Ein Schritt am Steuer; gibt zurück, ob der Spieler abgestürzt oder ausgestiegen ist. */
  function update(dt: number, a: Aircraft): 'crash' | 'exit' | null {
    const ground = env.groundHeight(a.x, a.z, a.y);
    const ox = a.x, oz = a.z;
    const taxiing = a.kind === 'plane' && a.onGround(ground) && runwayHint(a.x, a.z) !== '';
    if (taxiing && a.speed > TAXI_CAP) a.speed = Math.max(TAXI_CAP, a.speed - 10 * dt); // weich abbremsen (auch nach einer Landung neben der Bahn)
    let crashed = a.update(dt, flightInput(a.kind, env.down), ground, true);
    if (taxiing && a.speed > TAXI_CAP && a.onGround(ground)) a.speed = Math.max(TAXI_CAP, a.speed - 10 * dt);
    if (!crashed && a.y < ground + 150 && (Math.abs(a.speed) > 8 || a.y > ground + 1)) { // Gebäude, Masten, Bäume, Zäune
      const s = Math.sin(a.heading), c = Math.cos(a.heading), r = a.kind === 'plane' ? 1.1 : 2.2;
      crashed = hullPoints(a.kind).some(([f, sd]) => env.solidAt(a.x + s * f + c * sd, a.y + 1.2, a.z + c * f - s * sd, r));
      if (crashed && a.onGround(ground) && Math.abs(a.speed) < TAXI_SAFE) { // langsam gerollt: anstoßen statt Absturz
        a.bump(ox, oz);
        crashed = false;
        env.hint('Hindernis! Mit A/D lenken, S bremst');
        return null;
      }
      if (crashed && a.absorb()) { crashed = false; if (a.hits) env.hint(`Treffer! Panzerung hält noch ${a.armor - a.hits}×`); }
      if (crashed) a.crashed = true;
    }
    if (!crashed) { // Zusammenstoß mit Verkehrsmaschine oder Hubschrauber: beide verunglücken
      const at = env.airHit(a.x, a.y + 1, a.z, a.kind === 'plane' ? 5 : 3);
      if (at) { env.explode(at.x, at.y, at.z); a.crashed = true; crashed = true; }
    }
    const player = env.player();
    player.position.set(a.x, a.y, a.z);
    player.rotation.y = a.heading;
    if (crashed) {
      env.explode(a.x, a.y + 1, a.z);
      env.damage(999);
      a.reset();
      env.leave();
      player.position.set(a.x + 4, env.groundHeight(a.x + 4, a.z, a.y), a.z);
      env.banner('ABGESTÜRZT');
      return 'crash';
    }
    const landed = a.onGround(ground) && Math.abs(a.speed) < 4;
    const goal = env.goal?.() ?? null;
    env.hint((goal && !landed ? goalHint(a, goal) + ' · ' : '') + flightHint(a, ground, landed) + (env.arms?.(a) ?? '') + (a.kind === 'plane' && a.onGround(ground) ? runwayHint(a.x, a.z) : ''));
    if (landed && env.pressed('KeyF')) {
      env.leave();
      const off = a.kind === 'plane' ? 6 : 4;
      const ox = a.x + Math.cos(a.heading) * off, oz = a.z - Math.sin(a.heading) * off;
      player.position.set(ox, env.groundHeight(ox, oz, a.y), oz);
      return 'exit';
    }
    return null;
  }

  return { update };
}

/** Eigene Flugzeuge und Boote (Hangar-Service, siehe fleet.ts). */
export interface FleetEntry { kind: FleetKind; plane?: Aircraft; boat?: Vehicle }

export function createFleet(scene: THREE.Object3D, vehicles: Vehicle[], aircraft: Aircraft[], groundHeight: (x: number, z: number, y: number) => number) {
  const list: FleetEntry[] = [];
  function add(kind: FleetKind, at?: { x: number; z: number; heading: number }) {
    const def = FLEET[kind];
    if (kind === 'boat' || kind === 'pboat') {
      const n = list.filter((f) => f.boat).length, s = BOAT_SLOTS[n % BOAT_SLOTS.length];
      const p = at ?? { x: PIER_X + s.dx, z: PIER_Z + PIER_LEN + s.dz, heading: 0.4 };
      const v = new Vehicle(kind === 'pboat' ? { ...VEHICLE_SPECS.boat, name: def.name, color: def.color, maxSpeed: 30, accel: 8, tough: 0.3, fragile: 0.45 } : { ...VEHICLE_SPECS.boat, color: def.color }, p.x, p.z, p.heading);
      scene.add(v.group); vehicles.push(v);
      list.push({ kind, boat: v });
      return;
    }
    const n = list.filter((f) => f.plane).length, pad = FLEET_PADS[n % FLEET_PADS.length];
    const p = at ?? { x: pad.x, z: pad.z, heading: Math.PI / 2 };
    const a = new Aircraft(kind === 'heli' || kind === 'mheli' ? 'heli' : 'plane', 'Eigene ' + def.name, { x: p.x, z: p.z, y: airportY() + 0.1, heading: p.heading }, def.color, kind === 'mjet' ? { jet: true, scale: 1.1, speed: 1.3, military: true } : kind === 'jet' ? { jet: true, scale: 1 } : kind === 'plane' ? { scale: 0.75 } : kind === 'mheli' ? { speed: 1.2, military: true, attack: true } : {});
    if (kind === 'mjet' || kind === 'mheli') a.armor = 3;
    scene.add(a.group); aircraft.push(a);
    list.push({ kind, plane: a });
  }
  /** Abstellposition für den Spielstand (Flugzeuge in der Luft kehren zum Platz zurück, Wracks entfallen). */
  function save(): FleetSave[] {
    return list.flatMap((f): FleetSave[] => {
      if (f.boat) return f.boat.wrecked ? [] : [{ kind: f.kind, x: f.boat.x, z: f.boat.z, heading: f.boat.heading }];
      const a = f.plane!;
      const parked = !a.crashed && a.y <= groundHeight(a.x, a.z, a.y) + 1.5;
      return [{ kind: f.kind, x: parked ? a.x : a.home.x, z: parked ? a.z : a.home.z, heading: parked ? a.heading : a.home.heading }];
    });
  }
  return { list, add, save };
}

/** Fußposition für den Spielstand, wenn man im Flugzeug sitzt: Über dem Sperrgebiet das Tor, sonst stünde man nach dem Laden unter Beschuss. */
export function flightSaveSpot(x: number, z: number): { x: number; z: number } {
  const restricted = x > BASE.x0 - 6 && x < BASE.x1 + 6 && z > BASE.z0 - 6 && z < BASE.z1 + 6;
  return restricted ? BASE_GATES[0] : { x, z };
}
