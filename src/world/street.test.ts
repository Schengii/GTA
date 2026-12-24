import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { generateChunk, type ChunkData, type Furniture } from './city';
import { ChunkManager, nearReach } from './chunkManager';
import { filterProps } from './propFilter';
import { LAMP_HEAD, streetGeometry } from './propShapes';

const chunks = () => { const out: ChunkData[] = []; for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) out.push(generateChunk(x, z)); return out; };

describe('Straßenmöbel aus Blender', () => {
  it('jedes Modell steht auf dem Boden und deckt sich ungefähr mit seinen einfachen Teilen', () => {
    const seen = new Set<string>();
    for (const d of chunks()) for (const f of d.furniture ?? []) {
      seen.add(f.model);
      const b = streetGeometry(f.model).boundingBox!, own = d.props.slice(f.br[0], f.br[1]);
      expect(own.length, f.model).toBe(f.br[1] - f.br[0]);
      expect(own.length, f.model).toBeGreaterThan(0);
      if (!f.model.startsWith('Stand-Dach')) expect(Math.abs(b.min.y), f.model).toBeLessThan(['Teich', 'Beet'].includes(f.model) ? 0.13 : 0.04); // Steine stecken im Boden
      const top = Math.max(...own.map((p) => p.y + p.h)) - f.y;
      expect(Math.abs(top - b.max.y * (f.s ?? 1)), `${f.model} Höhe`).toBeLessThan(f.model === 'Baumgitter' ? 1.5 : 0.4); // das Gitter um den Stamm sieht man nur nah
      const r = Math.max(2.1, b.max.x, -b.min.x, b.max.z, -b.min.z);
      for (const p of own) expect(Math.hypot(p.x - f.x, p.z - f.z), f.model).toBeLessThan(r);
    }
    for (const m of ['Bank', 'Muelleimer', 'Briefkasten', 'Hydrant', 'Litfass', 'Verteiler', 'Parkautomat', 'Radbuegel', 'Kuebel', 'Haltestelle', 'Wartehaus', 'Vitrine', 'Leitkegel', 'Stand-Obst', 'Stand-Gemuese', 'Stand-Blumen', 'Stand-Brot', 'Stand-Dach', 'Marktportal', 'Imbisswagen', 'Baumscheibe', 'Baumgitter', 'Kanaldeckel', 'Strassenablauf', 'Paketstation', 'Altglas', 'Pflasterarbeiten']) expect(seen.has(m), m).toBe(true);
  });

  it('die Lehne der Bank steht auf derselben Seite wie bei den einfachen Teilen', () => {
    for (const d of chunks()) for (const f of (d.furniture ?? []).filter((q) => q.model === 'Bank' && q.br[1] - q.br[0] === 4)) {
      const back = d.props[f.br[1] - 1]; // Lehnenlatte
      expect((back.x - f.x) * Math.sin(f.ry) + (back.z - f.z) * Math.cos(f.ry)).toBeLessThan(-0.2); // Vorderseite zeigt weg davon
    }
  });

  it('Leuchtenköpfe sitzen über der Leuchtfläche', () => {
    for (const m of ['Laterne', 'Laterne-alt'] as const) {
      const b = streetGeometry(m).boundingBox!;
      expect(b.max.x).toBeGreaterThan(LAMP_HEAD.x + 0.3);
      expect(b.max.y).toBeGreaterThan(LAMP_HEAD.y + 0.1);
    }
  });

  it('filterProps rückt die Bereiche nach und lässt das feine Modell weg, sobald ein Teil fehlt', () => {
    const p = (x: number) => ({ x, y: 0, z: 0, w: 1, h: 1, d: 1, color: 0 }), f = (a: number, b: number): Furniture => ({ model: 'Bank', x: 0, y: 0, z: 0, ry: 0, br: [a, b] });
    const data = { props: [0, 1, 2, 3, 4, 5].map(p), colliders: [], furniture: [f(0, 2), f(3, 6)] };
    filterProps(data, (q) => q.x !== 1);
    expect(data.furniture.map((q) => q.br)).toEqual([[2, 5]]);
  });

  it('ein Aufprall lässt auch das feine Modell verschwinden', () => {
    const world = new ChunkManager(new THREE.Scene(), 1);
    world.update(55, 55, 9);
    const all = (world as unknown as { chunks: Map<string, { meshes: THREE.InstancedMesh[] }> }).chunks;
    const count = (geo: THREE.BufferGeometry) => { let n = 0; const m = new THREE.Matrix4(); for (const c of all.values()) for (const q of c.meshes) if (q.geometry === geo) for (let i = 0; i < q.count; i++) { q.getMatrixAt(i, m); if (m.determinant() !== 0) n++; } return n; };
    const geo = streetGeometry('Bank'), before = count(geo), o = world.collidersNear(55, 55, 300).find((q) => q.bench)!;
    world.smashProps(o.x, o.z, 0.05, 0);
    expect(count(geo)).toBe(before - 1);
    const lamp = world.collidersNear(55, 55, 300).find((q) => q.pole?.kind === 'lamp' && q.r > 0)!, hit = world.smashProps(lamp.x, lamp.z, 0.05).find((s) => s.pole === 'lamp')!;
    expect(hit.model).toHaveLength(1); // der Mast kippt als Ganzes um
  });

  it('Kleines wechselt früher auf die einfache Fassung', () => {
    expect(nearReach(0.75)).toBeLessThan(nearReach(1.86));
    expect(nearReach(0.75)).toBeGreaterThan(12); // sichtbar fein, wenn man davorsteht (Raster `TREE_LOD_STEP`)
  });
});
