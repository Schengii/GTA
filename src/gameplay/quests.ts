/**
 * Missionsstränge (nachgeladen aus `main.ts`): Hauptgeschichte, Nebenaufträge und FBI-Aufträge samt Kapiteldaten, Ablauf je Bild
 * (`storyRun.ts`) und Darstellern (`storyActors.ts`). Bis das Modul da ist, hält `main.ts` den gespeicherten Fortschritt (`QuestSave`).
 */
import * as THREE from 'three';
import { CHAPTERS, FBI_AFTER, HEIST_AFTER, fbiChapters, sideChapters, type SideDeps } from './chapters';
import { contactSpots } from './contacts';
import type { HeistDirector } from './bankHeist';
import { StoryRunner, cellOf, cellPos, type Chapter, type Choices, type Mid } from './story';
import { createStoryActors, type ActorEnv } from './storyActors';
import { createStoryRun, type Strand, type StoryRunEnv } from './storyRun';

/** Zusätzliche Felder im Spielstand (`SaveData.quest`): FBI-Fortschritt, Zwischenstände, Entscheidungen. */
export interface QuestExtra { fbi?: number; mids?: { story?: Mid; side?: Mid; fbi?: Mid }; choices?: Choices }
/** Fortschritt aller Stränge für den Spielstand. */
export interface QuestSave { story: number; side: number; quest?: unknown }

const mid = (m: unknown): Mid | undefined => {
  const o = m as Partial<Mid> | null | undefined;
  return o && [o.o, o.x, o.z].every((n) => typeof n === 'number' && Number.isFinite(n)) && o.o! > 0 && o.o! < 50 ? { o: Math.floor(o.o!), x: o.x!, z: o.z! } : undefined;
};
/** Prüft die Zusatzfelder eines Spielstands; Unbekanntes und Kaputtes fällt weg. */
export function parseQuest(raw: unknown): Required<QuestExtra> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as QuestExtra, m = (o.mids && typeof o.mids === 'object' ? o.mids : {}) as NonNullable<QuestExtra['mids']>;
  const choices: Choices = {};
  if (o.choices && typeof o.choices === 'object') for (const [k, v] of Object.entries(o.choices).slice(0, 40)) if (typeof v === 'string' && v.length < 40) choices[k] = v;
  const fbi = typeof o.fbi === 'number' && Number.isFinite(o.fbi) && o.fbi > 0 ? Math.min(100000, Math.floor(o.fbi)) : 0;
  return { fbi, mids: { story: mid(m.story), side: mid(m.side), fbi: mid(m.fbi) }, choices };
}

export interface QuestEnv extends Omit<StoryRunEnv, 'strands' | 'actors' | 'heist' | 'heistMarker'> {
  saved: QuestSave;
  side: SideDeps;
  heist(): HeistDirector | null;
  /** Zielmarker in einer Farbe (render/markerBeam.ts). */
  marker(color: number): THREE.Object3D;
  scene: THREE.Scene;
  actorEnv: ActorEnv;
}

export function createQuests(env: QuestEnv) {
  const extra = parseQuest(env.saved.quest), choices = extra.choices;
  const story = new StoryRunner(env.saved.story, CHAPTERS, { choices, mid: extra.mids.story });
  const side = new StoryRunner(env.saved.side, sideChapters(env.side), { loop: true, choices, mid: extra.mids.side, marker: 'türkisen' });
  const fbi = new StoryRunner(extra.fbi, fbiChapters(), { loop: true, choices, mid: extra.mids.fbi, marker: 'blauen' });
  /** Das FBI meldet sich nach der ersten Abrechnung mit Dante. */
  const fbiOpen = () => fbi.progress > 0 || story.index >= FBI_AFTER;
  let called = fbiOpen();
  const actors = createStoryActors(env.actorEnv);
  const mark = (c: number) => { const m = env.marker(c); env.scene.add(m); return m; };
  const strands: Strand[] = [
    { runner: story, marker: mark(0xb06bff), color: '#b06bff' },
    { runner: side, marker: mark(0x2fe0c0), color: '#2fe0c0' },
    { runner: fbi, marker: mark(0x4a8cff), color: '#4a8cff', open: () => fbiOpen() },
  ];
  const run = createStoryRun({ ...env, strands, actors, heist: env.heist, heistMarker: mark(0xffb020) });
  return {
    story, side, fbi, actors, run, choices, cellPos, cellOf,
    update(dt: number, px: number, pz: number) {
      run.update(dt, px, pz);
      if (!called && fbiOpen()) { called = true; env.exec.banner('DAS FBI WILL MIT DIR REDEN · BLAUER MARKER'); }
    },
    /** Dienstausweis für den Aufzug im Hauptquartier (nach dem ersten FBI-Auftrag). */
    get pass() { return fbi.progress > 0; },
    /** Dauerhafte Folgen der Entscheidung über Dante: Fahndung klingt schneller ab, Waffen sind billiger. */
    get perks() { return { cool: choices.dante === 'fbi' ? 1.35 : 1, guns: choices.dante === 'voss' ? 0.75 : 1 }; },
    /** Fahrer beim Bankraub: Rico, außer er sitzt wegen des Spielers in Haft. */
    get proDriver() { return choices.rico === 'fbi' ? 'Nando' : 'Rico'; },
    /** Lauf für den Bankraub: ein Kapitel, ohne Zwischenstände. */
    heistRunner: (ch: Chapter) => new StoryRunner(0, [ch], { checkpoints: false }),
    /** Der Bankraub wird frei, sobald die erste Hälfte der Geschichte vorbei ist (auch in alten Spielständen). */
    get heistOpen() { return story.index >= HEIST_AFTER; },
    /** Tod oder Festnahme: Gespräch und laufende Aufträge enden, weiter ab dem Zwischenstand. */
    fail() { run.endDialogue(); for (const s of strands) run.run(s.runner.fail(), s.runner); },
    contacts: (px: number, pz: number) => { const h = env.heist()?.contact; return contactSpots([story, side, ...(fbiOpen() ? [fbi] : []), ...(h ? [h] : [])], px, pz); },
    save(): QuestSave {
      const mids = { ...(story.mid ? { story: story.mid } : {}), ...(side.mid ? { side: side.mid } : {}), ...(fbi.mid ? { fbi: fbi.mid } : {}) };
      const quest: QuestExtra = { ...(fbi.progress ? { fbi: fbi.progress } : {}), ...(Object.keys(mids).length ? { mids } : {}), ...(Object.keys(choices).length ? { choices: { ...choices } } : {}) };
      return { story: story.index, side: side.progress, ...(Object.keys(quest).length ? { quest } : {}) };
    },
  };
}
export type Quests = ReturnType<typeof createQuests>;
