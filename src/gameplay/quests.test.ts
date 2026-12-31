import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createQuests, parseQuest, type QuestEnv, type QuestSave } from './quests';
import { CHAPTERS, FBI_AFTER, HEIST_AFTER } from './chapters';
import { cellPos } from './story';

function setup(saved: QuestSave) {
  const banners: string[] = [], mapTargets: QuestEnv['mapTargets'] = [], storyEl = { textContent: '' as string | null }, scene = new THREE.Scene();
  let state = { stars: 0, interior: null as string | null };
  const vehicles: QuestEnv['exec']['vehicles'] = [], dialog = { text: '' };
  let down: ((e: { code: string }) => void) | null = null;
  const env: QuestEnv = {
    saved, side: { doorOf: () => ({ x: 0, z: 0 }), PIER_X: 980, PIER_Z: 1062, PIER_LEN: 86 }, scene, marker: () => new THREE.Group(), heist: () => null, loadHeist: vi.fn(),
    mapTargets, storyEl, missionActive: () => false, driving: () => null, flying: () => null, interiorKind: () => state.interior, stars: () => state.stars, groundHeight: () => 0, setQuestBusy: vi.fn(), shutter: () => false,
    exec: { scene, vehicles, storyVehicles: new Map(), reward: vi.fn(), crime: vi.fn(), banner: (t) => banners.push(t), route: vi.fn(), bounty: vi.fn(), driving: () => null, dismount: vi.fn(), choose: vi.fn() },
    ui: { line: (_w, t) => { dialog.text = t; }, hide: () => { dialog.text = ''; }, talking: vi.fn() }, keys: new Set(), onKeyDown: (h) => { down = h; }, consume: vi.fn(), playing: () => true, phoneOpen: () => false,
    actorEnv: { scene, vehicles, world: null, player: () => ({ x: 0, y: 0, z: 0 }), playerCar: () => null, crouched: () => false, groundHeight: () => 0, blocked: () => false, sees: () => false, canBeShot: () => false, hurt: vi.fn(), shot: vi.fn(), sparks: vi.fn(), banner: (t) => banners.push(t), xp: vi.fn(), ranOver: vi.fn(), rnd: () => 0.5 },
  };
  const q = createQuests(env);
  return { q, env, banners, mapTargets, storyEl, dialog, state, enter: () => down!({ code: 'Enter' }) };
}

describe('Zusatzfelder im Spielstand', () => {
  it('Unbekanntes und Kaputtes fällt weg', () => {
    const empty = { fbi: 0, land: {}, mids: { story: undefined, side: undefined, fbi: undefined }, choices: {} };
    for (const raw of [undefined, null, 5, 'x', [], { fbi: -3 }, { fbi: NaN, mids: 7, choices: 'nein' }, { land: { hof: 'x', dorf: -1, mond: 4 } }, { mids: { story: { o: 1, x: 'a', z: 2 }, side: { o: 0, x: 1, z: 1 }, fbi: { o: 99, x: 1, z: 1 } }, choices: { a: 5 } }]) expect(parseQuest(raw)).toEqual(empty);
    expect(parseQuest({ fbi: 3.7, mids: { fbi: { o: 2, x: 5, z: 6, extra: 1 } }, choices: { rico: 'fbi' } })).toEqual({ fbi: 3, land: {}, mids: { story: undefined, side: undefined, fbi: { o: 2, x: 5, z: 6 } }, choices: { rico: 'fbi' } });
  });
  it('Rundlauf: gespeicherter Stand kommt gleich wieder heraus', () => {
    const saved: QuestSave = { story: 14, side: 30, quest: { fbi: 2, land: { hof: 3, hafen: 1 }, mids: { story: { o: 1, x: -119, z: 339 } }, choices: { rico: 'laufen' } } };
    expect(setup(JSON.parse(JSON.stringify(saved))).q.save()).toEqual(saved);
  });
  it('alte Spielstände bleiben unverändert klein', () => {
    expect(setup({ story: 3, side: 5 }).q.save()).toEqual({ story: 3, side: 5 });
  });
});

describe('Stränge', () => {
  it('das FBI meldet sich nach Kapitel sieben, der Bankraub ist nach zwölf frei', () => {
    const early = setup({ story: FBI_AFTER - 1, side: 0 });
    early.q.update(0.1, 0, 0);
    expect(early.mapTargets.map((m) => m.color)).toEqual(['#b06bff', '#2fe0c0']);
    expect(early.q.heistOpen).toBe(false);
    early.q.story.index = FBI_AFTER;
    early.q.update(0.1, 0, 0); early.q.update(0.1, 0, 0);
    expect(early.banners.filter((b) => b.includes('FBI')).length).toBe(1); // nur einmal
    expect(early.mapTargets.map((m) => m.color)).toContain('#4a8cff');
    const late = setup({ story: HEIST_AFTER, side: 0 });
    late.q.update(0.1, 0, 0);
    expect(late.banners).toEqual([]); // beim Laden keine Meldung
    expect(late.q.heistOpen).toBe(true);
    expect(late.env.loadHeist).toHaveBeenCalled();
  });
  it('Ausweis nach dem ersten FBI-Auftrag', () => {
    expect(setup({ story: 9, side: 0 }).q.pass).toBe(false);
    expect(setup({ story: 9, side: 0, quest: { fbi: 1 } }).q.pass).toBe(true);
  });
  it('Umland-Aufträge gibt es nur an ihrer Tafel, ein begonnener bleibt offen', () => {
    const t = setup({ story: 0, side: 0 }), hof = t.q.land.find((s) => s.id === 'hof')!, green = () => t.mapTargets.filter((m) => m.color === '#7ed957');
    t.q.update(0.1, 0, 0);
    expect(green()).toHaveLength(0);
    t.q.update(0.1, hof.x + 100, hof.z);
    expect(green()).toHaveLength(1);
    expect(t.q.contacts(hof.x + 20, hof.z).map((c) => c.who)).toContain('Bäuerin Lind');
    t.q.update(0.1, hof.x, hof.z);
    for (let i = 0; i < hof.chapters[0].intro.length; i++) t.enter();
    t.q.update(0.1, hof.x, hof.z); t.q.update(0.1, hof.x, hof.z);
    expect(hof.runner.phase).toBe('play');
    t.q.update(0.1, 0, 0);
    expect(green()).toHaveLength(1); // weit weg: der Auftrag läuft weiter
    expect(t.q.look('Bäuerin Lind')).toBeTruthy();
  });
  it('Folgen der Entscheidung über Dante', () => {
    const perks = (dante?: string) => setup({ story: 17, side: 0, quest: dante ? { choices: { dante } } : undefined }).q.perks;
    expect(perks()).toEqual({ cool: 1, guns: 1 });
    expect(perks('geld')).toEqual({ cool: 1, guns: 1 });
    expect(perks('fbi').cool).toBeGreaterThan(1);
    expect(perks('voss').guns).toBeLessThan(1);
  });
  it('Gespräch, Ziel und Scheitern: das Gespräch endet, der Auftrag beginnt neu', () => {
    const t = setup({ story: 0, side: 0 }), s = cellPos(CHAPTERS[0].start);
    t.q.update(0.1, s.x, s.z);
    expect(t.dialog.text).toBe(CHAPTERS[0].intro[0].text);
    for (let i = 0; i < CHAPTERS[0].intro.length; i++) t.enter();
    expect(t.q.run.dialogue).toBeNull();
    t.q.update(0.1, s.x, s.z); t.q.update(0.1, s.x, s.z);
    expect(t.q.story.phase).toBe('play');
    expect(t.storyEl.textContent).not.toBe('');
    t.q.fail();
    expect(t.q.story.phase).toBe('offer');
    expect(t.banners.some((b) => b.includes('GESCHEITERT'))).toBe(true);
  });
  it('Auftraggeber stehen nur bei freien Strängen', () => {
    const s = { x: -100, z: -149 }, who = (story: number) => setup({ story, side: 0 });
    const early = who(1); early.q.update(0.1, s.x + 20, s.z);
    expect(early.q.contacts(s.x + 20, s.z).some((c) => c.who === 'Agentin Kern')).toBe(false);
    const late = who(FBI_AFTER); late.q.update(0.1, s.x + 20, s.z);
    expect(late.q.contacts(s.x + 20, s.z).some((c) => c.who === 'Agentin Kern')).toBe(true);
  });
});
