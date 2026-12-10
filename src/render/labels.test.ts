import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { labelRotation } from './labels';

const normal = (style: 'ground' | 'parking') => new THREE.Vector3(0, 0, 1).applyQuaternion(labelRotation({ ry: 1.2, style }));

describe('Schilder', () => {
  it('Bodenschrift liegt flach und zeigt nach oben', () => expect(normal('ground').y).toBeCloseTo(1));
  it('Verkehrsschilder stehen senkrecht', () => expect(normal('parking').y).toBeCloseTo(0));
});
