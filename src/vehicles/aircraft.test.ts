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

  it('Startstrecke liegt zwischen 60 und 160 m (Bahn ist 332 m lang)', () => {
    const a = new Aircraft('plane', 'Test', home, 0xff0000);
    let lift = -1;
    for (let t = 0; t < 30 && lift < 0; t += 0.05) { a.update(0.05, { throttle: 1, pitch: a.speed > 28 ? 1 : 0, turn: 0 }, 0, true); if (a.y > 1) lift = a.x; }
    expect(lift).toBeGreaterThan(60);
    expect(lift).toBeLessThan(160);
  });

  it('Steigflug: höchstens etwa 17 m/s, kostet Fahrt; Sturzflug bringt Fahrt', () => {
    const a = new Aircraft('plane', 'Test', home, 0xff0000);
    a.y = 100; a.speed = 55; a.throttle = 0.9;
    let maxVy = 0;
    for (let t = 0; t < 15; t += 0.05) { a.update(0.05, { throttle: 0, pitch: 1, turn: 0 }, 0, true); maxVy = Math.max(maxVy, a.vy); }
    expect(maxVy).toBeLessThan(17);
    expect(maxVy).toBeGreaterThan(8);
    expect(a.speed).toBeLessThan(50); // Nase hoch bremst
    const b = new Aircraft('plane', 'Test', home, 0xff0000);
    b.y = 300; b.speed = 40; b.throttle = 0.6;
    for (let t = 0; t < 6; t += 0.05) b.update(0.05, { throttle: 0, pitch: -1, turn: 0 }, 0, true);
    expect(b.speed).toBeGreaterThan(48); // Nase runter beschleunigt über die Gasstellung hinaus
  });

  it('Triebwerk aus: das Flugzeug segelt noch zehn Sekunden mit Sinkrate unter 10 m/s', () => {
    const a = new Aircraft('plane', 'Test', home, 0xff0000);
    a.y = 200; a.speed = 50; a.throttle = 0.8;
    let worst = 0;
    for (let t = 0; t < 10; t += 0.05) { a.update(0.05, { throttle: -1, pitch: 0, turn: 0 }, 0, true); worst = Math.min(worst, a.vy); }
    expect(worst).toBeGreaterThan(-10);
    expect(a.y).toBeGreaterThan(100);
  });

  it('Sturzflug endet mit Absturz', () => {
    const a = new Aircraft('plane', 'Test', home, 0xff0000);
    a.y = 120; a.speed = 50; a.throttle = 0.8;
    let crash = false;
    for (let t = 0; t < 40 && !crash; t += 0.05) crash = a.update(0.05, { throttle: 0, pitch: -1, turn: 0 }, 0, true);
    expect(crash).toBe(true);
  });
});
