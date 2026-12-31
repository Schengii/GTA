import { describe, expect, it } from 'vitest';
import { VEHICLE_SPECS, Vehicle, WRECK_SETTLE, wreckPose } from './vehicle';

describe('Wrack-Optik und -Animation', () => {
  it('Haltung: springt hoch, setzt auf, bleibt eingesunken und schief', () => {
    const peak = Math.max(...Array.from({ length: 60 }, (_, i) => wreckPose(i * 0.02, 5).y));
    expect(peak).toBeGreaterThan(0.4);
    const rest = wreckPose(WRECK_SETTLE + 5, 5);
    expect(rest.y).toBeLessThan(0);
    expect(Math.abs(rest.roll)).toBeGreaterThan(0.03);
    expect(wreckPose(WRECK_SETTLE, 5)).toEqual(wreckPose(99, 5)); // nahtlos in die Ruhelage
    expect(wreckPose(0, 5).y).toBe(0); // beginnt in der Ausgangslage
    expect(Math.sign(wreckPose(99, 1).roll)).not.toBe(Math.sign(wreckPose(99, 2).roll)); // Wagen kippen verschieden
  });

  it('ein Totalschaden verändert das Auto sichtbar: Shader, Scheiben, Reifen, Rußfleck, Hüpfer', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    const wheel = (v as unknown as { spinners: { scale: { y: number } }[] }).spinners[0], r0 = wheel.scale.y, kids = v.group.children.length;
    v.sync();
    const y0 = v.group.position.y;
    expect(v.damage(999)).toBe(true);
    expect((v as unknown as { wear: { wreck: { value: number } } }).wear.wreck.value).toBe(1);
    expect(wheel.scale.y).toBeLessThan(r0);
    expect(v.group.children.length).toBe(kids + 2); // zwei Lagen Ruß
    let top = 0;
    for (let i = 0; i < 60; i++) { v.update(1 / 60, { throttle: 0, steer: 0, handbrake: true }, null); top = Math.max(top, v.group.position.y - y0); }
    expect(top).toBeGreaterThan(0.3);
    for (let i = 0; i < 120; i++) v.update(1 / 60, { throttle: 0, steer: 0, handbrake: true }, null);
    expect(v.group.position.y - y0).toBeLessThan(0);
  });
});

describe('Wrack im Spiel', () => {
  it('hüpft nur so hoch wie vorgesehen und setzt eingesunken auf', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0), boden = v.group.position.y;
    v.damage(1000);
    expect(v.settling).toBe(true);
    let hoch = 0;
    for (let i = 0; i < 180; i++) {
      v.update(1 / 60, { throttle: 0, steer: 0, handbrake: true }, null);
      hoch = Math.max(hoch, v.group.position.y - boden);
    }
    expect(hoch).toBeGreaterThan(0.5);
    expect(hoch).toBeLessThan(0.9);
    expect(v.group.position.y - boden).toBeCloseTo(wreckPose(WRECK_SETTLE, v.tag).y, 2);
    expect(v.settling).toBe(false);
  });
});
