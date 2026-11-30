import { describe, expect, it } from 'vitest';
import { Aircraft } from './aircraft';

const home = { x: 0, z: 0, y: 0.1, heading: Math.PI / 2 };

describe('Aircraft', () => {
  it('Flugzeug rollt an, hebt mit Fahrt ab und steigt', () => {
    const a = new Aircraft('plane', 'Test', home, 0xff0000);
    for (let t = 0; t < 12; t += 0.05) a.update(0.05, { throttle: 1, pitch: 0, turn: 0 }, 0, true);
    expect(a.speed).toBeGreaterThan(40);
    expect(a.y).toBeLessThan(1); // noch am Boden
    expect(a.x).toBeGreaterThan(100); // Richtung Osten
    for (let t = 0; t < 8; t += 0.05) a.update(0.05, { throttle: 1, pitch: 1, turn: 0 }, 0, true);
    expect(a.y).toBeGreaterThan(30);
  });

  it('ohne Fahrt hebt es nicht ab', () => {
    const a = new Aircraft('plane', 'Test', home, 0xff0000);
    for (let t = 0; t < 10; t += 0.05) a.update(0.05, { throttle: 0, pitch: 1, turn: 0 }, 0, true);
    expect(a.y).toBeLessThan(1);
  });

  it('Hubschrauber steigt auf Knopfdruck und landet sanft', () => {
    const h = new Aircraft('heli', 'Test', home, 0xffffff);
    for (let t = 0; t < 6; t += 0.05) h.update(0.05, { throttle: 1, pitch: 0, turn: 0 }, 0, true);
    expect(h.y).toBeGreaterThan(15);
    let crash = false;
    for (let t = 0; t < 30; t += 0.05) crash = h.update(0.05, { throttle: -0.6, pitch: 0, turn: 0 }, 0, true) || crash;
    expect(crash).toBe(false);
    expect(h.y).toBeLessThan(0.3);
  });

  it('Sturzflug endet mit Absturz', () => {
    const a = new Aircraft('plane', 'Test', home, 0xff0000);
    a.y = 120; a.speed = 50; a.throttle = 0.8;
    let crash = false;
    for (let t = 0; t < 40 && !crash; t += 0.05) crash = a.update(0.05, { throttle: 0, pitch: -1, turn: 0 }, 0, true);
    expect(crash).toBe(true);
  });
});
