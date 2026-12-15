import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PoliceHeli } from '../npc/helicopter';
import { AirTraffic } from '../traffic/airTraffic';
import { AIRPORT_CENTER } from '../world/airport';
import { AIR_HP } from './airTarget';

describe('Flieger abschießen', () => {
  it('Hubschrauber: hält mehrere Treffer aus, stürzt bei 0 Lebenspunkten ab, schlägt einmal auf', () => {
    const h = new PoliceHeli(0, 0);
    let impacts = 0;
    h.onImpact = () => { impacts++; };
    expect(h.damage(AIR_HP.heli / 2)).toBe('hit');
    expect(h.crashing).toBe(false);
    expect(h.damage(AIR_HP.heli / 2)).toBe('killed');
    expect(h.crashing).toBe(true);
    expect(h.damage(50)).toBe('hit'); // nur der erste tödliche Treffer meldet killed
    const y0 = h.y;
    for (let i = 0; i < 20; i++) h.update(0.1, 0, 0, 0, false);
    expect(h.y).toBeLessThan(y0);
    for (let i = 0; i < 400 && h.alive; i++) h.update(0.1, 0, 0, 0, false);
    expect(h.alive).toBe(false);
    expect(impacts).toBe(1);
  });

  it('Armeehubschrauber hat doppelte Lebenspunkte', () => {
    expect(new PoliceHeli(0, 0, true).maxHp).toBe(AIR_HP.army);
    expect(AIR_HP.army).toBeGreaterThan(AIR_HP.heli);
  });

  it('Verkehrsflugzeug und Flughafen-Hubschrauber: Ziele, Absturz mit Aufschlag, Hubschrauber kommt nach einer Pause wieder', () => {
    const scene = new THREE.Scene(), traffic = new AirTraffic(scene), crashes: string[] = [];
    traffic.onCrash = (_x, _y, _z, kind) => crashes.push(kind);
    for (let i = 0; i < 1300; i++) traffic.update(0.1, AIRPORT_CENTER.x, AIRPORT_CENTER.z); // erstes Flugzeug erscheint nach 3 s und fliegt an
    const targets = traffic.targets();
    expect(targets.some((t) => t.kind === 'heli')).toBe(true);
    const plane = targets.find((t) => t.kind === 'plane');
    expect(plane).toBeDefined();
    expect(plane!.hit(AIR_HP.plane - 1)).toBe('hit');
    expect(plane!.hit(10)).toBe('killed');
    for (let i = 0; i < 600 && !crashes.includes('plane'); i++) traffic.update(0.1, AIRPORT_CENTER.x, AIRPORT_CENTER.z);
    expect(crashes).toContain('plane');
    const heli = traffic.targets().find((t) => t.kind === 'heli')!;
    heli.hit(9999);
    for (let i = 0; i < 600 && !crashes.includes('heli'); i++) traffic.update(0.1, AIRPORT_CENTER.x, AIRPORT_CENTER.z);
    expect(crashes).toContain('heli');
    expect(traffic.targets().some((t) => t.kind === 'heli')).toBe(false);
    for (let i = 0; i < 1500; i++) traffic.update(0.1, AIRPORT_CENTER.x, AIRPORT_CENTER.z); // 120 s Pause
    expect(traffic.targets().some((t) => t.kind === 'heli')).toBe(true);
  });
});
