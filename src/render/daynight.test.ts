import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { atmosphereAt } from './daynight';
import { TONE_GLSL, withToneCurve } from './toneCurve';

const warm = (c: THREE.Color) => c.r - c.b;

describe('Tageslicht', () => {
  it('geht über Mitternacht ohne Sprung und ändert sich stetig', () => {
    let prev = atmosphereAt(0);
    for (let i = 1; i <= 1000; i++) {
      const a = atmosphereAt(i / 1000);
      expect(Math.abs(a.sunIntensity - prev.sunIntensity)).toBeLessThan(0.05);
      expect(Math.abs(a.hemiIntensity - prev.hemiIntensity)).toBeLessThan(0.03);
      expect(Math.abs(a.night - prev.night)).toBeLessThan(0.02);
      prev = a;
    }
  });
  it('abends ist die Sonne golden, die Schatten bleiben kühl', () => {
    const noon = atmosphereAt(0.5), gold = atmosphereAt(0.715);
    expect(warm(gold.sun)).toBeGreaterThan(warm(noon.sun));
    expect(warm(gold.ambient)).toBeLessThan(0);
    expect(gold.night).toBeLessThan(0.2);
  });
  it('nachts bleibt genug Umgebungslicht, aber weniger als am Tag', () => {
    expect(atmosphereAt(0).hemiIntensity).toBeGreaterThan(0.6);
    expect(atmosphereAt(0).hemiIntensity).toBeLessThan(atmosphereAt(0.5).hemiIntensity);
  });
});

describe('Tonwertkurve', () => {
  it('ersetzt den Platzhalter der installierten Three.js-Version, auch bei doppeltem Aufruf', () => {
    const once = withToneCurve(THREE.ShaderChunk.tonemapping_pars_fragment);
    expect(once).toContain(TONE_GLSL);
    expect(withToneCurve(once)).toBe(once);
  });
});
