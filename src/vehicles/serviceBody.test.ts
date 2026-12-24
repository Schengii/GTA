import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { PartMat } from './carBody';
import { occupants, type DetailCar } from './carDetail';
import { militaryGeometry } from './militaryModel';
import { armorParts, busGeometries, busSeats, cabGeometries, vanGeometries, type ServiceGeometries } from './serviceBody';
import { FIRE_LADDER_SPEC, FIRE_RESCUE_SPEC, FIRE_TANKER_SPEC } from './fireFleet';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from './vehicle';

const S = VEHICLE_SPECS as Record<string, VehicleSpec>, ME = { shirt: 1, skin: 2, hair: 3 };
const ARMORED: VehicleSpec = { ...S.suv, name: 'Gepanzerter SUV', style: 'armored', length: 5, width: 2.1, bodyH: 0.85 };
/** Aufbau, Erzeuger, Obergrenze der Dreiecke ohne Räder und Aufbauten. */
const BODIES: [string, (s: VehicleSpec) => ServiceGeometries, number][] = [
  ['van', vanGeometries, 15000], ['ambulance', vanGeometries, 19500], ['bigAmbulance', vanGeometries, 26500], ['camper', vanGeometries, 19500], // mit rund 2300 für den Unterboden, der nur nah gezeichnet wird
  ['truck', cabGeometries, 14500], ['garbage', cabGeometries, 14000], ['firetruck', cabGeometries, 17500], ['flatbed', cabGeometries, 13000],
  ['bus', busGeometries, 17500], ['coach', busGeometries, 18000], ['shuttle', busGeometries, 14500],
];
function measure(parts: { g: THREE.BufferGeometry; mat?: PartMat; part?: string }[], name: string) {
  const box = new THREE.Box3(); let tris = 0;
  for (const { g, mat, part } of parts) {
    const a = g.attributes.position.array, n = g.attributes.normal.array;
    expect(a.every(Number.isFinite) && n.every(Number.isFinite), `${name} ${mat}`).toBe(true);
    tris += part?.endsWith('!') ? 0 : (g.index ? g.index.count : g.attributes.position.count) / 3; // Innenleben hinter Türen zeichnet nur ein offener Wagen
    g.computeBoundingBox(); box.union(g.boundingBox!);
  }
  return { box, tris };
}

describe('Nutzfahrzeuge (serviceBody)', () => {
  it.each(BODIES)('%s: gültige Zahlen, im Maß der Spezifikation, Dreiecke begrenzt', (key, make, cap) => {
    const s = S[key], { box, tris } = measure(make(s).parts, s.name);
    expect(tris).toBeLessThan(cap);
    expect(box.max.z).toBeLessThan(s.length / 2 + 0.7); // Spiegelarme des Busses
    expect(box.min.z).toBeGreaterThan(-s.length / 2 - 0.4);
    expect(Math.max(box.max.x, -box.min.x)).toBeLessThan(s.width / 2 + 0.45); // Außenspiegel
    expect(box.min.y).toBeGreaterThan(0.1);
  });
  it.each(BODIES)('%s: durchsichtige Scheiben, Leuchten, Fahrersitz in der Kabine, Kennzeichen', (key, make) => {
    const s = S[key], g = make(s), mats = g.parts.map((p) => p.mat);
    for (const m of ['paint', 'glass', 'head']) expect(mats).toContain(m);
    expect(g.plates.some((p) => !p.rear)).toBe(true);
    expect(g.seat.s).toBeGreaterThan(0.7);
    expect(Math.abs(g.seat.x)).toBeLessThan(s.width / 2 - 0.2);
    expect(g.seat.z).toBeGreaterThan(0);
    expect(g.seat.z).toBeLessThan(s.length / 2 - 0.4);
    if (s.kind === 'bus') return; // Busse haben eigene Türflügel (`busShape().doors`)
    expect(g.door.len).toBeGreaterThan(0.4);
    expect(g.door.y1).toBeGreaterThan(g.door.y0);
  });
  it('Varianten bestehen aus dem Lieferwagen und eigenen Teilen; unbekannte Namen bekommen das Grundmodell', () => {
    const van = vanGeometries(S.van);
    for (const name of ['Geldtransporter', 'Schmucktransporter', 'Baustellenwagen']) {
      const g = vanGeometries({ ...S.van, name });
      expect(g.parts.slice(0, van.parts.length), name).toEqual(van.parts);
      expect(g.parts.length, name).toBeGreaterThan(van.parts.length);
      expect(g.seat).toBe(van.seat);
      measure(g.parts, name);
    }
    expect(vanGeometries({ ...S.van, name: 'Unbekannt' })).toBe(van);
  });
  it('gleiche Spezifikation teilt die Geometrie, auch bei anderer Farbe', () => {
    expect(vanGeometries({ ...S.van, color: 0x123456 })).toBe(vanGeometries(S.van));
    expect(cabGeometries(S.truck)).not.toBe(cabGeometries(S.firetruck));
  });
  it('Anbauten des gepanzerten Geländewagens bleiben sparsam', () => { expect(measure(armorParts(ARMORED), 'Panzerung').tris).toBeLessThan(1600); });
  it('Lastwagen: Fahrerhaus und Aufbau zusammen, Blinker vorn und hinten, Kennzeichen an den Enden', () => {
    for (const s of [S.truck, { ...S.truck, name: 'Militär-LKW' }, { ...S.truck, name: 'Konvoi-LKW' }, S.firetruck, FIRE_LADDER_SPEC, FIRE_TANKER_SPEC, FIRE_RESCUE_SPEC, S.garbage, S.flatbed]) {
      const g = cabGeometries(s), { box, tris } = measure(g.parts, s.name);
      expect(tris, s.name).toBeLessThan(17500);
      expect(box.max.z, s.name).toBeGreaterThan(s.length / 2 - 0.2);
      expect(box.min.z, s.name).toBeLessThan(-s.length / 2 + 0.1);
      expect(box.min.z, s.name).toBeGreaterThan(-s.length / 2 - 0.4);
      for (const b of g.blink) { b.computeBoundingBox(); expect(b.boundingBox!.max.z).toBeGreaterThan(s.length / 2 - 1); expect(b.boundingBox!.min.z).toBeLessThan(-s.length / 2 + 0.2); }
      expect(g.plates.map((p) => Math.round(p.z * 2 / s.length))).toEqual([1, -1]);
      expect(g.seat.z).toBeCloseTo(s.length / 2 - 1.34, 1);
    }
  });
  it('Bus: Sitzplätze liegen im Fahrgastraum', () => {
    const seats = busSeats(S.bus);
    expect(seats.length).toBeGreaterThan(8);
    for (const [, z] of seats) expect(Math.abs(z)).toBeLessThan(S.bus.length / 2);
  });
});

describe('Militärfahrzeuge', () => {
  it('Jeep: durchsichtige Scheibe und Fahrersitz; Radpanzer: vier Achsen, geschlossen', () => {
    const j = militaryGeometry('jeep', S.jeep.length, S.jeep.width), a = militaryGeometry('apc', S.apc.length, S.apc.width);
    measure([{ g: j.body }, { g: j.glass! }], 'Jeep'); measure([{ g: a.body }], 'Radpanzer');
    expect(j.seat).not.toBeNull();
    expect(a.glass).toBeNull(); expect(a.axles).toHaveLength(4);
    for (const z of a.axles) expect(Math.abs(z)).toBeLessThan(S.apc.length / 2 - 0.5);
  });
});

describe('Besatzung', () => {
  const crew = (spec: VehicleSpec, out = 0) => { const v = new Vehicle(spec, 3, 4, 0); v.aiControlled = true; v.crewOut = out; return occupants(v as DetailCar & Vehicle, null, ME); };
  it('Feuerwehr und Rettung fahren zu zweit, Ausgestiegene fehlen', () => {
    for (const k of ['firetruck', 'ambulance']) { expect(crew(S[k])).toHaveLength(2); expect(crew(S[k], 1)).toHaveLength(1); expect(crew(S[k], 2)).toHaveLength(0); }
  });
  it('Berufskleidung je Wagen unterscheidet sich', () => {
    const shirts = [S.firetruck, S.ambulance, S.garbage, S.bus, { ...S.van, name: 'Geldtransporter' }, { ...S.truck, name: 'Militär-LKW' }].map((s) => crew(s)[0].shirt);
    expect(new Set(shirts).size).toBe(shirts.length);
  });
});
