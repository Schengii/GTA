import { describe, it, expect } from 'vitest';
import { emitterGain, hornGain, sirenPan, SIREN_TONE } from './sfx';

describe('Sirenen je Fahrzeug', () => {
  it('Lautstärke sinkt mit dem Abstand und endet bei 150 m', () => {
    expect(emitterGain(10)).toBeGreaterThan(emitterGain(100));
    expect(emitterGain(150)).toBe(0);
    expect(emitterGain(Infinity)).toBe(0);
  });
  it('Stereolage: rechts vom Blick positiv, links negativ, vorn mittig', () => {
    expect(sirenPan(10, 0, 0)).toBeGreaterThan(0.5); // Blick +z, Quelle bei +x = rechts
    expect(sirenPan(-10, 0, 0)).toBeLessThan(-0.5);
    expect(Math.abs(sirenPan(0, 10, 0))).toBeLessThan(0.01);
    expect(sirenPan(0, 0.2, 0)).toBe(0);
  });
  it('jede Fahrzeugart klingt anders', () => {
    expect(new Set(Object.values(SIREN_TONE).map((t) => t.base)).size).toBe(3);
  });
});

describe('Hupe von Zug und Straßenbahn', () => {
  it('ist nah voll, wird mit dem Abstand leiser und ist ab 250 m still', () => {
    expect(hornGain(10)).toBe(1);
    expect(hornGain(100)).toBeLessThan(hornGain(50));
    expect(hornGain(200)).toBeLessThan(0.15);
    expect(hornGain(260)).toBe(0);
    expect(hornGain(Infinity)).toBe(0);
  });
});
