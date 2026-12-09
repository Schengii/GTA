import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SHOPS, type ShopKind } from '../gameplay/shops';
import { buildInterior, homeDecor, ROOM } from './interior';

/** Canvas-Ersatz für Node: Schilder und Texturen zeichnen ins Leere. */
function fakeCanvas() {
  const ctx = new Proxy({}, { get: (_t, p) => (p === 'measureText' ? () => ({ width: 10 }) : p === 'createLinearGradient' || p === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  return { width: 0, height: 0, getContext: () => ctx, style: {} };
}

const KINDS = Object.keys(SHOPS) as ShopKind[];
const NO_CLERK: ShopKind[] = ['home', 'house', 'office', 'school', 'kinder', 'church', 'library', 'cafe', 'gym'];

/** Grenzen der sichtbaren Meshes im Raum (Raumhülle und Lichter ausgenommen). */
function contentBounds(group: THREE.Group, shell: THREE.Object3D) {
  group.updateMatrixWorld(true);
  const all = new THREE.Box3(), b = new THREE.Box3();
  group.traverse((o) => {
    if (o === shell || !(o instanceof THREE.Mesh) || !o.visible) return;
    let p: THREE.Object3D | null = o;
    while (p && p !== group) { if (!p.visible) return; p = p.parent; }
    b.setFromObject(o);
    all.union(b);
  });
  return all;
}

describe('Innenraum bauen', () => {
  beforeAll(() => { vi.stubGlobal('document', { createElement: () => fakeCanvas() }); });
  afterAll(() => { vi.unstubAllGlobals(); });

  it.each(KINDS)('%s: baut ohne Fehler, Einrichtung bleibt im Raum', (kind) => {
    const it = buildInterior(kind);
    expect(it.kind).toBe(kind);
    const shell = it.group.children[0];
    expect(shell).toBeInstanceOf(THREE.Mesh);
    expect(it.group.children.length).toBeGreaterThan(6);
    const bb = contentBounds(it.group, shell);
    const tol = 0.25; // Türrahmen und Schild sitzen bündig an der Wand
    expect(bb.min.x).toBeGreaterThanOrEqual(-ROOM.hx - tol);
    expect(bb.max.x).toBeLessThanOrEqual(ROOM.hx + tol);
    expect(bb.min.z).toBeGreaterThanOrEqual(-ROOM.hz - tol);
    expect(bb.max.z).toBeLessThanOrEqual(ROOM.hz + tol);
    expect(bb.max.y).toBeLessThanOrEqual(ROOM.h + tol);
  });

  it('Verkäufer nur in Läden, Wache nur in Bank und Polizeiwache', () => {
    for (const kind of KINDS) {
      const it = buildInterior(kind);
      expect(it.clerk.group.visible).toBe(!NO_CLERK.includes(kind));
      expect(it.guard !== undefined).toBe(kind === 'bank' || kind === 'police');
    }
  });

  it('Wohnungsausstattung wächst mit der Stufe und bleibt im Raum', () => {
    const counts = [0, 1, 2, 3].map((l) => homeDecor(l).children.length);
    expect(counts[0]).toBe(0);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
    const bb = new THREE.Box3().setFromObject(homeDecor(3));
    expect(bb.min.x).toBeGreaterThanOrEqual(-ROOM.hx);
    expect(bb.max.x).toBeLessThanOrEqual(ROOM.hx);
    expect(bb.max.y).toBeLessThanOrEqual(ROOM.h + 0.1); // Kronleuchter-Stange steckt in der Decke
  });
});
