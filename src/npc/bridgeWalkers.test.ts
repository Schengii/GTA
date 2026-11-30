import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BridgeWalkers } from './bridgeWalkers';
import { OP, overpassCenter } from '../world/overpass';

describe('BridgeWalkers', () => {
  it('Fußgänger gehen auf der Brücke, bleiben auf dem Gehweg und verschwinden in der Ferne', () => {
    const scene = new THREE.Scene();
    const bw = new BridgeWalkers(scene);
    const c = overpassCenter(-4, -3); // Ost-West-Überführung
    bw.update(0.1, c.x, c.z);
    expect(bw.count).toBeGreaterThan(0);
    for (let t = 0; t < 60; t += 0.1) bw.update(0.1, c.x, c.z);
    for (const g of scene.children) {
      expect(Math.abs(g.position.z - c.z)).toBeCloseTo(OP.half - 1.65, 3); // auf dem Gehweg
      expect(g.position.y).toBeGreaterThan(0.2);
    }
    bw.update(0.1, c.x + 5000, c.z);
    expect(bw.count).toBe(0);
  });
});
