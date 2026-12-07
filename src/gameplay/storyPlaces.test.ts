import { describe, expect, it } from 'vitest';
import { cellPos, StoryRunner, type StoryCtx } from './story';
import { CHAPTERS } from './chapters';
import { CHUNK_SIZE, generateChunk } from '../world/city';

const near = (x: number, z: number, kind: string) => {
  const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
    if (generateChunk(cx + a, cz + b).shops.some((s) => s.kind === kind && Math.hypot(s.x - x, s.z - z) < 2)) return true;
  }
  return false;
};

describe('Story: neue Orte', () => {
  it('jedes enter-Ziel liegt an einer echten Ladentür dieser Art', () => {
    const list = CHAPTERS.flatMap((c) => c.objectives.filter((o) => o.type === 'enter'));
    expect(list.length).toBeGreaterThanOrEqual(5);
    for (const o of list) if (o.type === 'enter') { const p = cellPos(o); expect(near(p.x, p.z, o.kind), `${o.kind} ${p.x},${p.z}`).toBe(true); }
  });
  it('Reihenfolge der neuen Kapitel und gültige Fahrzeug-Tags', () => {
    expect(CHAPTERS.slice(7).map((c) => c.id)).toEqual(['makler', 'fluss', 'abflug', 'kaserne', 'fracht']);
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
