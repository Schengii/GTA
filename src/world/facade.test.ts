import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { patchBuildingMaterial } from '../render/materials';
import { carModel } from '../vehicles/carData';
import { generateChunk, SHOP_ROW_Y, SIDEWALK_H, type ChunkData } from './city';
import { BALCONY_SHARE, NOMINAL, REACH_OF, facadeWalls, raster, type FacadeModel, type Part } from './facade';
import { facadeGeometry } from './facadeScene';
import { MANSARD_H, houseSeed, houseStyle } from './houseLook';
import { isCityChunk } from './terrain';

const chunks: ChunkData[] = [];
for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) if (isCityChunk(cx, cz)) chunks.push(generateChunk(cx, cz));
const walls = chunks.map((d) => facadeWalls({ ...d, boxes: d.buildings, posters: d.labels.filter((l) => l.style === 'poster') }));
const box = new Map((Object.keys(REACH_OF) as FacadeModel[]).map((m) => { const g = facadeGeometry(m); g.computeBoundingBox(); return [m, g.boundingBox!]; }));
/** Weltpunkt eines Teils: u nach rechts, o nach außen. */
const at = (p: Part, u: number, o: number) => ({ x: p.x + u * Math.cos(p.ry) + o * Math.sin(p.ry), z: p.z - u * Math.sin(p.ry) + o * Math.cos(p.ry) });
const show = (p: Part) => `${p.m} ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`;

it('Portionen ergeben zusammen dieselben Wände wie der Chunk am Stück', () => {
  const src = { ...chunks[0], boxes: chunks[0].buildings, posters: chunks[0].labels.filter((l) => l.style === 'poster') }, key = (w: ReturnType<typeof facadeWalls>[number]) => JSON.stringify(w);
  expect([0, 1, 2, 3, 4, 5].flatMap((k) => facadeWalls(src, k, 6)).map(key).sort()).toEqual(facadeWalls(src).map(key).sort());
});

describe('Fassadenteile aus Blender', () => {
  it('rechnen mit denselben Zahlen wie der Wand-Shader', () => {
    const mat = patchBuildingMaterial(new THREE.MeshLambertMaterial()), sh = { ...THREE.ShaderLib.lambert, uniforms: { ...THREE.ShaderLib.lambert.uniforms } };
    const pen = new Proxy({}, { get: () => () => ({ width: 1 }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) }); // Ladennamen werden auf eine Zeichenfläche geschrieben
    mat.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    vi.unstubAllGlobals();
    const src = sh.fragmentShader;
    for (const s of ['374761393', '668265263', '1274126177', `houseSeeds(vBC.xz, vec4(0.0, 31.0, 57.0, 63.0))`, `seeds.w < ${BALCONY_SHARE}`, 'style == 1 && !named ? 3.3 : 4.2', 'flH * 0.75, flH * 1.34', `vBC.y - ${SHOP_ROW_Y}`]) expect(src, s).toContain(s);
    const b = { x: 12, z: 36, w: 20, d: 18, h: 24, y: SHOP_ROW_Y, named: true }, R = raster(b, 20);
    expect(R.ground + R.rows * R.flH).toBeLessThanOrEqual(R.top);
    expect(R.nb * R.bw).toBeCloseTo(R.span);
  });

  it('haben die Nennmaße, mit denen sie gestreckt werden', () => {
    for (const [m, [w, h]] of Object.entries(NOMINAL) as [FacadeModel, readonly number[]][]) {
      const b = box.get(m)!;
      for (const [is, want] of [[b.max.x - b.min.x, w], [b.max.y - b.min.y, h]]) { // Läden, Giebel und Bänke dürfen überstehen
        expect(is, m).toBeGreaterThan(want * 0.8);
        expect(is, m).toBeLessThan(want + 1.5);
      }
    }
  });

  it('schmücken jedes gewöhnliche Haus', () => {
    let bare = 0, houses = 0;
    chunks.forEach((d, i) => {
      for (const b of d.buildings) if (b.row && b.h > 5) { houses++; if (!walls[i].some((w) => Math.abs(w.x - b.x) < b.w / 2 + 0.1 && Math.abs(w.z - b.z) < b.d / 2 + 0.1 && w.parts.length > 2)) bare++; }
    });
    expect(houses).toBeGreaterThan(300);
    expect(bare).toBe(0);
    const used = new Set(walls.flat().flatMap((w) => w.parts.map((p) => p.m)));
    expect((Object.keys(REACH_OF) as FacadeModel[]).filter((m) => !used.has(m))).toEqual([]);
  });

  it('ragen in Kopfhöhe nicht auf den Gehweg', () => {
    const bad = walls.flat().flatMap((w) => w.parts).filter((p) => { const b = box.get(p.m)!; return p.y + b.min.y * p.sy < SIDEWALK_H + 2.1 && b.max.z * p.sz > 0.45; });
    // Vordächer und Lampen hängen an Eingängen, ihre Unterkante liegt über 2,1 m; Stufe und Kellerrost am Hof sind höchstens 0,11 m hoch
    const low = new Set(['Hauseingang', 'Hausportal', 'Hoftuer', 'Hoffenster']);
    expect(bad.filter((p) => !low.has(p.m)).map(show)).toEqual([]);
    for (const m of ['Hoftuer', 'Hoffenster']) for (const { g } of carModel(m)!.parts) { const q = g.attributes.position; for (let i = 0; i < q.count; i++) if (q.getZ(i) > 0.3) expect(q.getY(i) < 0.12 || q.getY(i) > 2.1).toBe(true); }
  });

  it('halten Ladentüren frei', () => {
    const bad: string[] = [];
    chunks.forEach((d, i) => {
      for (const s of d.shops) for (const w of walls[i]) {
        if (Math.abs(w.nx - s.nx) + Math.abs(w.nz - s.nz) > 0.1 || Math.hypot(w.x - s.x, w.z - s.z) > w.r + 4) continue;
        for (const p of w.parts) {
          const b = box.get(p.m)!, dx = p.x - s.x, dz = p.z - s.z, a = Math.abs(dx * s.nz - dz * s.nx), o = dx * s.nx + dz * s.nz;
          if (p.y + b.min.y * p.sy < SIDEWALK_H + 2.2 && a < 0.8 + (b.max.x - b.min.x) / 2 * Math.abs(p.sx) && o > -1.5 && o < 1) bad.push(`${show(p)} vor ${s.kind}`);
        }
      }
    });
    expect(bad).toEqual([]);
  });

  it('stecken nicht in Nachbarhäusern', () => {
    const bad: string[] = [];
    chunks.forEach((d, i) => {
      for (const p of walls[i].flatMap((w) => w.parts)) if (/^(Balkon|Erker|Feuerleiter|Ladenmarkise)/.test(p.m) && p.sz > 0.5) {
        const q = at(p, 0, 0.8), y = p.y + 0.4;
        if (d.buildings.some((b) => Math.abs(q.x - b.x) < b.w / 2 && Math.abs(q.z - b.z) < b.d / 2 && y > (b.y ?? SIDEWALK_H) && y < (b.y ?? SIDEWALK_H) + b.h)) bad.push(show(p));
      }
    });
    expect(bad).toEqual([]);
  });

  it('setzen Mansarddächer bündig auf Altbauten', () => {
    const list = chunks.flatMap((d) => d.gables.filter((g) => g.mansard).map((g) => ({ g, b: d.buildings.find((b) => Math.abs(b.x - g.x) < 0.01 && Math.abs(b.z - g.z) < 0.01)! })));
    expect(list.length).toBeGreaterThan(10);
    for (const { g, b } of list) {
      expect(g.h).toBe(MANSARD_H);
      expect(g.y).toBeCloseTo(SIDEWALK_H + b.h, 1);
      expect(houseStyle(b.h + SIDEWALK_H, houseSeed(b.x, b.z))).toBe(2);
    }
  });
});
