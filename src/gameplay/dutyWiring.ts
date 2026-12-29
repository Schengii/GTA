/** Einsatzfahrten im Dienstwagen (Taste J): Einsatzorte einrichten, Ereignisse verdrahten, Fluchtwagen steuern (aus main.ts ausgelagert). */
import * as THREE from 'three';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { createHuman, randomLook } from '../npc/human';
import { BLOCK, ROAD, HOSPITAL_BLOCK, groundHeight, scrapGateNear } from '../world/city';
import { bedOf, setBed } from '../traffic/flatbedModel';
import { BED_SLIDE, BED_TILT } from '../traffic/flatbedDims';
import { DUTY_PACE, dutyScene, dutySpot, parkOnBed, takeOffBed, type DutyScene } from '../traffic/towDuty';
import { loadTow, towReady } from '../traffic/towModels';
import type { TowSound } from '../traffic/towAnim';
import { CELL } from '../world/dims';
import type { ChunkManager } from '../world/chunkManager';
import { dispatchableAt } from '../traffic/dispatch';
import { driveRoute, hitsVehicle, type RouteState } from '../traffic/autodrive';
import { DutyJob, DUTY_NAMES, ARRIVE_DIST, BUS_STOPS, GARBAGE_STOPS, STOP_SPEED, type DutyKind } from './duty';
import type { MapDot } from '../ui/minimap';
import { RefuseCrew, type BinSpot } from '../traffic/refuse';
import { LID_COLORS } from '../world/walkways';
import { segment } from '../world/network';
import { cellOf } from './missions';

import { inBonn, bonnTown } from '../bonn/region';
import type { BonnBusse } from '../bonn/busse';
import { Linienfahrt } from '../bonn/linienfahrt';
import { hofNah, klinikNah, randstelle, versetzt } from '../bonn/schicht';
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
  /** Bonner Buslinien, sobald geladen. */
  buslinien?: () => BonnBusse | null;
  /** Geräusch der Abschlepptechnik am Ort. */
  towSound?: (kind: TowSound['kind'], x: number, z: number) => void;
}

/** Bonner Straßennetz, wenn die Stelle in Bonn liegt und die Karte da ist. */
const karte = (x: number, z: number) => (inBonn(x, z) ? bonnTown.map : null);

export function createDutyRunner(env: DutyEnv) {
  const duty = new DutyJob((x, z) => { const t = karte(x, z); return t ? klinikNah(t, x, z) : HOSPITAL_DROP; }, (x, z) => { const t = karte(x, z); return t ? !!randstelle(t, x, z) : !inBonn(x, z) && dispatchableAt(x, z); }, Math.random, (x, z) => { const t = karte(x, z); return t ? hofNah(t, x, z) : scrapGateNear(x, z); }, (x, z) => {
    // nächste Haltestelle 150 bis 520 m entfernt
    const c = env.city.busStopsNear(x, z, 520, true).filter((b) => Math.hypot(b.x - x, b.z - z) > 150);
    const b = c[Math.floor(Math.random() * c.length)];
    return b ? { x: b.x, z: b.z } : null;
  }, (x, z) => (inBonn(x, z) ? 1.6 : 1));
  let on = false;
  /** Buslinie in Bonn: laufende Fahrt, Pause bis zur nächsten; `wahl` blättert durch die Linien, wenn der Dienst gleich wieder eingeschaltet wird. */
  let fahrt: Linienfahrt | null = null, pause = 0, wahl = 0, uhr = 0, ausUm = -99;
  /** Linienbus, dessen eigene Linie schon übernommen wurde: Danach zählt, was in der Nähe hält. */
  let uebernommen: Vehicle | null = null;
  let patient: ReturnType<typeof createHuman> | null = null;
  /** Müllabfuhr: die Tonnen an der aktuellen Haltestelle und die beiden Müllwerker. */
  let binSpots: BinSpot[] = [], crew: RefuseCrew | null = null;
  let wreck: Vehicle | null = null;
  /** Vom Spieler gelöschte Wracks: der Rettungsdienst würde sie sonst neu entzünden; sie verschwinden aus der Ferne. */
  const doneWrecks = new WeakSet<Vehicle>();
  /** Abschleppdienst: das aufgeladene Wrack (liegt auf der Ladefläche, nicht mehr in der Fahrzeugliste). */
  let cargo: Vehicle | null = null;
  /** Aufladen läuft (mit Kollegen, Winde und Seil); `drop`: Absetzen vor dem Schrottplatz, während schon bezahlt ist. */
  let rig: DutyScene | null = null, cargoFlip = 0, drop: { rig: DutyScene; truck: Vehicle; x: number; z: number } | null = null;
  /** Kleiner Wagen: Das Wrack hängt an der Hubbrille und rollt hinterher. */
  let trail: { rig: DutyScene; car: Vehicle } | null = null;
  let suspect: { v: Vehicle; st: RouteState; aimT: number; tx: number; tz: number; /** Ziel auf einer Bonner Straße steht fest */ ziel?: boolean } | null = null;
  const { scene, vehicles, marker } = env;
  marker.visible = false;
  scene.add(marker);

  /** Einsatzort aufräumen; der Brand bleibt nach Fehlschlag stehen und geht an den Rettungsdienst. */
  function cleanup() {
    rig?.dispose(); rig = null;
    trail?.rig.dispose(); trail = null;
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

  const play = (r: DutyScene) => { for (const s of r.takeSounds()) env.towSound?.(s.kind, s.x, s.z); };

  /** Aufladen einen Schritt weiter; wer wegfährt, muss neu ansetzen. */
  function load(dt: number, truck: Vehicle, px: number, pz: number) {
    if (!rig) return;
    if (truck.speed >= STOP_SPEED || Math.hypot(duty.target.x - px, duty.target.z - pz) >= ARRIVE_DIST.tow) {
      rig.dispose(); rig = null;
      if (wreck) duty.target = { x: wreck.x, z: wreck.z };
      duty.phase = 'goto'; duty.progress = 0;
      env.banner('WEGGEFAHREN – NEU ANSETZEN');
      return;
    }
    duty.progress = rig.hookUpdate(dt * DUTY_PACE) ? 1 : rig.share;
    play(rig);
  }

  /** Vor dem Schrottplatz: Ist hinter dem Wagen Platz, lässt die Winde das Wrack herunter; sonst verschwindet es wie bisher. */
  function unload(truck: Vehicle | null) {
    if (trail && truck) {
      doneWrecks.add(trail.car); trail.car.disposable = true;
      drop = { rig: trail.rig, truck, x: truck.x, z: truck.z }; trail = null;
      return;
    }
    if (!cargo || !truck || !bedOf(truck) || !towReady()) return;
    const s = Math.sin(truck.heading), c = Math.cos(truck.heading);
    for (const d of [6.8, 8.8, 10.8, 12.4]) { const x = truck.x - s * d, z = truck.z - c * d; if (env.city.pushOutCircle(x, z, 1.2) || hitsVehicle(x, z, 1.2, vehicles, truck)) return; }
    takeOffBed(scene, truck, cargo, cargoFlip);
    vehicles.push(cargo); doneWrecks.add(cargo); cargo.disposable = true;
    drop = { rig: dutyScene(scene, truck, cargo, { flip: cargoFlip, legs: [] }, () => true), truck, x: truck.x, z: truck.z };
    cargo = null;
  }
  function unloading(dt: number) {
    if (!drop) return;
    const gone = Math.hypot(drop.truck.x - drop.x, drop.truck.z - drop.z) > 0.8; // Spieler fährt los: Das Wrack rutscht den Rest herunter
    if (!gone && !drop.rig.dropUpdate(dt * DUTY_PACE)) { play(drop.rig); return; }
    drop.rig.dispose(); drop = null;
  }

  /** Drei Mülltonnen am Gehweg, ein Stück hinter der Kreuzung; das Ziel liegt auf der rechten Spur davor. Die Müllwerker auf dem Trittbrett leeren sie (`traffic/refuse.ts`). */
  function spawnBins() {
    const t = duty.target, netz = karte(t.x, t.z), r = netz && randstelle(netz, t.x, t.z);
    if (r) { // Bonn: am rechten Bordstein, der Wagen hält ein Stück weiter vorn auf der Fahrspur
      binSpots = [0, 1, 2].map((k) => ({ ...versetzt(r, k * 0.66, r.bord + 0.55), ry: Math.atan2(r.tz, -r.tx), lid: LID_COLORS[k] })); duty.target = versetzt(r, 7, 0); crew?.setBins(binSpots); return;
    }
    const i = cellOf(t.x), j = cellOf(t.z);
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
    const t = duty.target, side = ROAD / 2 + 2, netz = karte(t.x, t.z), rand = netz && randstelle(netz, t.x, t.z);
    if (kind === 'ambulance') {
      const h = createHuman({ ...randomLook(), scale: 1.1 });
      const { x, z } = (rand && (bonnTown.walk?.point(rand.x, rand.z) ?? versetzt(rand, 0, rand.bord + 1))) ?? { x: t.x + side, z: t.z + side }; if (rand) duty.target = { x: rand.x, z: rand.z };
      h.group.position.set(x, groundHeight(x, z), z); h.group.rotation.y = 0.8; h.fall(1);
      scene.add(h.group);
      patient = h;
    } else if (kind === 'garbage') {
      spawnBins();
    } else if (kind === 'tow') {
      void loadTow().catch(() => {});
      const car = new Vehicle(VEHICLE_SPECS.sedan, rand?.x ?? t.x + 3.5, rand?.z ?? t.z + 12, rand ? rand.heading + 0.2 : 0.4);
      scene.add(car.group); vehicles.push(car);
      car.damage(9999); car.wreckT = 99; car.burn = 0; car.sync();
      wreck = car;
      duty.target = { x: car.x, z: car.z };
    } else if (kind === 'fire') {
      const car = new Vehicle(VEHICLE_SPECS.sedan, rand?.x ?? t.x + 18, rand?.z ?? t.z + 3.5, rand ? rand.heading + 0.15 : Math.PI / 2);
      scene.add(car.group); vehicles.push(car);
      car.damage(9999); car.wreckT = 99; car.burn = 900; car.sync();
      wreck = car;
      duty.target = { x: car.x, z: car.z };
    } else {
      const specs = [VEHICLE_SPECS.sedan, VEHICLE_SPECS.sport, VEHICLE_SPECS.muscle];
      const v = new Vehicle(specs[Math.floor(Math.random() * specs.length)], rand?.x ?? t.x + 3.5, rand?.z ?? t.z + 20, rand?.heading ?? 0);
      v.aiControlled = true; v.disposable = false; if (rand) v.careful = true; // folgt in Bonn der Fahrspur wie ein Einsatzwagen
      scene.add(v.group); vehicles.push(v); v.sync();
      suspect = { v, st: { side: 0, stuckT: 0, reverseT: 0 }, aimT: 0, tx: v.x, tz: v.z + 100 };
    }
  }

  /** Rechnet eine Fahrt ab, die vor der Endstation endet. */
  function abbruch() { if (!fahrt) return; const { geld, bedient } = fahrt; fahrt = null; marker.visible = false; if (geld > 0) { env.pay(geld); env.banner(`FAHRT BEENDET · ${bedient} HALTE  +${geld}`); } }
  /** Bonner Buslinie: Halt für Halt nach Fahrplan (`bonn/linienfahrt.ts`). */
  function linie(dt: number, v: Vehicle, busse: BonnBusse, px: number, pz: number) {
    if (!fahrt) {
      marker.visible = false; if ((pause -= dt) > 0) return; pause = 2;
      const eigen = wahl || uebernommen === v ? null : busse.uebernommen(v), l = busse.linienNah(px, pz, 700), q = eigen && eigen.h < eigen.l.halte.length - 1 ? eigen : l[wahl % Math.max(1, l.length)];
      if (!q) { env.missionEl.textContent = 'Buslinie: keine Haltestelle in der Nähe'; return; }
      uebernommen = v; busse.zeige(v, q.l); fahrt = new Linienfahrt(q.l, q.h, (h) => busse.haltOrt(q.l, h)); env.banner(`LINIE ${q.l.linie} NACH ${q.l.nach.toUpperCase()}${l.length > 1 ? ' · J J: ANDERE LINIE' : ''}`);
    }
    const f = fahrt, ev = f.step(dt, v.x, v.z, v.speed); v.setBusDoors(f.haelt && v.speed < 0.5, dt);
    if (ev?.art === 'ab') env.banner(ev.puenktlich ? `PÜNKTLICH  +${ev.geld}` : `+${ev.geld}`);
    else if (ev?.art === 'verpasst') env.banner(`HALT AUSGELASSEN: ${ev.name.toUpperCase()}`);
    else if (ev?.art === 'ende') { env.pay(ev.geld); env.banner(`ENDSTATION · ${ev.puenktlich} VON ${ev.halte} HALTEN PÜNKTLICH  +${ev.geld}`); fahrt = null; pause = 6; marker.visible = false; return; }
    const t = f.ziel; marker.visible = true; marker.position.set(t.x, groundHeight(t.x, t.z, v.group.position.y + 6) + 0.2, t.z);
    env.mapTargets.push({ x: t.x, z: t.z, color: '#ff4040', label: `${f.letzter ? 'Endstation' : 'Halt'} ${f.halt.name}` }); env.missionEl.textContent = f.text(Math.hypot(t.x - px, t.z - pz));
  }

  function update(dt: number, px: number, pz: number) {
    uhr += dt;
    const v = env.driving(), kind = v && !v.wrecked ? dutyKindOf(v) ?? null : null;
    if (!kind) on = false;
    const busse = kind === 'bus' && on && inBonn(px, pz) ? env.buslinien?.() : null; if (!busse) abbruch(); else if (env.blocked()) marker.visible = false;
    else { duty.update(dt, { kind: null, x: px, z: pz, speed: 0 }); linie(dt, v!, busse, px, pz); return; }
    refuse(dt, kind === 'garbage' && on ? v : null);
    const free = kind && on && !env.blocked() && !(kind === 'police' && env.stars() > 0);
    const s = suspect;
    unloading(dt);
    trail?.rig.haulUpdate(dt);
    // Abschleppdienst: Der Wagen muss mit dem Heck zum Wrack stehen (ohne Technik lädt er wie früher von überall)
    const tow = v && free && duty.kind === 'tow' && wreck && !drop && towReady() && (v.spec.style !== 'flatbed' || bedOf(v)) ? v : null, spot = tow && duty.phase === 'goto' ? dutySpot(tow, wreck!) : null;
    if (tow && rig) load(dt, tow, px, pz);
    const ev = duty.update(dt, { kind: free ? kind : null, x: px, z: pz, speed: v?.speed ?? 0, load: rig ? Infinity : crew && binSpots.length ? crew.time : undefined, ready: !(tow && duty.phase === 'goto') || !!spot, suspect: s ? { x: s.v.x, z: s.v.z, hp: s.v.wrecked ? 0 : s.v.hp, speed: s.v.speed } : null });
    if (ev?.type === 'offer') {
      spawn(ev.kind);
      env.banner(ev.kind === 'ambulance' ? 'EINSATZ: VERLETZTE PERSON' : ev.kind === 'tow' ? 'EINSATZ: WRACK ABSCHLEPPEN' : ev.kind === 'garbage' ? 'EINSATZ: MÜLLABFUHR' : ev.kind === 'bus' ? 'BUSLINIE: ERSTE HALTESTELLE' : ev.kind === 'fire' ? 'EINSATZ: FAHRZEUGBRAND' : 'EINSATZ: FLUCHTWAGEN STELLEN');
    } else if (ev?.type === 'arrived') {
      if (tow && spot) rig = dutyScene(scene, tow, wreck!, spot, (x, z, r) => !hitsVehicle(x, z, r, vehicles, tow, wreck));
      env.banner(duty.kind === 'fire' ? 'LÖSCHEN – STEHEN BLEIBEN' : duty.kind === 'tow' ? 'WRACK WIRD AUFGELADEN – STEHEN BLEIBEN' : duty.kind === 'garbage' ? 'TONNEN WERDEN GELEERT – STEHEN BLEIBEN' : duty.kind === 'bus' ? 'FAHRGÄSTE STEIGEN EIN – STEHEN BLEIBEN' : 'VERLETZTER STEIGT EIN – STEHEN BLEIBEN');
    }
    else if (ev?.type === 'next') { const all = duty.kind === 'bus' ? BUS_STOPS : GARBAGE_STOPS; if (duty.kind === 'garbage') spawnBins(); env.banner(`NÄCHSTE HALTESTELLE (${all - duty.stopsLeft + 1}/${all})`); }
    else if (ev?.type === 'loaded') { clearBins(); if (patient) { scene.remove(patient.group); patient = null; }
      if (duty.kind === 'tow' && wreck) {
        const bed = v ? bedOf(v) : null;
        if (rig && !bed) trail = { rig, car: wreck }; // hängt an der Hubbrille und rollt hinterher
        else {
          const i = vehicles.indexOf(wreck); if (i >= 0) vehicles.splice(i, 1);
          cargoFlip = rig?.flip ?? 0; rig?.dispose();
          if (bed) { parkOnBed(bed.slide, wreck, cargoFlip); cargo = wreck; } // liegt auf der Fläche und fährt mit
          else scene.remove(wreck.group);
        }
        rig = wreck = null;
      }
      env.banner(duty.kind === 'ambulance' ? 'INS KRANKENHAUS' : inBonn(duty.target.x, duty.target.z) ? 'ZUM BETRIEBSHOF' : duty.kind === 'tow' ? 'ZUM SCHROTTPLATZ' : 'ZUR DEPONIE'); }
    else if (ev?.type === 'done') {
      if (wreck && duty.kind === 'fire') { wreck.burn = Math.min(wreck.burn, 6); doneWrecks.add(wreck); wreck.disposable = true; }
      unload(v);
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
        const ax = d.v.x - px, az = d.v.z - pz, l = Math.hypot(ax, az) || 1, netz = karte(d.v.x, d.v.z);
        if (!netz) { d.tx = d.v.x + (ax / l) * 200; d.tz = d.v.z + (az / l) * 200; }
        else if (Math.hypot(d.tx - d.v.x, d.tz - d.v.z) < 70 || Math.hypot(d.tx - px, d.tz - pz) < 60 || !d.ziel) { // Bonn: ein Ziel behalten, bis es fast erreicht ist oder der Spieler davorsteht, sonst plante der Wagen ständig um
          const p = bonnTown.spot?.(netz, d.v.x + (ax / l) * 280, d.v.z + (az / l) * 280, 0, 120, Math.random); if (p) { d.tx = p.x; d.tz = p.z; d.ziel = true; }
        }
      }
      driveRoute(d.v, d.st, d.tx, d.tz, 8, dt, env.city);
    }
    // Ohne Abschlepptechnik (noch nicht geladen): Ladefläche kippt und schiebt sich beim Aufladen aus, danach liegt sie wieder flach
    if (v && duty.kind === 'tow' && !tow && !drop && !cargo && !trail) {
      const k = duty.phase === 'work' ? Math.sin(Math.PI * Math.min(1, duty.progress)) : 0;
      if (bedOf(v)) setBed(v, BED_TILT * k, BED_SLIDE * k);
    }
    // Löschen: Flammen werden mit dem Fortschritt kleiner
    if (wreck && duty.kind === 'fire' && duty.phase === 'work') wreck.burn = Math.max(0.5, 10 * (1 - duty.progress));

    const busy = duty.busy;
    marker.visible = busy && duty.kind !== 'police';
    if (!busy) return;
    const t = duty.target;
    marker.position.set(t.x, (inBonn(t.x, t.z) ? groundHeight(t.x, t.z) : 0) + 0.2, t.z);
    const label = duty.phase === 'deliver' && duty.kind !== 'ambulance' && inBonn(t.x, t.z) ? 'Zum Betriebshof fahren' : duty.label; // Schrottplatz und Deponie gibt es nur in der Spielstadt
    env.mapTargets.push({ x: t.x, z: t.z, color: '#ff4040', label });
    const dist = Math.round(Math.hypot(t.x - px, t.z - pz));
    const turn = tow && !spot && duty.phase === 'goto' && dist < ARRIVE_DIST.tow + 6 ? ' (mit dem Heck zum Wrack stellen)' : '';
    env.missionEl.textContent = `${DUTY_NAMES[duty.kind!]} · Stufe ${duty.level}: ${label}${turn} · ${dist} m · ${Math.ceil(duty.timeLeft)} s${duty.phase === 'work' ? ` · ${Math.round(duty.progress * 100)} %` : ''}`;
  }

  return {
    duty, update,
    get on() { return on; }, set on(b: boolean) { if (b && !on) { wahl = uhr - ausUm < 12 ? wahl + 1 : 0; pause = 0; } else if (!b && on) ausUm = uhr; on = b; },
    /** Laufende Fahrt auf einer Bonner Buslinie. */
    get linienfahrt() { return fahrt; },
    /** Fahrzeuge des Einsatzes, die der Rettungsdienst nicht anfassen darf. */
    owns: (v: Vehicle) => v === wreck || v === trail?.car || doneWrecks.has(v) || v === suspect?.v,
    suspect: () => suspect?.v ?? null,
    wreck: () => wreck,
  };
}

