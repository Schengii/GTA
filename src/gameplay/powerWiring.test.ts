import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBlackout } from './blackout';
import { createPowerWorks, REPAIR_DELAY, SABOTAGE_TIME, TRAFO_HITS } from './powerWiring';
import type { Vehicle } from '../vehicles/vehicle';
import { CABINET, GATE, TRANSFORMERS, plantColliders } from '../world/powerPlant';
import { inRampZone } from '../world/ramps';
import { pillarSpots, ringLine } from '../world/ringLine';
import { generateChunk } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { PLANT, isCityChunk, terrainHeight, plantY } from '../world/terrain';

function setup() {
  const grid = { out: false }, blackout = createBlackout(() => 0.5, grid), scene = new THREE.Scene(), vehicles: Vehicle[] = [];
  const state = { at: { x: CABINET.x, z: CABINET.z + 2 }, pressed: false, hint: '', banners: [] as string[], offenses: 0 };
  const works = createPowerWorks({
    scene, vehicles, blackout, hooks: { spark: () => {} }, steam: () => {},
    foot: () => state.at, player: () => state.at, pressed: () => state.pressed,
    hint: (t) => { state.hint = t; }, banner: (t) => { state.banners.push(t); }, offense: () => { state.offenses++; },
  });
  const run = (sec: number) => { for (let i = 0; i < sec / 0.1; i++) works.update(0.1, null); };
  const sabotage = () => { state.pressed = true; works.update(0.1, null); state.pressed = false; run(SABOTAGE_TIME + 0.2); };
  return { grid, blackout, works, state, run, sabotage, vehicles };
}

describe('E-Werk', () => {
  it('liegt östlich außerhalb der Stadt auf ebenem Grund, mit offenem Tor vor der Schaltanlage', () => {
    expect(isCityChunk(Math.floor(PLANT.x0 / CHUNK_SIZE), Math.floor(PLANT.z0 / CHUNK_SIZE))).toBe(false);
    expect(terrainHeight(CABINET.x, CABINET.z)).toBeCloseTo(plantY(), 1);
    const inGate = plantColliders().filter((c) => c.z > CABINET.z + 2 && c.z < PLANT.z1 + 1 && c.x > GATE.x0 + 1.5 && c.x < GATE.x1 - 1.5);
    expect(inGate).toEqual([]);
    const data = generateChunk(Math.floor(CABINET.x / CHUNK_SIZE), Math.floor(CABINET.z / CHUNK_SIZE));
    expect(data.colliders.some((c) => Math.abs(c.x - CABINET.x) < 0.1 && Math.abs(c.z - CABINET.z) < 0.1)).toBe(true);
    expect(data.trees.some((t) => t.x > PLANT.x0 && t.x < PLANT.x1 && t.z > PLANT.z0 && t.z < PLANT.z1)).toBe(false);
  });

  it('E an der Schaltanlage: Strom aus, bis die Handwerker da waren', () => {
    const s = setup();
    s.run(0.2);
    expect(s.state.hint).toContain('E: Schaltanlage');
    s.sabotage();
    expect(s.grid.out).toBe(true);
    expect(s.state.offenses).toBe(1);
    s.blackout.update(10_000); // der Zufallsausfall beendet das nicht
    expect(s.grid.out).toBe(true);
    s.run(REPAIR_DELAY + 2);
    expect(s.vehicles.length).toBe(1);
    expect(s.works.crew.active).not.toBeNull();
    let t = 0;
    while (s.blackout.out && t++ < 1500) s.run(0.1);
    expect(s.grid.out).toBe(false);
    expect(s.state.banners.at(-1)).toContain('REPARIERT');
    expect(t * 0.1).toBeLessThan(140);
  });

  it('wer weggeht, bricht die Manipulation ab', () => {
    const s = setup();
    s.state.pressed = true; s.works.update(0.1, null); s.state.pressed = false;
    s.state.at = { x: CABINET.x + 20, z: CABINET.z };
    s.run(SABOTAGE_TIME + 1);
    expect(s.grid.out).toBe(false);
  });

  it('neues Spiel während der Reparatur räumt Wagen und Arbeiter ab', () => {
    const s = setup();
    s.sabotage();
    s.run(REPAIR_DELAY + 2);
    s.blackout.reset();
    s.run(0.2);
    expect(s.vehicles.length).toBe(0);
    expect(s.works.crew.active).toBeNull();
  });
});

describe('E-Werk und Stunt-Rampen', () => {
  it('weder Werk noch Masten noch Ringbahn-Aufgänge stehen im Anlauf oder in der Landezone', () => {
    expect(plantColliders().filter((c) => inRampZone(c.x, c.z))).toEqual([]);
    expect(ringLine().stations.filter((s) => inRampZone(s.ex, s.ez))).toEqual([]);
    expect(pillarSpots().filter((p) => inRampZone(p.x, p.z))).toEqual([]);
  });
});

describe('E-Werk: Trafos, Wachmann und Personal', () => {
  it('vier Treffer zerstören einen Trafo: Strom aus, bis die Handwerker da waren', () => {
    const s = setup();
    s.run(0.2);
    for (let i = 0; i < TRAFO_HITS - 1; i++) s.works.marks()[0].hit();
    expect(s.grid.out).toBe(false);
    s.works.marks()[0].hit();
    expect(s.works.trafoBroken(0)).toBe(true);
    expect(s.works.marks().length).toBe(2);
    expect(s.grid.out).toBe(true);
    expect(s.state.offenses).toBe(1);
    s.state.at = { x: 0, z: 0 }; // weit weg: das Sicherheitsnetz repariert
    s.run(200);
    expect(s.grid.out).toBe(false);
    expect(s.works.trafoBroken(0)).toBe(false);
  });

  it('eine Explosion am Umspannwerk zerstört die Trafos, eine weit weg nicht', () => {
    const s = setup();
    s.works.blast(CABINET.x - 200, CABINET.z);
    expect(s.grid.out).toBe(false);
    s.works.blast(TRANSFORMERS[1].x, TRANSFORMERS[1].z);
    expect(s.grid.out).toBe(true);
  });

  it('der Wachmann sieht nur, was vor ihm liegt, und liegend gar nichts', () => {
    const s = setup();
    s.run(0.1);
    const guard = s.works.staff.people[0], a = guard.h.group.rotation.y;
    const front = { x: guard.x + Math.sin(a) * 10, z: guard.z + Math.cos(a) * 10 };
    expect(s.works.staff.guardSees(front.x, front.z)).toBe(true);
    expect(s.works.staff.guardSees(guard.x - Math.sin(a) * 10, guard.z - Math.cos(a) * 10)).toBe(false);
    s.works.foes()[0].hit(500);
    expect(s.works.staff.guardSees(front.x, front.z)).toBe(false);
  });

  it('das Personal bleibt auf dem Werksgelände und lässt sich treffen', () => {
    const s = setup();
    s.run(90);
    for (const p of s.works.staff.people) {
      expect(p.x > PLANT.x0 && p.x < PLANT.x1 && p.z > PLANT.z0 && p.z < PLANT.z1).toBe(true);
    }
    expect(s.works.foes().length).toBe(4);
    s.works.foes()[1].hit(500);
    expect(s.works.foes().length).toBe(3);
  });
});
