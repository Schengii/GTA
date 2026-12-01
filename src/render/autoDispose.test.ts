import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { installAutoDispose, ownGeometry } from './autoDispose';

describe('autoDispose', () => {
  it('gibt nur eigene Geometrien beim Entfernen frei', () => {
    const scene = new THREE.Scene();
    installAutoDispose(scene);
    const shared = new THREE.BoxGeometry(1, 1, 1), own = new THREE.BoxGeometry(2, 2, 2);
    let sharedDisposed = 0, ownDisposed = 0;
    shared.addEventListener('dispose', () => sharedDisposed++);
    own.addEventListener('dispose', () => ownDisposed++);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(shared), ownGeometry(new THREE.Mesh(own)));
    scene.add(g);
    scene.remove(g);
    expect(sharedDisposed).toBe(0);
    expect(ownDisposed).toBe(1);
    expect(scene.children.length).toBe(0);
  });
});
