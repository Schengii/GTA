import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SHOPS, type ShopKind } from '../gameplay/shops';
import { buildInterior, homeDecor, ROOM } from './interior';
import { lateShaders } from '../render/lateShaders';
import { roomOf } from './interiorLayout';
import { guestSip } from './interiorPlan';

/** Canvas-Ersatz für Node: Schilder und Texturen zeichnen ins Leere. */
function fakeCanvas() {
  const ctx = new Proxy({}, { get: (_t, p) => (p === 'measureText' ? () => ({ width: 10 }) : p === 'createLinearGradient' || p === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  return { width: 0, height: 0, getContext: () => ctx, style: {} };
}

const KINDS = Object.keys(SHOPS) as ShopKind[];
const NO_CLERK: ShopKind[] = ['home', 'house', 'office', 'school', 'kinder', 'church', 'library', 'gym'];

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
    const room = roomOf(kind), tol = 0.25; // Türrahmen und Schild sitzen bündig an der Wand
    expect(bb.min.x).toBeGreaterThanOrEqual(room.x0 - tol);
    expect(bb.max.x).toBeLessThanOrEqual(room.x1 + tol);
    expect(bb.min.z).toBeGreaterThanOrEqual(room.z0 - tol);
    expect(bb.max.z).toBeLessThanOrEqual(room.z1 + tol);
    expect(bb.max.y).toBeLessThanOrEqual(room.h + tol);
  });

  it('Verkäufer nur in Läden, Wache nur in Bank und Polizeiwache', () => {
    for (const kind of KINDS) {
      const it = buildInterior(kind);
      expect(it.clerk.group.visible).toBe(!NO_CLERK.includes(kind));
      expect(it.guard !== undefined).toBe(kind === 'bank' || kind === 'police');
    }
  });

  it('kein Raum bringt eigene Lichter mit (sonst übersetzt Three.js beim Betreten alle Shader neu), jeder hat Bodenschatten', () => {
    for (const kind of KINDS) {
      const it = buildInterior(kind), lit: string[] = [], names: string[] = [];
      it.group.traverseVisible((o) => { if (o instanceof THREE.Light) lit.push(o.type); names.push(o.name); });
      expect(lit, kind).toEqual([]);
      expect(it.lamps, kind).toHaveLength(2);
      expect(names, kind).toContain('bodenschatten');
    }
  });

  it('das Shader-Muster deckt alle Materialarten mit Textur ab, die Räume mitbringen', () => {
    /** Was über das Programm entscheidet (nur Räume: ohne eigene Shader-Eingriffe der Fahrzeuge). */
    const art = (m: THREE.Mesh) => { const q = m.material as THREE.MeshLambertMaterial; return [q.type, !!q.map, !!q.emissiveMap, q.vertexColors, q.transparent, q.alphaTest > 0, m.geometry.hasAttribute('normal') || !(q instanceof THREE.MeshBasicMaterial)].join(' '); };
    const known = new Set<string>(), missing = new Set<string>();
    lateShaders().traverse((o) => { if (o instanceof THREE.Mesh) known.add(art(o)); });
    for (const kind of KINDS) buildInterior(kind).group.traverse((o) => { if (o instanceof THREE.Mesh && !Array.isArray(o.material) && (o.material as THREE.MeshLambertMaterial).map && !known.has(art(o))) missing.add(`${kind}: ${art(o)}`); });
    expect([...missing]).toEqual([]);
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

describe('Leben im Innenraum', () => {
  beforeAll(() => { vi.stubGlobal('document', { createElement: () => fakeCanvas() }); });
  afterAll(() => { vi.unstubAllGlobals(); });

  it('Trinken: meist Ruhe, zwischendurch ganz am Mund, je Platz versetzt', () => {
    const at = (i: number) => Array.from({ length: 300 }, (_, k) => guestSip(i, k * 0.1));
    for (const i of [0, 1, 2, 3]) { const v = at(i); expect(Math.max(...v)).toBeCloseTo(1); expect(v.filter((x) => x === 0).length).toBeGreaterThan(150); }
    expect(at(0)).not.toEqual(at(1));
  });

  it('sitzende Gäste heben den Becher, bei Gefahr gehen die Hände hoch', () => {
    const it = buildInterior('cafe');
    const elbow = it.guests[0].group.getObjectByName('elbowR')!;
    let bent = 0;
    for (let k = 0; k < 300; k++) { it.update(0.05, false, false); bent = Math.min(bent, elbow.rotation.x); }
    expect(bent).toBeLessThan(-1.9);
    it.update(0.05, true, false);
    expect(it.guests[0].group.getObjectByName('armR')!.rotation.x).toBeLessThan(-2);
  });

  it('der Verkäufer bewegt sich nur, wenn ihn nichts anderes steuert', () => {
    const it = buildInterior('kiosk');
    const head = it.clerk.group.getObjectByName('head')!;
    const pose = () => { const s = it.clerk.group.getObjectByName('spine')!; return [head.rotation.y, s.rotation.x, s.rotation.z]; };
    const before = pose();
    for (let k = 0; k < 40; k++) it.update(0.1, false, true);
    expect(pose()).toEqual(before);
    for (let k = 0; k < 200; k++) it.update(0.1, false, false);
    expect(pose()).not.toEqual(before);
  });
});
