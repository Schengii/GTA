/** Einsatzfahrten im Dienstwagen (Taste J): Einsatzorte einrichten, Ereignisse verdrahten, Fluchtwagen steuern (aus main.ts ausgelagert). */
import * as THREE from 'three';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { createHuman, randomLook } from '../npc/human';
import { BLOCK, ROAD, HOSPITAL_BLOCK, groundHeight, scrapGateNear } from '../world/city';
import { bedOf, setBed } from '../traffic/flatbedModel';
import { BED_FRONT, BED_REAR, BED_SLIDE, BED_TILT, BED_TOP } from '../traffic/flatbedDims';
import { CELL } from '../world/dims';
import type { ChunkManager } from '../world/chunkManager';
import { dispatchableAt } from '../traffic/dispatch';
import { driveRoute, type RouteState } from '../traffic/autodrive';
import { DutyJob, DUTY_NAMES, BUS_STOPS, GARBAGE_STOPS, type DutyKind } from './duty';
import type { MapDot } from '../ui/minimap';
import { RefuseCrew, type BinSpot } from '../traffic/refuse';
import { LID_COLORS } from '../world/walkways';
import { segment } from '../world/network';
import { cellOf } from './missions';

import { dutyKindOf } from './dutyKinds';
export { dutyKindOf };
/** Ziel des Rettungswagens: Straße an der Südseite des Krankenhauses. */
const HOSPITAL_DROP = { x: HOSPITAL_BLOCK.i * CELL + BLOCK / 2, z: HOSPITAL_BLOCK.j * CELL + BLOCK + ROAD / 2 };

export interface DutyEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  city: ChunkManager;
  /** Markierung des Einsatzorts (Kopie des Taxi-Markers, Kind 1 dreht sich). */
  marker: THREE.Object3D;
  mapTargets: MapDot[];
  missionEl: { textContent: string | null };
  driving: () => Vehicle | null;
  /** Ob gerade nichts anderes läuft (Innenraum, Story, Mission). */
  blocked: () => boolean;
  stars: () => number;
  banner: (text: string) => void;
  pay: (amount: number) => void;
}

export function createDutyRunner(env: DutyEnv) {
  const duty = new DutyJob(HOSPITAL_DROP, dispatchableAt, Math.random, (x, z) => scrapGateNear(x, z), (x, z) => {
    // nächste Haltestelle 150 bis 520 m entfernt
    const c = env.city.busStopsNear(x, z, 520).filter((b) => Math.hypot(b.x - x, b.z - z) > 150);
    const b = c[Math.floor(Math.random() * c.length)];
    return b ? { x: b.x, z: b.z } : null;
  });
  let on = false;
  let patient: ReturnType<typeof createHuman> | null = null;
  /** Müllabfuhr: die Tonnen an der aktuellen Haltestelle und die beiden Müllwerker. */
  let binSpots: BinSpot[] = [], crew: RefuseCrew | null = null;
  let wreck: Vehicle | null = null;
  /** Vom Spieler gelöschte Wracks: der Rettungsdienst würde sie sonst neu entzünden; sie verschwinden aus der Ferne. */
  const doneWrecks = new WeakSet<Vehicle>();
  /** Abschleppdienst: das aufgeladene Wrack (liegt auf der Ladefläche, nicht mehr in der Fahrzeugliste). */
  let cargo: Vehicle | null = null;
  let suspect: { v: Vehicle; st: RouteState; aimT: number; tx: number; tz: number } | null = null;
  const { scene, vehicles, marker } = env;
  marker.visible = false;
  scene.add(marker);

  /** Einsatzort aufräumen; der Brand bleibt nach Fehlschlag stehen und geht an den Rettungsdienst. */
  function cleanup() {
    if (cargo) { cargo.group.removeFromParent(); cargo = null; }
    if (patient) { scene.remove(patient.group); patient = null; }
    clearBins();
    wreck = null;
    if (suspect) { suspect.v.aiControlled = false; suspect.v.disposable = true; suspect = null; }
  }

  function clearBins() {
    crew?.setBins([]);
    binSpots = [];
  }

  /** Drei Mülltonnen am Gehweg, ein Stück hinter der Kreuzung; das Ziel liegt auf der rechten Spur davor. Die Müllwerker auf dem Trittbrett leeren sie (`traffic/refuse.ts`). */
  function spawnBins() {
    const t = duty.target, i = cellOf(t.x), j = cellOf(t.z);
    const [dx, dz] = ([[0, 1, segment('z', i, j)], [0, -1, segment('z', i, j - 1)], [1, 0, segment('x', j, i)], [-1, 0, segment('x', j, i - 1)]] as const)
      .find(([, , s]) => s.type === 'main' || s.type === 'side') ?? [0, 1];
    const at = (along: number, right: number) => ({ x: t.x + dx * along - dz * right, z: t.z + dz * along + dx * right });
    binSpots = [0, 1, 2].map((k) => ({ ...at(17 + k * 0.66, ROAD / 2 + 0.75), ry: Math.atan2(dz, -dx), lid: LID_COLORS[k] }));
    duty.target = at(23, 3.9);
    crew?.setBins(binSpots);
  }

  /** Müllwerker fahren mit, solange der Spieler einen Müllwagen im Dienst lenkt. */
  function refuse(dt: number, truck: Vehicle | null) {
    if (crew && crew.truck !== truck) { crew.end(); crew = null; }
    if (truck && !crew) { crew = new RefuseCrew(scene, truck, groundHeight); crew.setBins(binSpots); }
    crew?.update(dt, duty.kind === 'garbage' && duty.phase === 'work' && binSpots.length ? duty.progress : null);
  }

  /** Einsatzort einrichten: Verletzter am Gehweg, brennendes Wrack am Straßenrand oder Fluchtwagen. */
  function spawn(kind: DutyKind) {
    const t = duty.target, side = ROAD / 2 + 2;
    if (kind === 'ambulance') {
      const h = createHuman({ ...randomLook(), scale: 1.1 });
      const x = t.x + side, z = t.z + side;
      h.group.position.set(x, groundHeight(x, z), z); h.group.rotation.y = 0.8; h.fall(1);
      scene.add(h.group);
      patient = h;
    } else if (kind === 'garbage') {
      spawnBins();
    } else if (kind === 'tow') {
      const car = new Vehicle(VEHICLE_SPECS.sedan, t.x + 3.5, t.z + 12, 0.4);
      scene.add(car.group); vehicles.push(car);
      car.damage(9999); car.wreckT = 99; car.burn = 0; car.sync();
      wreck = car;
      duty.target = { x: car.x, z: car.z };
    } else if (kind === 'fire') {
      const car = new Vehicle(VEHICLE_SPECS.sedan, t.x + 18, t.z + 3.5, Math.PI / 2);
      scene.add(car.group); vehicles.push(car);
      car.damage(9999); car.wreckT = 99; car.burn = 900; car.sync();
      wreck = car;
      duty.target = { x: car.x, z: car.z };
    } else {
      const specs = [VEHICLE_SPECS.sedan, VEHICLE_SPECS.sport, VEHICLE_SPECS.muscle];
      const v = new Vehicle(specs[Math.floor(Math.random() * specs.length)], t.x + 3.5, t.z + 20, 0);
      v.aiControlled = true; v.disposable = false;
      scene.add(v.group); vehicles.push(v); v.sync();
      suspect = { v, st: { side: 0, stuckT: 0, reverseT: 0 }, aimT: 0, tx: v.x, tz: v.z + 100 };
    }
  }

  function update(dt: number, px: number, pz: number) {
    const v = env.driving(), kind = v && !v.wrecked ? dutyKindOf(v) ?? null : null;
    if (!kind) on = false;
    refuse(dt, kind === 'garbage' && on ? v : null);
    const free = kind && on && !env.blocked() && !(kind === 'police' && env.stars() > 0);
    const s = suspect;
    const ev = duty.update(dt, { kind: free ? kind : null, x: px, z: pz, speed: v?.speed ?? 0, load: crew && binSpots.length ? crew.time : undefined, suspect: s ? { x: s.v.x, z: s.v.z, hp: s.v.wrecked ? 0 : s.v.hp, speed: s.v.speed } : null });
    if (ev?.type === 'offer') {
      spawn(ev.kind);
      env.banner(ev.kind === 'ambulance' ? 'EINSATZ: VERLETZTE PERSON' : ev.kind === 'tow' ? 'EINSATZ: WRACK ABSCHLEPPEN' : ev.kind === 'garbage' ? 'EINSATZ: MÜLLABFUHR' : ev.kind === 'bus' ? 'BUSLINIE: ERSTE HALTESTELLE' : ev.kind === 'fire' ? 'EINSATZ: FAHRZEUGBRAND' : 'EINSATZ: FLUCHTWAGEN STELLEN');
    } else if (ev?.type === 'arrived') env.banner(duty.kind === 'fire' ? 'LÖSCHEN – STEHEN BLEIBEN' : duty.kind === 'tow' ? 'WRACK WIRD AUFGELADEN – STEHEN BLEIBEN' : duty.kind === 'garbage' ? 'TONNEN WERDEN GELEERT – STEHEN BLEIBEN' : duty.kind === 'bus' ? 'FAHRGÄSTE STEIGEN EIN – STEHEN BLEIBEN' : 'VERLETZTER STEIGT EIN – STEHEN BLEIBEN');
    else if (ev?.type === 'next') { const all = duty.kind === 'bus' ? BUS_STOPS : GARBAGE_STOPS; if (duty.kind === 'garbage') spawnBins(); env.banner(`NÄCHSTE HALTESTELLE (${all - duty.stopsLeft + 1}/${all})`); }
    else if (ev?.type === 'loaded') { clearBins(); if (patient) { scene.remove(patient.group); patient = null; }
      if (duty.kind === 'tow' && wreck) {
        const i = vehicles.indexOf(wreck); if (i >= 0) vehicles.splice(i, 1);
        const bed = v ? bedOf(v) : null;
        if (bed) { // Wrack liegt auf der Fläche und fährt mit
          wreck.group.removeFromParent(); wreck.group.rotation.set(0, 0, 0);
          wreck.group.position.set(0, BED_TOP + 0.02, (BED_FRONT + BED_REAR) / 2);
          bed.slide.add(wreck.group); cargo = wreck;
        } else scene.remove(wreck.group);
        wreck = null;
      }
      env.banner(duty.kind === 'tow' ? 'ZUM SCHROTTPLATZ' : duty.kind === 'garbage' ? 'ZUR DEPONIE' : 'INS KRANKENHAUS'); }
    else if (ev?.type === 'done') {
      if (wreck && duty.kind === 'fire') { wreck.burn = Math.min(wreck.burn, 6); doneWrecks.add(wreck); wreck.disposable = true; }
      cleanup();
      env.pay(ev.pay);
      env.banner(`EINSATZ ERLEDIGT · STUFE ${ev.level}  +${ev.pay}`);
    } else if (ev?.type === 'fail') { cleanup(); env.banner(`EINSATZ GESCHEITERT: ${ev.reason}`); }
    else if (ev?.type === 'cancel') { cleanup(); env.banner('EINSATZ ABGEBROCHEN'); }

    // Fluchtwagen fährt vom Spieler weg (Ziel alle 3 s neu, 200 m voraus in Fluchtrichtung)
    if (suspect && duty.busy && !suspect.v.wrecked && suspect.v.hp > 45) {
      const d = suspect;
      if ((d.aimT -= dt) <= 0) {
        d.aimT = 3;
        const ax = d.v.x - px, az = d.v.z - pz, l = Math.hypot(ax, az) || 1;
        d.tx = d.v.x + (ax / l) * 200; d.tz = d.v.z + (az / l) * 200;
      }
      driveRoute(d.v, d.st, d.tx, d.tz, 8, dt, env.city);
    }
    // Löschen: Flammen werden mit dem Fortschritt kleiner
    // Abschleppdienst: Ladefläche kippt und schiebt sich beim Aufladen aus, danach liegt sie wieder flach
    if (v && duty.kind === 'tow') {
      const k = duty.phase === 'work' ? Math.sin(Math.PI * Math.min(1, duty.progress)) : 0;
      if (bedOf(v)) setBed(v, BED_TILT * k, BED_SLIDE * k);
    }
    if (wreck && duty.kind === 'fire' && duty.phase === 'work') wreck.burn = Math.max(0.5, 10 * (1 - duty.progress));

    const busy = duty.busy;
    marker.visible = busy && duty.kind !== 'police';
    if (!busy) return;
    const t = duty.target;
    marker.position.set(t.x, 0.2, t.z);
    env.mapTargets.push({ x: t.x, z: t.z, color: '#ff4040', label: duty.label });
    const dist = Math.round(Math.hypot(t.x - px, t.z - pz));
    env.missionEl.textContent = `${DUTY_NAMES[duty.kind!]} · Stufe ${duty.level}: ${duty.label} · ${dist} m · ${Math.ceil(duty.timeLeft)} s${duty.phase === 'work' ? ` · ${Math.round(duty.progress * 100)} %` : ''}`;
  }

  return {
    duty, update,
    get on() { return on; }, set on(b: boolean) { on = b; },
    /** Fahrzeuge des Einsatzes, die der Rettungsdienst nicht anfassen darf. */
    owns: (v: Vehicle) => v === wreck || doneWrecks.has(v) || v === suspect?.v,
    suspect: () => suspect?.v ?? null,
    wreck: () => wreck,
  };
}

