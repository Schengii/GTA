import { describe, expect, it } from 'vitest';
import { TUTORIAL_KEY, TUTORIAL_PAGES, isFrozen, markTutorialSeen, nextState, penaltyPreview, tutorialSeen, type GameEvent, type GameState } from './menus';

describe('Zustandsmaschine', () => {
  const run = (s: GameState, ...ev: GameEvent[]) => ev.reduce((st, e) => nextState(st, e), s);

  it('Start, Pause, Weiter, Tod, Respawn', () => {
    expect(run('menu', 'start')).toBe('playing');
    expect(run('playing', 'pause')).toBe('paused');
    expect(run('paused', 'resume')).toBe('playing');
    expect(run('playing', 'die')).toBe('dead');
    expect(run('dead', 'respawn')).toBe('playing');
  });

  it('Karte öffnet aus Spiel und Pause und kehrt ins Spiel zurück', () => {
    expect(run('playing', 'map')).toBe('map');
    expect(run('paused', 'map')).toBe('map');
    expect(run('map', 'closeMap')).toBe('playing');
    expect(run('map', 'resume')).toBe('playing');
  });

  it('Hauptmenü nur aus Pause oder Tod; ungültige Ereignisse ändern nichts', () => {
    expect(run('paused', 'menu')).toBe('menu');
    expect(run('dead', 'menu')).toBe('menu');
    expect(run('playing', 'menu')).toBe('playing');
    expect(run('menu', 'pause')).toBe('menu');
    expect(run('dead', 'pause')).toBe('dead');
    expect(run('menu', 'die')).toBe('menu');
    expect(run('paused', 'respawn')).toBe('paused');
    expect(run('dead', 'map')).toBe('dead');
  });

  it('Nur im Zustand "playing" läuft die Welt', () => {
    expect(isFrozen('playing')).toBe(false);
    for (const s of ['menu', 'paused', 'dead', 'map'] as GameState[]) expect(isFrozen(s)).toBe(true);
  });
});

describe('Todesbildschirm und Einweisung', () => {
  it('Verlust mit Deckel wie im Spiel', () => {
    expect(penaltyPreview(500, 0.1, 500)).toBe(50);
    expect(penaltyPreview(10000, 0.2, 500)).toBe(500);
    expect(penaltyPreview(0, 0.2, 500)).toBe(0);
  });

  it('Einweisung wird nur einmal gezeigt und ein gesperrter Speicher stört nicht', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(tutorialSeen(store)).toBe(false);
    markTutorialSeen(store);
    expect(mem.get(TUTORIAL_KEY)).toBe('1');
    expect(tutorialSeen(store)).toBe(true);
    const broken = { getItem: () => { throw new Error('gesperrt'); }, setItem: () => { throw new Error('gesperrt'); } };
    expect(tutorialSeen(broken)).toBe(false);
    expect(() => markTutorialSeen(broken)).not.toThrow();
    expect(tutorialSeen(null)).toBe(false);
  });

  it('Einweisungsseiten sind vollständig', () => {
    expect(TUTORIAL_PAGES.length).toBeGreaterThanOrEqual(4);
    for (const p of TUTORIAL_PAGES) {
      expect(p.title.length).toBeGreaterThan(3);
      expect(p.lines.length).toBeGreaterThan(0);
    }
    const all = TUTORIAL_PAGES.flatMap((p) => p.lines).join(' ');
    for (const k of ['WASD', 'F ', 'G ', 'V ', 'Esc', 'M ']) expect(all).toContain(k);
  });
});
