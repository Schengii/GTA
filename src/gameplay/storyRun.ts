/** Story, Nebenaufträge, FBI-Aufträge, Bankraub-Strang und Dialogkasten je Frame (nachgeladen über `quests.ts`). */
import type * as THREE from 'three';
import type { Cmd, Line, StoryRunner } from './story';
import { runStoryCommands, type StoryExecEnv } from './storyExec';
import type { HeistDirector } from './bankHeist';
import type { StoryActors } from './storyActors';
import type { Vehicle } from '../vehicles/vehicle';
import type { MapDot } from '../ui/minimap';

/** Ein Missionsstrang mit eigenem Marker und eigener Kartenfarbe; der erste ist die Hauptgeschichte. */
export interface Strand { runner: StoryRunner; marker: THREE.Object3D; color: string; /** noch nicht frei: ruht */ open?: () => boolean; /** Ort dieses Strangs: Hier nennt die Zielzeile ihn zuerst */ hier?: () => boolean }

export interface StoryRunEnv {
  strands: readonly Strand[];
  actors: StoryActors | null;
  /** Bankraub (nachgeladen, bis dahin `null`). */
  heist(): HeistDirector | null;
  loadHeist(): void;
  /** Bankraub schon vor der Hauptgeschichte frei (Bonner Reihe zu Ende). */
  heistFrei?(): boolean;
  heistMarker: THREE.Object3D;
  mapTargets: MapDot[];
  storyEl: { textContent: string | null };
  missionActive(): boolean;
  /** Zeiger auf Spielzustand. */
  driving(): Vehicle | null;
  flying(): { x: number; y: number; z: number } | null;
  interiorKind(): string | null;
  stars(): number;
  groundHeight(x: number, z: number, hint?: number): number;
  setQuestBusy(b: boolean): void;
  /** Fahrzeuge der Geschichte nach Tag und Ausführung der Befehle (ohne `say`, das kommt von hier). */
  exec: Omit<StoryExecEnv, 'say' | 'actors' | 'picked'>;
  /** Löst der Spieler in diesem Bild die Kamera aus und ist (x, z) höchstens `dist` m entfernt im Bild? */
  shutter(x: number, z: number, dist: number): boolean;
  /** Gesprächskasten. */
  ui: { line(who: string, text: string): void; hide(): void; talking(on: boolean): void };
  keys: Set<string>;
  onKeyDown(h: (e: { code: string }) => void): void;
  consume(code: string): void;
  playing(): boolean;
  phoneOpen(): boolean;
}

export function createStoryRun(env: StoryRunEnv) {
  const { strands, mapTargets, storyEl, actors } = env;
  const story = strands[0].runner, storyVehicles = env.exec.storyVehicles;
  let dialogue: { lines: Line[]; i: number } | null = null;
  function show() {
    env.ui.talking(!!dialogue); // Ortsanzeige und Beute weichen dem Gesprächskasten
    if (!dialogue) { env.ui.hide(); return; }
    const l = dialogue.lines[dialogue.i];
    env.ui.line(l.who, l.text);
  }
  function advance() {
    if (!dialogue) return;
    dialogue.i++;
    if (dialogue.i >= dialogue.lines.length) dialogue = null;
    show();
  }
  /** Ein offenes Gespräch endet (Tod, Haft). */
  function endDialogue() { dialogue = null; show(); }
  // Während eines Dialogs steht die Spielfigur still (Enter/E blättert weiter); in Pause, Karte und Handy ruht er
  env.onKeyDown((e) => {
    if (!dialogue || !env.playing()) return;
    if ((e.code === 'Enter' || e.code === 'KeyE') && !env.phoneOpen()) advance();
    if (e.code !== 'F3') env.consume(e.code);
  });
  /** Befehle eines Strangs ausführen; Antworten auf Entscheidungen gehen an seinen `runner` zurück. */
  const run = (cmds: Cmd[], runner?: StoryRunner) => runStoryCommands(cmds, {
    ...env.exec, actors, picked: (i) => runner?.choose(i),
    say: (lines) => { if (!lines.length) return; dialogue = { lines, i: 0 }; env.keys.clear(); show(); },
  });
  const isBusy = (r: StoryRunner) => r.phase === 'intro' || r.phase === 'play' || r.phase === 'outro';

  function update(dt: number, px: number, pz: number) {
    const driving = env.driving(), flying = env.flying(), heistDir = env.heist();
    let drivingTag: string | null = null;
    for (const [tag, v] of storyVehicles) if (v === driving) drivingTag = tag;
    actors?.update(dt);
    const base = {
      px, pz, drivingTag, stars: env.stars(),
      interiorKind: env.interiorKind(),
      flying: !!flying,
      boating: driving?.spec.kind === 'boat',
      altitude: flying ? flying.y - env.groundHeight(flying.x, flying.z, flying.y) : 0,
      wrecked: (tag: string) => !!storyVehicles.get(tag)?.wrecked,
      tagPos: (tag: string) => { const v = storyVehicles.get(tag); return v ? { x: v.x, z: v.z } : null; },
      actor: (tag: string) => actors?.state(tag) ?? null,
      shutter: (x: number, z: number, dist: number) => env.shutter(x, z, dist),
    };
    const heist = heistDir?.runner ?? null;
    const free = strands.filter((s) => s.open?.() ?? true);
    const runners = [...free.map((s) => s.runner), ...(heist ? [heist] : [])];
    // Die Stränge laufen nie gleichzeitig: ein aktiver sperrt den Start der anderen (auch im selben Bild)
    for (const r of runners) run(r.update(dt, { ...base, dialogueActive: !!dialogue || runners.some((o) => o !== r && isBusy(o)) }), r);
    const active = runners.find(isBusy) ?? null;
    env.setQuestBusy(!!active);
    if ((story.index >= HEIST_LOAD || env.heistFrei?.()) && !heistDir) env.loadHeist();

    // Der aktive Strang zeigt Ziel und Marker; ohne aktiven Strang erscheinen alle Startmarker
    const missionRunning = env.missionActive();
    mapTargets.length = 0;
    const place = (marker: THREE.Object3D, r: StoryRunner | null, color: string) => {
      const m = r && !missionRunning && (!active || active === r) ? r.mark : null;
      marker.visible = !!m;
      if (!m) return;
      marker.position.set(m.x, env.groundHeight(m.x, m.z) + 0.2, m.z);
      marker.scale.set(m.radius / 4, 1, m.radius / 4);
      mapTargets.push({ x: m.x, z: m.z, color, label: m.text });
    };
    for (const s of strands) place(s.marker, free.includes(s) ? s.runner : null, s.color);
    place(env.heistMarker, heist, '#ffb020');
    const offer = heistDir?.offer;
    if (offer && !missionRunning) mapTargets.push({ x: offer.x, z: offer.z, color: '#ffb020', label: 'Bankraub planen' });
    if (active) actors?.dots(mapTargets);
    const offen = free.filter((s) => s.runner.phase !== 'done'), lead = active ?? (offen.find((s) => s.hier?.()) ?? offen[0])?.runner ?? story;
    const m = lead.mark;
    const t = lead.hasTimer ? ` · ${Math.ceil(lead.time)} s` : '';
    const d = m ? ` · ${Math.round(Math.hypot(m.x - px, m.z - pz))} m` : '';
    storyEl.textContent = lead.objectiveText && !missionRunning ? lead.objectiveText + d + t : '';
  }

  return { update, run, endDialogue, get dialogue() { return dialogue; } };
}
/** Ab so vielen abgeschlossenen Kapiteln wird der Bankraub geladen (siehe `HEIST_AFTER` in `chapters.ts`). */
const HEIST_LOAD = 12;
