import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { carModel } from '../vehicles/carData';
import { CHUNK_SIZE, generateChunk, type ChunkData } from './city';
import { SpecialScene, specialGeometry } from './specialScene';
import type { Owned, Special } from './specials';
import { TUNNEL_X, TUNNEL_Z, isCityChunk, terrainHeight, tunnelFloorAt } from './terrain';
import './wild';

const chunks: ChunkData[] = [];
for (let cx = -9; cx <= 9; cx++) for (let cz = -9; cz <= 4; cz++) if (!isCityChunk(cx, cz) && (cx + cz) % 2 === 0) chunks.push(generateChunk(cx, cz));
for (const [x, z] of [[-1385, -1626], [1375, 597], [1289, -1187]]) chunks.push(generateChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))); // Dörfer in Hügelland und Wüste, Ruine
const tunnel: Special[] = [];
{ const c = Math.floor(TUNNEL_X / CHUNK_SIZE), k = Math.floor(TUNNEL_Z / CHUNK_SIZE); chunks.push(generateChunk(c, k)); tunnel.push(...chunks.at(-1)!.specials); }
const all = chunks.flatMap((d) => d.specials), of = (m: string) => all.filter((s) => s.model === m);

describe('Umland aus Blender', () => {
  it('jeder Bau kommt vor, hat ein Modell und einfache Teile für die Ferne', () => {
    for (const m of ['Bauernhaus', 'Scheune', 'Silo', 'Traktor', 'Strohballen', 'Strohstapel', 'Weidezaun', 'Windrad', 'Windrad-Rotor', 'Landtankstelle', 'Ruinenwand-A', 'Ruinenwand-B', 'Ruinenwand-C', 'Ruinenhof', 'Dorfhaus-A', 'Dorfhaus-B', 'Dorfhaus-C', 'Lehmhaus-A',
      'Dorfbrunnen', 'Schotterplatz', 'Wandertisch', 'Schutzhuette', 'Abfallkorb', 'Grillstelle', 'Wandertafel', 'Baumstamm', 'Holzmast', 'Holzmast-Trafo', 'Stromleitung', 'Tunnelportal', 'Tunnelstueck']) { expect(carModel(m), m).toBeTruthy(); expect(of(m).length, m).toBeGreaterThan(0); }
    for (const d of chunks) { const used = new Set([...d.props, ...d.buildings].map((o) => (o as Owned).sp)); expect(d.specials.filter((s) => !used.has(s)).map((s) => s.model)).toEqual([]); }
  });

  it('die Röhre schließt lückenlos an, folgt der Fahrbahn und bleibt frei', () => {
    const parts = tunnel.filter((s) => s.model === 'Tunnelstueck').sort((a, b) => a.z - b.z);
    expect(parts.length).toBe(17); expect(tunnel.filter((s) => s.model === 'Tunnelportal').length).toBe(2);
    for (const s of parts) for (const z of [-4.9, 0, 4.9]) expect(Math.abs(s.y - Math.sin(s.tilt!) * z - tunnelFloorAt(TUNNEL_X, s.z + z)!)).toBeLessThan(0.03);
    for (const [m, half, top] of [['Tunnelstueck', 4.7, 4.9], ['Tunnelportal', 4.7, 4.3]] as const) {
      const p = specialGeometry(m).attributes.position; let bad = 0;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < half && p.getY(i) > 0.1 && p.getY(i) < top) bad++;
      expect(bad, m).toBe(0);
    }
  });

  it('Drähte enden am nächsten Mast und hängen hoch über dem Gelände', () => {
    for (const s of of('Stromleitung')) {
      const end = { z: s.z + 62 * s.sz! * Math.cos(s.tilt!), y: s.y - 62 * s.sz! * Math.sin(s.tilt!) };
      expect(end.z - s.z).toBeCloseTo(62, 1); expect(end.y).toBeCloseTo(terrainHeight(s.x, s.z + 62) + 8.35, 1);
      for (let t = 0.1; t < 1; t += 0.1) expect(s.y + (end.y - s.y) * t - 5 * t * (1 - t) - terrainHeight(s.x, s.z + 62 * t)).toBeGreaterThan(2.5);
    }
  });

  it('kein Baum und kein Fels steht im Bauplatz', () => {
    for (const d of chunks) for (const s of d.specials) if (/^(Bauernhaus|Scheune|Landtankstelle|Dorfhaus|Lehmhaus)/.test(s.model)) expect(d.trees.filter((t) => Math.hypot(t.x - s.x, t.z - s.z) < 3).length, s.model).toBe(0);
  });

  it('Windräder drehen sich, alles andere steht still', () => {
    const scene = new THREE.Scene(), show = new SpecialScene(scene), rotor = of('Windrad-Rotor')[0], tower = of('Windrad')[0], near = [rotor, tower];
    const mesh = show.group.children[0] as THREE.BatchedMesh, at = (i: number) => mesh.getMatrixAt(i, new THREE.Matrix4()).toArray().join();
    show.update(near, 0.016); const a = [at(0), at(1)];
    show.update(near, 0.1); const b = [at(0), at(1)];
    show.update(near, 0); expect([at(0), at(1)]).toEqual(b);
    expect(a.filter((m, i) => m !== b[i]).length).toBe(1);
  });
});
