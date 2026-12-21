/** Story, Nebenaufträge, Bankraub-Strang und Dialogkasten je Frame (aus `main.ts` ausgelagert). */
import type * as THREE from 'three';
import { StoryRunner, type Cmd, type Line } from './story';
import { runStoryCommands, type StoryExecEnv } from './storyExec';
import type { HeistDirector } from './bankHeist';
import type { Vehicle } from '../vehicles/vehicle';
import type { MapDot } from '../ui/minimap';

export interface StoryRunEnv {
  story: StoryRunner;
  side: StoryRunner;
  /** Bankraub (nachgeladen, bis dahin `null`). */
  heist(): HeistDirector | null;
  loadHeist(): void;
  storyMarker: THREE.Object3D;
  sideMarker: THREE.Object3D;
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
  /** Befehle der Geschichte ausführen (ohne `say`, das kommt von hier). */
  exec: Omit<StoryExecEnv, 'say'>;
  /** Gesprächskasten. */
  ui: { line(who: string, text: string): void; hide(): void; talking(on: boolean): void };
  keys: Set<string>;
  onKeyDown(h: (e: { code: string }) => void): void;
  consume(code: string): void;
  playing(): boolean;
  phoneOpen(): boolean;
}

export function createStoryRun(env: StoryRunEnv) {
  const { story, side, storyMarker, sideMarker, mapTargets, storyEl } = env;
  const storyVehicles = env.exec.storyVehicles;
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
  const runStory = (cmds: Cmd[]) => runStoryCommands(cmds, { ...env.exec, say: (lines) => { dialogue = { lines, i: 0 }; env.keys.clear(); show(); } });
  function update(dt: number, px: number, pz: number) {
    const driving = env.driving(), flying = env.flying(), heistDir = env.heist();
    let drivingTag: string | null = null;
    for (const [tag, v] of storyVehicles) if (v === driving) drivingTag = tag;
    const base = {
      px, pz, drivingTag, stars: env.stars(),
      interiorKind: env.interiorKind(),
      flying: !!flying,
      boating: driving?.spec.kind === 'boat',
      altitude: flying ? flying.y - env.groundHeight(flying.x, flying.z, flying.y) : 0,
      wrecked: (tag: string) => !!storyVehicles.get(tag)?.wrecked,
      tagPos: (tag: string) => { const v = storyVehicles.get(tag); return v ? { x: v.x, z: v.z } : null; },
    };
    const busy = (r: StoryRunner) => r.phase === 'intro' || r.phase === 'play' || r.phase === 'outro';
    const heist = heistDir?.runner ?? null;
    const storyBusy = busy(story), sideBusy = busy(side), heistBusy = !!heist && busy(heist);
    env.setQuestBusy(storyBusy || sideBusy || heistBusy);
    // Hauptgeschichte, Nebenauftrag und Bankraub laufen nie gleichzeitig: ein aktiver Strang sperrt den Start der anderen
    runStory(story.update(dt, { ...base, dialogueActive: !!dialogue || sideBusy || heistBusy }));
    runStory(side.update(dt, { ...base, dialogueActive: !!dialogue || storyBusy || heistBusy }));
    if (heist) runStory(heist.update(dt, { ...base, dialogueActive: !!dialogue || storyBusy || sideBusy }));
    if (story.phase === 'done' && !heistDir) env.loadHeist();

    const show = (marker: THREE.Object3D, r: StoryRunner, visible: boolean) => {
      const m = r.mark;
      marker.visible = visible && !!m;
      if (marker.visible && m) {
        marker.position.set(m.x, 0.2, m.z);
        marker.scale.set(m.radius / 4, 1, m.radius / 4);
      }
    };
    // Der aktive Strang zeigt Ziel und Marker; ohne aktiven Strang erscheinen beide Startmarker
    const missionRunning = env.missionActive();
    // Nach der Hauptstory zeigt der Story-Marker die Ziele des Bankraubs
    if (heist && story.phase === 'done') show(storyMarker, heist, !sideBusy && !missionRunning);
    else show(storyMarker, story, !sideBusy && !heistBusy && !missionRunning);
    show(sideMarker, side, !storyBusy && !heistBusy && !missionRunning);
    mapTargets.length = 0;
    if (!sideBusy && !heistBusy && !missionRunning && story.mark) mapTargets.push({ x: story.mark.x, z: story.mark.z, color: '#b06bff', label: story.mark.text });
    if (!storyBusy && !heistBusy && !missionRunning && side.mark) mapTargets.push({ x: side.mark.x, z: side.mark.z, color: '#b06bff', label: side.mark.text });
    if (heist?.mark && !storyBusy && !sideBusy && !missionRunning) mapTargets.push({ x: heist.mark.x, z: heist.mark.z, color: '#ffb020', label: heist.mark.text });
    const offer = heistDir?.offer;
    if (offer && !missionRunning) mapTargets.push({ x: offer.x, z: offer.z, color: '#ffb020', label: 'Bankraub planen' });
    const lead = heistBusy && heist ? heist : sideBusy ? side : story.phase !== 'done' ? story : side;
    const m = lead.mark;
    const t = lead.hasTimer ? ` · ${Math.ceil(lead.time)} s` : '';
    const d = m ? ` · ${Math.round(Math.hypot(m.x - px, m.z - pz))} m` : '';
    storyEl.textContent = lead.objectiveText && !missionRunning ? lead.objectiveText + d + t : '';
  }

  return { update, run: runStory, endDialogue, get dialogue() { return dialogue; } };
}
