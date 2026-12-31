import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createStoryRun, type StoryRunEnv } from './storyRun';
import type { Cmd, StoryCtx, StoryRunner } from './story';

type Fake = { index: number; phase: string; mark: { x: number; z: number; radius: number; text: string } | null; hasTimer: boolean; time: number; objectiveText: string; update: ReturnType<typeof vi.fn>; fail: () => Cmd[] };
const runner = (over: Partial<Fake> = {}): Fake => ({ index: 0, phase: 'idle', mark: null, hasTimer: false, time: 0, objectiveText: '', update: vi.fn(() => []), fail: () => [], ...over });

function setup(over: { story?: Partial<Fake>; side?: Partial<Fake>; missionActive?: boolean; sideOpen?: boolean } = {}) {
  const story = runner(over.story), side = runner(over.side);
  const keysDown: ((e: { code: string }) => void)[] = [];
  const log = { lines: [] as string[], hidden: 0, talking: [] as boolean[], consumed: [] as string[], busy: [] as boolean[], banners: [] as string[] };
  const state = { playing: true, phone: false };
  const env: StoryRunEnv = {
    strands: [{ runner: story as unknown as StoryRunner, marker: new THREE.Group(), color: '#b06bff' }, { runner: side as unknown as StoryRunner, marker: new THREE.Group(), color: '#2fe0c0', open: () => over.sideOpen ?? true }],
    actors: null, shutter: () => false, heist: () => null, loadHeist: vi.fn(),
    heistMarker: new THREE.Group(), mapTargets: [], storyEl: { textContent: '' },
    missionActive: () => over.missionActive ?? false, driving: () => null, flying: () => null, interiorKind: () => null, stars: () => 0,
    groundHeight: () => 0, setQuestBusy: (b) => log.busy.push(b),
    exec: { scene: new THREE.Scene(), vehicles: [], storyVehicles: new Map(), reward: vi.fn(), crime: vi.fn(), banner: (t) => log.banners.push(t), route: vi.fn(), bounty: vi.fn(), driving: () => null, dismount: vi.fn(), choose: (_t, _s, _o, onPick) => onPick(1) },
    ui: { line: (w, t) => log.lines.push(`${w}: ${t}`), hide: () => { log.hidden++; }, talking: (on) => log.talking.push(on) },
    keys: new Set(['KeyW']), onKeyDown: (h) => keysDown.push(h), consume: (c) => log.consumed.push(c),
    playing: () => state.playing, phoneOpen: () => state.phone,
  };
  const run = createStoryRun(env);
  return { env, run, story, side, log, state, press: (code: string) => keysDown.forEach((h) => h({ code })) };
}

describe('Story-Lauf', () => {
  it('Dialog: Zeilen blättern mit E, Tasten werden verschluckt, Ende blendet aus', () => {
    const t = setup();
    t.story.update.mockReturnValueOnce([{ cmd: 'say', lines: [{ who: 'A', text: 'eins' }, { who: 'B', text: 'zwei' }] }]);
    t.run.update(0.1, 0, 0);
    expect(t.log.lines).toEqual(['A: eins']);
    expect(t.env.keys.size).toBe(0);
    expect(t.run.dialogue).not.toBeNull();
    t.press('KeyE');
    expect(t.log.lines).toEqual(['A: eins', 'B: zwei']);
    t.press('KeyE');
    expect(t.run.dialogue).toBeNull();
    expect(t.log.hidden).toBe(1);
    expect(t.log.consumed).toEqual(['KeyE', 'KeyE']);
    t.press('KeyE'); // kein Dialog mehr: nichts verschlucken
    expect(t.log.consumed.length).toBe(2);
  });

  it('Handy offen: E blättert nicht, F3 wird nicht verschluckt', () => {
    const t = setup();
    t.run.run([{ cmd: 'say', lines: [{ who: 'A', text: 'x' }, { who: 'A', text: 'y' }] }]);
    t.state.phone = true;
    t.press('KeyE'); t.press('F3');
    expect(t.run.dialogue?.i).toBe(0);
    expect(t.log.consumed).toEqual(['KeyE']);
    t.state.playing = false;
    t.press('KeyE');
    expect(t.log.consumed.length).toBe(1);
  });

  it('endDialogue schließt ein offenes Gespräch', () => {
    const t = setup();
    t.run.run([{ cmd: 'say', lines: [{ who: 'A', text: 'x' }] }]);
    t.run.endDialogue();
    expect(t.run.dialogue).toBeNull();
    expect(t.log.talking.at(-1)).toBe(false);
  });

  it('aktiver Strang meldet Beschäftigung, zeigt Marker und Ziel; Hauptstory fertig lädt den Bankraub', () => {
    const t = setup({ story: { phase: 'play', mark: { x: 10, z: 0, radius: 8, text: 'Ziel' }, objectiveText: 'Fahr hin', hasTimer: true, time: 12.2 } });
    t.run.update(0.1, 0, 0);
    expect(t.log.busy.at(-1)).toBe(true);
    expect(t.env.strands[0].marker.visible).toBe(true);
    expect(t.env.strands[0].marker.scale.x).toBe(2);
    expect(t.env.mapTargets).toEqual([{ x: 10, z: 0, color: '#b06bff', label: 'Ziel' }]);
    expect(t.env.storyEl.textContent).toBe('Fahr hin · 10 m · 13 s');
    const early = setup({ story: { index: 11 } });
    early.run.update(0.1, 0, 0);
    expect(early.env.loadHeist).not.toHaveBeenCalled();
    const done = setup({ story: { index: 12 } });
    done.run.update(0.1, 0, 0);
    expect(done.env.loadHeist).toHaveBeenCalled(); // auch mitten in der Geschichte, sobald zwölf Kapitel geschafft sind
  });

  it('ein noch gesperrter Strang ruht: kein Lauf, kein Marker', () => {
    const mark = { x: 5, z: 5, radius: 4, text: 'FBI' }, t = setup({ side: { phase: 'offer', mark }, sideOpen: false });
    t.run.update(0.1, 0, 0);
    expect(t.side.update).not.toHaveBeenCalled();
    expect(t.env.strands[1].marker.visible).toBe(false);
    const free = setup({ side: { phase: 'offer', mark } });
    free.run.update(0.1, 0, 0);
    expect(free.env.strands[1].marker.visible).toBe(true);
  });

  it('ein aktiver Strang sperrt den Start der anderen, Antworten gehen an den fragenden Strang', () => {
    const t = setup({ story: { phase: 'play' }, side: { phase: 'offer' } });
    t.run.update(0.1, 0, 0);
    expect((t.side.update.mock.calls[0][1] as StoryCtx).dialogueActive).toBe(true);
    expect((t.story.update.mock.calls[0][1] as StoryCtx).dialogueActive).toBe(false);
    const choose = vi.fn();
    t.run.run([{ cmd: 'choose', title: 'x', text: 'y', options: [] }], { choose } as unknown as StoryRunner);
    expect(choose).toHaveBeenCalledWith(1);
  });

  it('laufende Mission blendet Story-Ziele aus', () => {
    const t = setup({ story: { phase: 'play', mark: { x: 10, z: 0, radius: 8, text: 'Ziel' }, objectiveText: 'Fahr hin' }, missionActive: true });
    t.run.update(0.1, 0, 0);
    expect(t.env.strands[0].marker.visible).toBe(false);
    expect(t.env.mapTargets).toEqual([]);
    expect(t.env.storyEl.textContent).toBe('');
  });
});
