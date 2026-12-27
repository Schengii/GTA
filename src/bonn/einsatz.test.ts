// @ts-expect-error: Node-Typen sind im Projekt nicht eingebunden, die Tests laufen aber in Node
import fs from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { driverLookFor, LOOKS } from '../npc/driverLook';
import { dutyKindOf } from '../gameplay/dutyKinds';
import { carModel, setCarData } from '../vehicles/carData';
import { BONN_TAG, plateText } from '../vehicles/kennzeichen';
import { hier, istStreife, orts } from '../vehicles/ortsSpec';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { FIRE_COMMAND_SPEC, FIRE_LADDER_SPEC } from '../vehicles/fireFleet';
import { POLICE_SPEC } from '../npc/police';
import { DIENST_ORTE } from './dienstOrte';
import { EINSATZ, dienstNah, wagenHier } from './einsatz';
import { bonnNah } from './region';

const [X, Z] = [DIENST_ORTE[1], DIENST_ORTE[2]];
beforeAll(() => { setCarData(Uint8Array.from(fs.readFileSync('src/bonn/einsatz.bin')).buffer as ArrayBuffer); });

describe('Bonner Dienstwagen', () => {
  it('jedes Modell passt zu den Maßen seines Wagens und steht auf seinen Rädern', () => {
    for (const s of Object.values(EINSATZ)) {
      expect(carModel(s.name), s.name).toBeDefined(); const v = new Vehicle(s, 0, 0, 0); v.group.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(v.group).translate(v.group.position.clone().negate());
      expect(b.max.z - b.min.z, `${s.name} Länge`).toBeGreaterThan(s.length - 0.35); expect(b.max.z - b.min.z, `${s.name} Länge`).toBeLessThan(s.length + (s.name === 'Kehrmaschine' ? 1.2 : 0.9));
      expect(b.min.y, `${s.name} Boden`).toBeGreaterThan(-0.06); expect(b.min.y, s.name).toBeLessThan(0.06); expect(b.max.x - b.min.x, `${s.name} Breite`).toBeLessThan(s.width + 0.85); expect(v.seat, s.name).not.toBeNull();
    }
  }, 30000);
  it('Einsatzwagen blitzen nur blau, Taxis und Stadtreinigung gar nicht', () => {
    for (const s of Object.values(EINSATZ)) {
      const { beacon } = new Vehicle(s, 0, 0, 0); expect(!!beacon, s.name).toBe(['police', 'ambulance', 'fire'].includes(s.style ?? '')); if (!beacon) continue;
      for (const m of [beacon.red, beacon.blue]) for (const h of [0xff3020, 0x400000, 0x3a6bff, 0x000a40]) { m.color.setHex(h); expect(m.color.b, s.name).toBeGreaterThan(m.color.r); }
      beacon.red.color.setHex(0xff3020); beacon.blue.color.setHex(0x000a40); expect(beacon.red.color.b).toBeGreaterThan(beacon.blue.color.b * 2);
    }
  }, 30000);
  it('ersetzt die Einsatzwagen des Spiels nur in Bonn', () => {
    orts.wagen = wagenHier; expect(bonnNah(X, Z)).toBe(true);
    for (const s of [POLICE_SPEC, VEHICLE_SPECS.ambulance, VEHICLE_SPECS.firetruck, FIRE_LADDER_SPEC, FIRE_COMMAND_SPEC, VEHICLE_SPECS.taxi]) { expect(hier(s, 0, 0)).toBe(s); const b = hier(s, X, Z); expect(Object.values(EINSATZ), s.name).toContain(b); if (s !== FIRE_COMMAND_SPEC && s !== VEHICLE_SPECS.taxi) expect(b.style).toBe((s as VehicleSpec).style); }
    expect(istStreife(hier(POLICE_SPEC, X, Z))).toBe(true); expect(hier(VEHICLE_SPECS.sedan, X, Z)).toBe(VEHICLE_SPECS.sedan); expect(hier(FIRE_LADDER_SPEC, X, Z).fireKind).toBe('ladder'); orts.wagen = null;
  });
  it('Fahrer, Dienst und Kennzeichen passen', () => {
    expect(driverLookFor(EINSATZ.Großraumtaxi).hairStyle).not.toBe(LOOKS.taxi.hairStyle); expect(driverLookFor(EINSATZ.Kehrmaschine).pants).toBe(driverLookFor(EINSATZ.Kehrmaschine).shirt);
    const v = new Vehicle(EINSATZ.Notarztwagen, X, Z, 0); expect(dutyKindOf(v)).toBe('ambulance'); expect(v.tag).toBeGreaterThanOrEqual(BONN_TAG); v.replate(); expect(v.tag).toBeGreaterThanOrEqual(BONN_TAG);
    expect(plateText(v.tag, 'ambulance')).toMatch(/^BN-2\d{3} $/); expect(plateText(v.tag, 'police')).toMatch(/^NRW5-\d{3}$/); expect(plateText(v.tag)).toMatch(/^BN-[A-Z] \d{3}$/); expect(plateText(new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0).tag)).toMatch(/^S-/);
  });
  it('Standplätze liegen in Bonn und überschneiden sich nicht', () => {
    const l = dienstNah(X, Z, 1e5); expect(l.length).toBe(DIENST_ORTE.length / 4); expect(new Set(l.map((p) => p.id)).size).toBe(l.length);
    for (const p of l) { expect(bonnNah(p.x, p.z)).toBe(true); for (const o of l) if (o !== p) expect(Math.hypot(o.x - p.x, o.z - p.z), `${p.id} ${o.id}`).toBeGreaterThan(1.9); }
    expect(dienstNah(X, Z, 60).length).toBeGreaterThan(0);
  });
});
