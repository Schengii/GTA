import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ARCH, BridgeArches, archGeometry, archHeight, bridgesBetween } from './bridgeArch';
import { BRIDGE_DECK, bridgeDeckAt } from './terrain';

describe('Stahl-Bogenbrücken', () => {
  it('Bogen: höchster Punkt in der Mitte, 0 an den Kämpfern', () => {
    expect(archHeight(0)).toBe(ARCH.rise);
    expect(archHeight(ARCH.half)).toBe(0);
    expect(archHeight(-ARCH.half - 5)).toBe(0);
  });

  it('jede gefundene Brücke hat ein Deck an ihrer Mitte', () => {
    const list = bridgesBetween(-6000, 0);
    expect(list.length).toBeGreaterThan(2);
    for (const b of list) expect(bridgeDeckAt(b.xc, b.zr)).not.toBeNull();
  });

  it('Geometrie: nichts über der Fahrbahn tiefer als die lichte Höhe', () => {
    const b = bridgesBetween(-6000, 0)[0];
    const g = archGeometry(b.xc, b.zr);
    const p = g.attributes.position as THREE.BufferAttribute;
    expect(p.count).toBeGreaterThan(100);
    let lowest = Infinity;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), z = p.getZ(i);
      if (Math.abs(z - b.zr) < 5.2 && y > BRIDGE_DECK + 0.5) lowest = Math.min(lowest, y); // über der Fahrbahn
    }
    expect(lowest).toBeGreaterThan(BRIDGE_DECK + 5);
  });

  it('lädt Brücken nur in der Nähe und räumt sie wieder ab', () => {
    const scene = new THREE.Scene(), arches = new BridgeArches(scene, 900);
    const b = bridgesBetween(-6000, 0)[0];
    arches.update(b.xc, b.zr);
    expect(arches.count).toBeGreaterThan(0);
    arches.update(b.xc + 5000, b.zr);
    expect(arches.count).toBe(0);
    expect(scene.children.length).toBe(0);
  });
});
