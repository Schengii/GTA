import { describe, it, expect, afterEach } from 'vitest';
import { seedRandom } from '../testUtil';
import * as THREE from 'three';
import { CLOSURE_BUILT_MAX, REINFORCE_MAX, REINFORCE_RANGE, RescueService, TOW_SPEC, easeOut } from './rescue';
import { MAJOR_INCIDENTS } from './majorIncident';
import { spawnOnRoad } from './responder';
import { ROAD_CENTER, intersectionCenter, roadClosure } from './trafficAI';
import { CELL } from '../world/city';
import { ROAD_OFFSET } from '../world/terrain';
import { wildClosure } from './wildClosure';
import { segmentFrom } from '../world/network';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';

describe('Abschleppwagen in einer Hauswand', () => {
  // Haus belegt alles mit x < 0
  const haus = { pushOutCircle: (x: number, _z: number, r: number) => (x - r < 0 ? { x: r - x, z: 0 } : null) } as unknown as Parameters<typeof easeOut>[1];
  it('kommt langsam heraus statt zu springen und steht danach frei', () => {
    const v = new Vehicle(TOW_SPEC, -2, 0, 0);
    const vorher = v.x; let weiteste = 0, n = 0;
    for (; n < 400; n++) { const x = v.x; if (!easeOut(v, haus, 0.05)) break; weiteste = Math.max(weiteste, Math.abs(v.x - x)); }
    expect(v.x - vorher).toBeGreaterThan(2);
    expect(weiteste).toBeLessThan(0.1);
    expect(n * 0.05).toBeLessThan(8); // so lange schiebt der Einsatz höchstens
    expect(v.spec.width * 0.5 - v.x).toBeLessThan(0.3);
  });
  it('lässt einen freien Wagen in Ruhe', () => {
    const v = new Vehicle(TOW_SPEC, 10, 0, 0);
    expect(easeOut(v, haus, 0.05)).toBe(false);
    expect(v.x).toBe(10);
  });
});

describe('Feuerwehr und Abschleppdienst', () => {
  it('Wrack brennt, wird gelöscht und abgeschleppt', () => {
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    const wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.aiControlled = true; wreck.damage(1000);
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

  it('leerer Wagen (geparkt oder vom Spieler gestohlen): niemand liegt daneben, kein Rettungswagen, Feuerwehr und Abschleppdienst kommen trotzdem', () => {
    const vehicles: Vehicle[] = [], wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.damage(1000); vehicles.push(wreck);
    expect(wreck.vacant).toBe(true);
    const rescue = new RescueService(new THREE.Scene(), vehicles, { skip: () => false, spray: () => {}, smoke: () => {} });
    let hurt = false, amb = false, gone = false;
    for (let t = 0; t < 400 && !gone; t += 0.1) {
      rescue.update(0.1, 0, 0, null);
      hurt ||= rescue.incidents.some((n) => !!n.injured); amb ||= vehicles.some((v) => v.spec.style === 'ambulance');
      gone = !vehicles.includes(wreck);
    }
    expect([hurt, amb, gone]).toEqual([false, false, true]);
  });

  it('übersprungene Fahrzeuge (Spielerwagen) bleiben unberührt', () => {
    const vehicles: Vehicle[] = [];
    const wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.aiControlled = true; wreck.damage(1000);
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
    wreck.aiControlled = true; wreck.damage(1000);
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
    wreck.aiControlled = true; wreck.damage(1000);
    vehicles.push(wreck);
    const rescue = new RescueService(scene, vehicles, { skip: () => false, spray: () => {}, smoke: () => {}, scrapyard: () => ({ x: 50, z: 30 }) });
    for (let t = 0; t < 900 && (rescue.active > 0 || vehicles.length > 0); t += 0.1) rescue.update(0.1, 0, 0, null);
    expect(rescue.active).toBe(0);
    expect(vehicles.length).toBe(0);
    for (let t = 0; t < 5; t += 0.1) rescue.update(0.1, 0, 0, null);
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

describe('Verstärkung und Großschadenslage', () => {
  afterEach(() => { roadClosure.at = null; });
  const setup = () => {
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [], notices: string[] = [];
    const wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.aiControlled = true; wreck.damage(1000);
    vehicles.push(wreck);
    const rescue = new RescueService(scene, vehicles, { skip: () => false, spray: () => {}, smoke: () => {}, scrapyard: () => ({ x: 60, z: 30 }), notice: (t) => notices.push(t) });
    const inc = () => rescue.incidents.find((n) => n.wreck === wreck);
    return { scene, vehicles, notices, wreck, rescue, inc };
  };

  it('zerstörte Feuerwehr: Ersatz kommt nah heran, der Einsatz läuft zu Ende', () => {
    restore = seedRandom(5);
    const { vehicles, notices, wreck, rescue, inc } = setup();
    let t = 0;
    for (; t < 60 && !inc()?.fire; t += 0.1) rescue.update(0.1, 0, 0, null);
    const first = inc()!.fire!.v;
    first.aiControlled = true; first.damage(1000);
    let replacement: Vehicle | null = null, spawnDist = 0, removed = false;
    for (; t < 900; t += 0.1) {
      rescue.update(0.1, 0, 0, null);
      const f = inc()?.fire?.v;
      if (!replacement && f && f !== first) { replacement = f; spawnDist = Math.hypot(f.x - wreck.x, f.z - wreck.z); }
      if (!vehicles.includes(wreck)) { removed = true; break; }
    }
    expect(notices.some((n) => n.includes('Ersatz'))).toBe(true);
    expect(replacement).not.toBeNull();
    expect(spawnDist).toBeLessThan(REINFORCE_RANGE[1] + 30);
    expect(removed).toBe(true);
    expect(first.disposable).toBe(true); // Wrack des Feuerwehrwagens gehört niemandem mehr
  });

  it('zwei zerstörte Einsatzwagen: Großschadenslage mit mehr Einsätzen, Vollsperrung und Umleitung', () => {
    restore = seedRandom(7);
    const { vehicles, notices, wreck, rescue, inc } = setup();
    let t = 0;
    for (; t < 60 && !(inc()?.fire && inc()?.cop); t += 0.1) rescue.update(0.1, 0, 0, null);
    inc()!.fire!.v.damage(1000);
    inc()!.cop!.v.damage(1000);
    for (let k = 0; k < 30; k++) rescue.update(0.1, 0, 0, null);
    expect(rescue.major.active).toBe(true);
    expect(rescue.major.maxIncidents).toBe(MAJOR_INCIDENTS);
    expect(notices.some((n) => n.startsWith('Großschadenslage'))).toBe(true);
    expect(roadClosure.at).not.toBeNull();
    // gesperrt sind die Straßen, auf denen die Wracks der zerstörten Einsatzwagen liegen, die Gitter stehen dort
    const lost = vehicles.filter((v) => v.wrecked && v !== wreck);
    expect(lost.length).toBe(2);
    for (const v of lost) expect(roadClosure.at!(v.x, v.z)).toBe(true);
    expect(rescue.closureSpots.length).toBeGreaterThan(0);
    for (const s of rescue.closureSpots) expect(Math.min(...lost.map((v) => Math.hypot(v.x - s.x, v.z - s.z)))).toBeLessThan(CELL);
    expect(rescue.closuresBuilt).toBeGreaterThan(0);
    expect(rescue.closuresBuilt).toBeLessThanOrEqual(CLOSURE_BUILT_MAX);
    // beide Wracks der Einsatzwagen werden selbst zu Einsätzen
    expect(rescue.active).toBeGreaterThanOrEqual(3);
  });

  it('wer immer wieder Einsatzwagen zerstört, bringt die Leitstelle zum Abbruch', () => {
    restore = seedRandom(9);
    const { vehicles, notices, wreck, rescue, inc } = setup();
    let lost = 0;
    for (let k = 0; k < 15; k++) rescue.update(0.1, 0, 0, null); // Einsatz aufnehmen
    for (let t = 0; t < 600 && inc(); t += 0.1) {
      rescue.update(0.1, 0, 0, null);
      const n = inc();
      for (const r of [n?.fire, n?.cop, n?.amb, n?.tow]) if (r && !r.leaving && !r.v.wrecked) { r.v.damage(1000); lost++; }
    }
    expect(inc()).toBeUndefined();
    expect(lost).toBe(REINFORCE_MAX + 1);
    expect(notices.some((n) => n.includes('abgebrochen'))).toBe(true);
    expect(vehicles.includes(wreck)).toBe(true); // Wrack bleibt liegen
    for (let t = 0; t < 5; t += 0.1) rescue.update(0.1, 0, 0, null);
    expect(inc()).toBeUndefined(); // und wird nicht erneut aufgenommen
  });
});

describe('Vollsperrung bei Unfällen mit mehreren Fahrzeugen', () => {
  afterEach(() => { roadClosure.at = null; });
  it('zwei Wracks auf einer Straße: gesperrt mit Umleitung, bis beide abgeschleppt sind', () => {
    restore = seedRandom(3);
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [], notices: string[] = [];
    const c = intersectionCenter(0, 0);
    let i = 0;
    while (segmentFrom(i, 0, 1, 0).type === 'closed') i++; // Straße in x-Richtung
    const a = new Vehicle(VEHICLE_SPECS.sedan, intersectionCenter(i, 0).x + 28, c.z + 2, Math.PI / 2), b = new Vehicle(VEHICLE_SPECS.van, intersectionCenter(i, 0).x + 36, c.z - 2, -Math.PI / 2);
    for (const v of [a, b]) { v.aiControlled = true; v.damage(1000); vehicles.push(v); }
    const spot = { x: a.x, z: a.z + 30 }; // Spielerposition bleibt, auch wenn der Abschleppwagen das Wrack wegzieht
    const rescue = new RescueService(scene, vehicles, { skip: () => false, spray: () => {}, smoke: () => {}, scrapyard: () => ({ x: 300, z: 300 }), notice: (t) => notices.push(t) });
    rescue.update(0.1, spot.x, spot.z, null);
    expect(rescue.major.active).toBe(false);
    expect(roadClosure.at).not.toBeNull();
    expect(roadClosure.at!(a.x, a.z)).toBe(true);
    expect(rescue.closuresBuilt).toBeGreaterThan(0);
    expect(notices.some((n) => n.startsWith('Unfall mit mehreren Fahrzeugen'))).toBe(true);
    let released = -1;
    for (let t = 0; t < 1500 && released < 0; t += 0.1) {
      rescue.update(0.1, spot.x, spot.z, null);
      if (!roadClosure.at) released = t;
      else expect(vehicles.includes(a) || vehicles.includes(b)).toBe(true); // gesperrt nur, solange ein Wrack daliegt
    }
    expect(released).toBeGreaterThan(0);
    expect(notices.some((n) => n.startsWith('Unfallstelle freigegeben'))).toBe(true);
    expect(rescue.closuresBuilt).toBe(0);
  });

  it('ein einzelnes Wrack sperrt die Straße nicht', () => {
    const vehicles: Vehicle[] = [];
    const w = new Vehicle(VEHICLE_SPECS.sedan, intersectionCenter(0, 0).x + 28, intersectionCenter(0, 0).z, 0);
    w.aiControlled = true; w.damage(1000); vehicles.push(w);
    const rescue = new RescueService(new THREE.Scene(), vehicles, { skip: () => false, spray: () => {}, smoke: () => {} });
    rescue.update(0.1, w.x, w.z + 30, null);
    expect(roadClosure.at).toBeNull();
    expect(rescue.closuresBuilt).toBe(0);
  });
});

describe('Massenkarambolage im Umland', () => {
  afterEach(() => { roadClosure.at = null; roadClosure.lines = []; wildClosure.stretches = []; });
  it('vier Wracks auf einer Landstraße: gesperrt, großer Abschleppwagen nimmt zwei auf einmal mit, danach ist alles frei', () => {
    restore = seedRandom(5);
    const X = ROAD_OFFSET, Z0 = -3000; // Nordhälfte, trockenes Land
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [], notices: string[] = [];
    const wrecks = [0, 14, 30, 46].map((dz, k) => { const w = new Vehicle(k % 2 ? VEHICLE_SPECS.van : VEHICLE_SPECS.sedan, X + (k % 2 ? 1.5 : -1.5), Z0 + dz, k % 2 ? 0.3 : Math.PI); w.aiControlled = true; w.damage(1000); vehicles.push(w); return w; });
    const rescue = new RescueService(scene, vehicles, { skip: () => false, spray: () => {}, smoke: () => {}, scrapyard: () => ({ x: X, z: Z0 + 260 }), notice: (t) => notices.push(t) });
    const px = X + 3, pz = Z0 - 90;
    rescue.update(0.1, px, pz, null);
    for (let k = 0; k < 12; k++) rescue.update(0.1, px, pz, null);
    expect(wildClosure.stretches.length).toBe(1);
    expect(roadClosure.at!(X, Z0 + 20)).toBe(true);
    expect(roadClosure.at!(X, Z0 + 600)).toBe(false);
    expect(roadClosure.lines.length).toBeGreaterThan(0);
    expect(rescue.closureSpots.filter((s) => s.wild).length).toBe(2);
    expect(rescue.closuresBuilt).toBeGreaterThan(0);
    expect(notices.some((n) => n.startsWith('Unfall mit mehreren Fahrzeugen'))).toBe(true);
    const flats = new Set<Vehicle>();
    let both = false, gone = -1;
    for (let t = 0; t < 2400 && gone < 0; t += 0.1) {
      rescue.update(0.1, px, pz, null);
      for (const v of vehicles) if (v.spec.style === 'flatbed') flats.add(v);
      if (rescue.incidents.some((i) => i.flat && i.rig2 && i.phase === 'haul')) both = true;
      if (wrecks.every((w) => !vehicles.includes(w))) gone = t;
    }
    expect(flats.size).toBeGreaterThan(0);
    expect(both).toBe(true); // eines auf der Fläche, eines am Haken
    expect(gone).toBeGreaterThan(0);
    for (let k = 0; k < 40; k++) rescue.update(0.1, px, pz, null);
    expect(wildClosure.stretches.length).toBe(0);
    expect(notices.some((n) => n.startsWith('Unfallstelle freigegeben'))).toBe(true);
  }, 120000);
  it('zwölf Wracks: der große Abschleppwagen pendelt ohne Rückfahrt zur Wache, alle werden geräumt', () => {
    restore = seedRandom(8);
    const X = ROAD_OFFSET, Z0 = -3000;
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [];
    const wrecks = Array.from({ length: 12 }, (_, k) => { const w = new Vehicle(k % 2 ? VEHICLE_SPECS.van : VEHICLE_SPECS.sedan, X + (k % 2 ? 1.5 : -1.5), Z0 + k * 14, k % 2 ? 0.3 : Math.PI); w.aiControlled = true; w.damage(1000); vehicles.push(w); return w; });
    const rescue = new RescueService(scene, vehicles, { skip: () => false, spray: () => {}, smoke: () => {}, scrapyard: () => ({ x: X, z: Z0 + 230 }) });
    const px = X + 3, pz = Z0 + 120, served = new Map<Vehicle, Set<Vehicle>>();
    let gone = -1, maxInc = 0;
    for (let t = 0; t < 4000 && gone < 0; t += 0.1) {
      rescue.update(0.1, px, pz, null);
      maxInc = Math.max(maxInc, rescue.incidents.length);
      for (const i of rescue.incidents) if (i.flat && i.tow && i.phase === 'hook') served.set(i.tow.v, (served.get(i.tow.v) ?? new Set()).add(i.wreck));
      if (wrecks.every((w) => !vehicles.includes(w))) gone = t;
    }
    expect(gone).toBeGreaterThan(0);
    expect(maxInc).toBeGreaterThan(6); // in der Lage mehr als die alten sechs Einsätze gleichzeitig
    expect(Math.max(...[...served.values()].map((s) => s.size))).toBeGreaterThanOrEqual(2); // ein Wagen bedient mehrere Einsätze nacheinander
    expect(rescue.incidents.length).toBe(0);
  }, 120000);
});
