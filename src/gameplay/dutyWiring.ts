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
  missionEl: HTMLElement;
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
  /** Müllabfuhr: die Tonnen an der aktuellen Haltestelle. */
  let bins: THREE.Group | null = null;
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
    if (!bins) return;
    scene.remove(bins);
    bins.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    bins = null;
  }

  /** Drei Mülltonnen am Gehweg der Haltestelle. */
  function spawnBins() {
    clearBins();
    const t = duty.target, g = new THREE.Group(), x = t.x + ROAD / 2 + 1.2, z = t.z + ROAD / 2 + 2;
    for (let k = 0; k < 3; k++) {
      const col = k === 1 ? 0x2f6fb5 : 0x3c8d4f, bin = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 1.0, 12), new THREE.MeshLambertMaterial({ color: col }));
      body.position.y = 0.5;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.035, 6, 14), new THREE.MeshLambertMaterial({ color: 0x1d1f22 })); // Rand oben
      rim.rotation.x = Math.PI / 2; rim.position.y = 1.0;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 12), new THREE.MeshLambertMaterial({ color: col === 0x2f6fb5 ? 0x24527f : 0x2a6a3b })); // Deckel, etwas dunkler
      lid.position.y = 1.05;
      const knob = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.05), new THREE.MeshLambertMaterial({ color: 0x1d1f22 })); // Griff
      knob.position.y = 1.11;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.06, 12), new THREE.MeshLambertMaterial({ color: 0x1d1f22 })); // Gurtband mittig
      band.position.y = 0.5;
      bin.add(body, rim, lid, knob, band);
      bin.position.x = k * 0.9;
      g.add(bin);
    }
    g.position.set(x, groundHeight(x, z), z);
    scene.add(g); bins = g;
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
      car.damage(9999); car.burn = 0; car.sync();
      wreck = car;
      duty.target = { x: car.x, z: car.z };
    } else if (kind === 'fire') {
      const car = new Vehicle(VEHICLE_SPECS.sedan, t.x + 18, t.z + 3.5, Math.PI / 2);
      scene.add(car.group); vehicles.push(car);
      car.damage(9999); car.burn = 900; car.sync();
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
    const free = kind && on && !env.blocked() && !(kind === 'police' && env.stars() > 0);
    const s = suspect;
    const ev = duty.update(dt, { kind: free ? kind : null, x: px, z: pz, speed: v?.speed ?? 0, suspect: s ? { x: s.v.x, z: s.v.z, hp: s.v.wrecked ? 0 : s.v.hp, speed: s.v.speed } : null });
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
    // Müllabfuhr: Tonnen werden beim Leeren kleiner
    if (bins) bins.scale.y = duty.phase === 'work' ? Math.max(0.05, 1 - duty.progress * 0.7) : 1;
    if (wreck && duty.kind === 'fire' && duty.phase === 'work') wreck.burn = Math.max(0.5, 10 * (1 - duty.progress));

    const busy = duty.busy;
    marker.visible = busy && duty.kind !== 'police';
    if (!busy) return;
    const t = duty.target;
    marker.position.set(t.x, 0.2, t.z);
    marker.children[1].rotation.y += dt * 1.4;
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

