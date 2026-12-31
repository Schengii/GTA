import { describe, expect, it } from 'vitest';
import { cellPos, StoryRunner, type GangMember, type StoryCtx } from './story';
import { CHAPTERS, fbiChapters, sideChapters } from './chapters';
import { landStrands } from './landJobs';
import { propertyPos } from './home';
import { groundOf } from './floors';
import { CHUNK_SIZE, generateChunk } from '../world/city';
import { VEHICLE_SPECS, type Vehicle } from '../vehicles/vehicle';
import { carGap } from './storyActors';
import { PIER_LEN, PIER_X, PIER_Z } from '../world/terrain';

const ALL = [...CHAPTERS, ...sideChapters({ doorOf: (id) => propertyPos(id).door, PIER_X, PIER_Z, PIER_LEN }), ...fbiChapters(), ...landStrands().flatMap((s) => s.chapters)];

const near = (x: number, z: number, kind: string) => {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
    if (generateChunk(cx + a, cz + b).shops.some((s) => s.kind === kind && Math.hypot(s.x - x, s.z - z) < 2)) return true;
  }
  return false;
};

/** Steht ein Kreis in einem Haus, einer Mauer oder an einem Mast? Aus den Chunk-Daten, wie `ChunkManager.pushOutCircle`. */
const chunkCache = new Map<string, ReturnType<typeof generateChunk>>();
function blocked(x: number, z: number, r: number): boolean {
  for (let cx = Math.floor((x - 40) / CHUNK_SIZE); cx <= Math.floor((x + 40) / CHUNK_SIZE); cx++) for (let cz = Math.floor((z - 40) / CHUNK_SIZE); cz <= Math.floor((z + 40) / CHUNK_SIZE); cz++) {
    const key = `${cx},${cz}`, d = chunkCache.get(key) ?? generateChunk(cx, cz);
    chunkCache.set(key, d);
    if (d.colliders.some((c) => c.r > 0 && Math.hypot(c.x - x, c.z - z) < c.r + r)) return true;
    if (d.buildings.some((b) => Math.hypot(Math.max(0, Math.abs(b.x - x) - b.w / 2), Math.max(0, Math.abs(b.z - z) - b.d / 2)) < r)) return true;
  }
  return false;
}

describe('Story: neue Orte', () => {
  it('jedes enter-Ziel liegt an einer echten Ladentür dieser Art', () => {
    const list = ALL.flatMap((c) => c.objectives.filter((o) => (o.type === 'enter' || o.type === 'hold') && o.kind !== 'house'));
    expect(list.length).toBeGreaterThanOrEqual(10);
    for (const o of list) if (o.type === 'enter' || o.type === 'hold') { // obere Stockwerke: die Haustür des Erdgeschosses
      const p = cellPos(o), kind = o.kind as Parameters<typeof groundOf>[0], door = groundOf(kind) ?? kind;
      expect(near(p.x, p.z, door), `${o.kind} ${p.x},${p.z}`).toBe(true);
    }
  });
  it('Wachen, Gegner, Rundgänge, Deckungswagen und Ziele stehen auf freiem Boden', () => {
    const bad: string[] = [];
    expect(blocked(-112, 330, 8)).toBe(true); // Mauer des Schrottplatzes: die Prüfung sieht Hindernisse
    const free = (what: string, x: number, z: number, r: number) => { if (blocked(x, z, r)) bad.push(`${what} (${x.toFixed(1)}, ${z.toFixed(1)})`); };
    for (const c of ALL) for (const o of c.objectives) {
      const gang: readonly GangMember[] = 'gang' in o && o.gang ? o.gang : [];
      if (!gang.length || !('x' in o || 'ci' in o)) continue;
      const p = cellPos(o);
      if (o.type === 'sneak') free(`${c.id} Ziel`, p.x, p.z, 0.5);
      for (const m of gang) {
        free(`${c.id} Figur`, m.x, m.z, 0.45);
        expect(gang.some((q) => q !== m && Math.hypot(q.x - m.x, q.z - m.z) < 0.9), `${c.id}: zwei Figuren auf ${m.x}, ${m.z}`).toBe(false);
        for (const [i, w] of (m.walk ?? []).entries()) { // jede Teilstrecke des Rundgangs
          const from = i ? m.walk![i - 1] : m, n = Math.ceil(Math.hypot(w.x - from.x, w.z - from.z) / 0.5);
          for (let k = 0; k <= n; k++) free(`${c.id} Rundgang`, from.x + ((w.x - from.x) * k) / Math.max(1, n), from.z + ((w.z - from.z) * k) / Math.max(1, n), 0.4);
        }
      }
      if (o.type === 'fight') for (const v of o.cars ?? []) {
        const len = VEHICLE_SPECS[v.spec].length / 2 - 1;
        for (const s of [-len, 0, len]) free(`${c.id} Wagen`, v.x + Math.sin(v.h) * s, v.z + Math.cos(v.h) * s, 1);
        const car = { x: v.x, z: v.z, heading: v.h, spec: VEHICLE_SPECS[v.spec] } as Vehicle;
        for (const m of gang) if (carGap(car, m.x, m.z) < 0.4) bad.push(`${c.id}: Figur im Wagen ${m.x}, ${m.z}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('Start- und Zielorte zu Fuß sind erreichbar (nicht in einem Haus)', () => {
    const bad: string[] = [];
    const check = (what: string, x: number, z: number, reach: number) => {
      for (let a = 0; a < 8; a++) if (!blocked(x + Math.sin(a * 0.785) * reach * 0.6, z + Math.cos(a * 0.785) * reach * 0.6, 0.45)) return;
      bad.push(`${what} (${x}, ${z})`);
    };
    for (const c of ALL) {
      const s = cellPos(c.start);
      check(`${c.id} Start`, s.x, s.z, 4);
      for (const o of c.objectives) {
        if (o.type === 'goto' || o.type === 'deliver') { const p = cellPos(o); check(`${c.id} ${o.type}`, p.x, p.z, o.radius); }
        if (o.type === 'tail' || o.type === 'escort') { const p = cellPos(o.to); check(`${c.id} ${o.type}`, p.x, p.z, 4); }
      }
    }
    expect(bad).toEqual([]);
  });
  it('Reihenfolge der neuen Kapitel und gültige Fahrzeug-Tags', () => {
    expect(CHAPTERS.slice(7).map((c) => c.id)).toEqual(['makler', 'fluss', 'abflug', 'kaserne', 'fracht', 'schatten', 'rico', 'nest', 'geleit', 'dante']);
    const tags = CHAPTERS.flatMap((c) => c.objectives.flatMap((o) => ('tag' in o ? [o.tag] : [])));
    const steal = tags.filter((t) => t.startsWith('sedan'));
    expect(steal).toContain('sedan3');
  });
  it('Flugziele brauchen ein Flugzeug: ohne fliegen kein Fortschritt', () => {
    const r = new StoryRunner(9, CHAPTERS); // Kapitel 10
    const s = cellPos(r.chapter!.start);
    const ctx = (over: Partial<StoryCtx>): StoryCtx => ({ px: s.x, pz: s.z, drivingTag: null, stars: 0, wrecked: () => false, tagPos: () => null, dialogueActive: false, ...over });
    r.update(0.1, ctx({})); r.update(0.1, ctx({ dialogueActive: true })); r.update(0.1, ctx({}));
    const obj = () => (r as unknown as { obj: number }).obj;
    r.update(0.1, ctx({ interiorKind: 'tower' })); r.update(0.1, ctx({ interiorKind: 'hangar' }));
    expect(obj()).toBe(2);
    r.update(0.1, ctx({ altitude: 500 })); expect(obj()).toBe(2); // nicht im Flugzeug
    r.update(0.1, ctx({ flying: true, altitude: 5 })); expect(obj()).toBe(3);
    r.update(0.1, ctx({ flying: true, altitude: 30 })); expect(obj()).toBe(3);
    r.update(0.1, ctx({ flying: true, altitude: 80 })); expect(obj()).toBe(4);
    r.update(0.1, ctx({ px: 3112, pz: 115, flying: false })); expect(obj()).toBe(4); // zu Fuß zählt nicht
    r.update(0.1, ctx({ px: 3112, pz: 115, flying: true })); expect(obj()).toBe(5);
  });
});

describe('Story vor dem Nachladen der Kapitel', () => {
  it('ruht, behält den gespeicherten Fortschritt und startet danach an der richtigen Stelle', () => {
    const r = new StoryRunner(4);
    expect(r.ready).toBe(false);
    expect(r.progress).toBe(4); // Autosave überschreibt den Stand nicht mit 0
    expect(r.update(0.1, {} as StoryCtx)).toEqual([]);
    expect(r.objectiveText).toBe('');
    r.setChapters(CHAPTERS);
    expect(r.ready).toBe(true);
    expect(r.chapter!.id).toBe(CHAPTERS[4].id);
    expect(r.phase).toBe('offer');
  });
});
