// @ts-expect-error: Node-Typen sind im Projekt nicht eingebunden, die Tests laufen aber in Node
import fs from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { setCarData } from '../vehicles/carData';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { KontrollBild } from './kontrolle';
import { makeRng } from '../world/rng';
import { Beamter, type Tat } from './beamter';
import { HALT, KEGEL_AB, STREIFE, befund, kegel, kontrolleAuf, schritte, sucheKontrolle } from './kontrollplan';
import { setBonnBase } from './region';
import { bonnDatei } from './testdaten';
import { BonnTown } from './town';
import { TrafficNet } from './trafficNet';
import { FREI } from './werktagplan';

let net: TrafficNet;
beforeAll(() => { setBonnBase(bonnDatei('basis')); const town = new BonnTown(bonnDatei('karte')); net = new TrafficNet(town.drive, town.crossings); setCarData(Uint8Array.from(fs.readFileSync('src/bonn/kontrolle.bin')).buffer as ArrayBuffer); });

describe('Verkehrskontrolle', () => {
  it('findet rund um die Innenstadt Plätze mit Haltebucht und freier Fahrbahn daneben', () => {
    let da = 0; for (let i = 0; i < 20; i++) {
      const k = sucheKontrolle(net, -9500 + i * 40, 100 + i * 60, 60, 270, makeRng(i + 1)); if (!k) continue; da++; const w = net.way(k.lane), links = -(w.w / 20); expect(k.r0 - links).toBeGreaterThanOrEqual(FREI - 0.11); expect(k.haltR - 0.95).toBeGreaterThan(k.r0); expect(k.haltR + 0.95).toBeLessThan(k.rand + 0.05);
      const l = kegel(k); expect(l[0].v).toBe(KEGEL_AB); expect(l.length).toBeGreaterThan(4); expect(kontrolleAuf(net, k.lane, k.s)).toEqual(k);
    } expect(da).toBeGreaterThan(14); expect(STREIFE - HALT).toBeGreaterThan(10.5); // Platz zum Wiederausscheren
  });
  it('Ablauf am Fenster: Papiere immer, Lampe nur nachts, Atemtest nur manchmal', () => {
    const t = (n: boolean, p: boolean) => schritte(n, p, null).map((s) => s.tat); expect(t(false, false)).toEqual(['ansprechen', 'reichen', 'pruefen', 'ansprechen']); expect(t(true, false)).toContain('leuchten'); expect(t(false, true)).toContain('pusten'); expect(schritte(false, false, 23)[0].sagt).toContain('23 KM/H');
  });
  it('Befund: Fahndung vor Diebstahl vor Tempo', () => {
    expect(befund({ gesucht: true, eigener: false, schnell: true })).toBe('gesucht'); expect(befund({ gesucht: false, eigener: false, schnell: true })).toBe('gestohlen'); expect(befund({ gesucht: false, eigener: true, schnell: true, schein: false })).toBe('ohneSchein'); expect(befund({ gesucht: false, eigener: true, schnell: true })).toBe('schnell'); expect(befund({ gesucht: false, eigener: true, schnell: false })).toBe('frei');
  });
  it('wird der Angehaltene inzwischen gesucht, greifen die Beamten ein statt Papiere zu prüfen', () => {
    const k = Array.from({ length: 20 }, (_, i) => sucheKontrolle(net, -9500 + i * 40, 100 + i * 60, 60, 270, makeRng(i + 1))).find(Boolean)!, lauf = (weg: number) => {
      let stars = 0, beamte = 0; const city = { has: () => true, extraColliders: [], pushOutCircle: () => null }, env = { banner() {}, stars: () => stars, erlaubt: () => true, eigener: () => true, gesucht: () => false, ahnde() {}, schein: () => true, flucht() {}, beamter: () => { beamte++; }, funk() {} };
      const b = new KontrollBild(new THREE.Scene(), city as never, k, env, makeRng(3), []), v = new Vehicle(VEHICLE_SPECS.sedan, k.x, k.z, k.heading), u = { px: k.x + weg, pz: k.z, stunde: 12, nacht: 0, fahrzeuge: [], eigener: v, fahrer: [] }; b.update(0.05, u); b.spieler = v; b.phase = 'prueft'; stars = 2; b.update(0.05, u); return { b, beamte };
    };
    const nah = lauf(5); expect(nah.beamte).toBe(3); expect(nah.b.aus).toBe(true); const fern = lauf(90); expect(fern.beamte).toBe(0); expect(fern.b.phase).toBe('frei'); expect(fern.b.spieler).toBeNull();
  });
  it.each<Tat>(['warten', 'anhalten', 'weiter', 'reichen', 'pruefen', 'leuchten', 'pusten', 'messen'])('%s: Hände bleiben am Gerät', (tat) => {
    let ab = 0; for (let k = 0; k < 12; k++) { const b = new Beamter(new THREE.Scene(), 5, true), p = new THREE.Vector3(), q = new THREE.Vector3(); b.stell(-9500, 100, 0.7); b.mach(tat); // jede Figur hat ihre eigene Ruhehaltung
    for (let i = 0; i < 140; i++) { b.update(0.05, 5); b.h.group.updateMatrixWorld(true); b.hand.localToWorld(p.set(...(tat === 'messen' ? [-0.13, 1.21, -0.11] : [0, 0, 0]) as [number, number, number])); b.h.group.getObjectByName('elbowR')!.localToWorld(q.set(0, -0.3, 0)); ab = Math.max(ab, p.distanceTo(q)); } } expect(ab).toBeLessThan(0.06);
  });
});
