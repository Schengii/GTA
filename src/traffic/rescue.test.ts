import { describe, it, expect, afterEach } from 'vitest';
import { seedRandom } from '../testUtil';
import * as THREE from 'three';
import { RescueService } from './rescue';
import { spawnOnRoad } from './responder';
import { ROAD_CENTER } from './trafficAI';
import { CELL } from '../world/city';
import { segmentFrom } from '../world/network';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';

describe('Feuerwehr und Abschleppdienst', () => {
  it('Wrack brennt, wird gelöscht und abgeschleppt', () => {
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    const wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.damage(1000);
    expect(wreck.wrecked).toBe(true);
    vehicles.push(wreck);
    let sprays = 0;
    const rescue = new RescueService(scene, vehicles, { skip: () => false, spray: () => sprays++, smoke: () => {} });
    let extinguishedAt = -1, removedAt = -1, sawFire = false, sawTow = false;
    for (let t = 0; t < 400; t += 0.1) {
      rescue.update(0.1, 0, 0, null);
      if (wreck.burn > 100) sawFire = true;
      if (vehicles.some((v) => v.spec.name === 'Abschleppwagen')) sawTow = true;
      if (extinguishedAt < 0 && sawFire && wreck.burn === 0) extinguishedAt = t;
      if (removedAt < 0 && !vehicles.includes(wreck)) { removedAt = t; break; }
    }
    expect(sawFire).toBe(true);
    expect(sprays).toBeGreaterThan(0);
    expect(extinguishedAt).toBeGreaterThan(0);
    expect(sawTow).toBe(true);
    expect(removedAt).toBeGreaterThan(extinguishedAt);
  });

  it('übersprungene Fahrzeuge (Spielerwagen) bleiben unberührt', () => {
    const vehicles: Vehicle[] = [];
    const wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.damage(1000);
    vehicles.push(wreck);
    const rescue = new RescueService(new THREE.Scene(), vehicles, { skip: (v) => v === wreck, spray: () => {}, smoke: () => {} });
    for (let t = 0; t < 30; t += 0.1) rescue.update(0.1, 0, 0, null);
    expect(rescue.active).toBe(0);
    expect(vehicles.length).toBe(1);
  });
});

let restore = () => {};
afterEach(() => restore());

describe('Einsatzreihenfolge bei einem Wrack', () => {
  it('Polizei, Rettungswagen und Feuerwehr zuerst, der Abschleppwagen erst danach und er bringt das Wrack zum Schrottplatz', () => {
    restore = seedRandom(11);
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    const wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.damage(1000);
    vehicles.push(wreck);
    const gate = { x: 60, z: 30 };
    const rescue = new RescueService(scene, vehicles, { skip: () => false, spray: () => {}, smoke: () => {}, scrapyard: () => gate });
    const first: Record<string, number> = {};
    const mark = (k: string, t: number) => { if (first[k] === undefined) first[k] = t; };
    let towSeenAtGate = false, rigSeen = false, removedAt = -1;
    const crewPhases = new Set<string>();
    for (let t = 0; t < 600; t += 0.1) {
      rescue.update(0.1, 0, 0, null);
      if (vehicles.some((v) => v.spec.style === 'police')) mark('cop', t);
      if (vehicles.some((v) => v.spec.name === 'Krankenwagen')) mark('amb', t);
      if (vehicles.some((v) => v.spec.name === 'Feuerwehr')) mark('fire', t);
      if (vehicles.some((v) => v.spec.name === 'Abschleppwagen')) mark('tow', t);
      if (rescue.incidents[0]?.cordon) mark('cordon', t);
      const crew = rescue.incidents[0]?.crew;
      if (crew) { mark('medics', t); crewPhases.add(crew.phase); }
      if (rescue.incidents[0]?.cordon?.build.done) mark('secured', t);
      if (rescue.incidents[0]?.rig) rigSeen = true;
      const tow = vehicles.find((v) => v.spec.name === 'Abschleppwagen');
      if (tow && rescue.incidents[0]?.phase === 'drop' && Math.hypot(tow.x - gate.x, tow.z - gate.z) < 12) towSeenAtGate = true;
      if (!vehicles.includes(wreck)) { removedAt = t; break; }
    }
    expect(first.cop).toBeDefined();
    expect(first.amb).toBeDefined();
    expect(first.fire).toBeDefined();
    expect(first.cordon).toBeDefined(); // Polizei sperrt ab
    expect(first.medics).toBeDefined(); // Sanitäter versorgen den Verletzten
    expect(first.secured).toBeDefined(); // Absperrung vollständig aufgebaut
    for (const ph of ['out', 'approach', 'treat', 'lift', 'back', 'load', 'board']) expect(crewPhases).toContain(ph); // Trage: holen, hinschieben, versorgen, umlagern, einladen
    expect(first.tow).toBeGreaterThan(first.cordon);
    expect(first.tow).toBeGreaterThan(first.medics + 8); // erst nach der Behandlung
    expect(rigSeen).toBe(true);
    expect(towSeenAtGate).toBe(true); // Wrack wird am Schrottplatz abgesetzt
    expect(removedAt).toBeGreaterThan(first.tow);
  });
  it('Wagen fahren nach dem Einsatz weg und nichts bleibt in der Szene zurück', () => {
    restore = seedRandom(11);
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    const wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.damage(1000);
    vehicles.push(wreck);
    const rescue = new RescueService(scene, vehicles, { skip: () => false, spray: () => {}, smoke: () => {}, scrapyard: () => ({ x: 50, z: 30 }) });
    for (let t = 0; t < 900 && (rescue.active > 0 || vehicles.length > 0); t += 0.1) rescue.update(0.1, 0, 0, null);
    expect(rescue.active).toBe(0);
    expect(vehicles.length).toBe(0);
    expect(scene.children.length).toBe(0);
  });
});

describe('Startpunkt der Einsatzwagen (spawnOnRoad)', () => {
  it('nie in einer Sackgasse oder auf einem gesperrten Abschnitt: der Wagen stünde vor der Absperrschranke', () => {
    const restore = seedRandom(4711);
    try {
      let n = 0;
      for (let k = 0; k < 200; k++) {
        const ax = (k % 20) * 37 - 300, az = Math.floor(k / 20) * 53 - 250;
        const r = spawnOnRoad(new THREE.Scene(), [], VEHICLE_SPECS.firetruck, ax, az, ax, az);
        if (!r) continue;
        n++;
        // Fahrtrichtung und Zielkreuzung (40 m voraus) zurückrechnen
        const dx = Math.round(Math.sin(r.v.heading)), dz = Math.round(Math.cos(r.v.heading));
        const ci = Math.round((r.v.x + dx * 40 - ROAD_CENTER) / CELL), cj = Math.round((r.v.z + dz * 40 - ROAD_CENTER) / CELL);
        const t = segmentFrom(ci - dx, cj - dz, dx, dz).type;
        expect(t, `Start ${r.v.x.toFixed(0)},${r.v.z.toFixed(0)}`).not.toBe('deadend');
        expect(t).not.toBe('closed');
      }
      expect(n).toBeGreaterThan(150);
    } finally { restore(); }
  });
});
