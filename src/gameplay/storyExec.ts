import * as THREE from 'three';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import type { ChoiceOption, Cmd, Line } from './story';
import type { StoryActors } from './storyActors';

/** Was die Ausführung der Story-Befehle vom Spiel braucht (main.ts reicht es durch; testbar ohne Spielzustand). */
export interface StoryExecEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  /** Fahrzeuge der Story nach Tag. */
  storyVehicles: Map<string, Vehicle>;
  say: (lines: Line[]) => void;
  /** Geld mit Erfahrung (Belohnung). */
  reward: (amount: number) => void;
  /** Fahndungshitze (schon in der aktuellen Skala). */
  crime: (amount: number) => void;
  banner: (text: string) => void;
  /** Markierung fürs Navi setzen. */
  route: (x: number, z: number) => void;
  /** Kopfgeld auf den Spieler aussetzen. */
  bounty: (amount: number) => void;
  /** Folge einer Entscheidung (`ChoiceOption.effekt`). */
  effekt?: (id: string) => void;
  /** Fahrzeug, in dem der Spieler gerade sitzt. */
  driving: () => Vehicle | null;
  /** Fahrende Ziele, Wachen und Gegner. */
  actors: StoryActors | null;
  /** Auswahlmenü für eine Entscheidung (das Spiel hält an). */
  choose: (title: string, text: string, options: readonly ChoiceOption[], onPick: (i: number) => void) => void;
  /** Antwort auf eine Entscheidung (Nummer der Auswahl). */
  picked: (i: number) => void;
  /** Spieler steigt aus (Position neben dem Fahrzeug). */
  dismount: (x: number, z: number) => void;
}

/** Story-Befehle werden alte Skala der Hitze (empfindlicher): Faktor auf die heutige. */
export const STORY_HEAT_FACTOR = 3;
/** Farbe der Auftragswagen; andere Arten behalten ihre eigene. */
const COLORS: Partial<Record<string, number>> = { sport: 0xe03a2a, sedan: 0x2a2a30, van: 0xd9d2b0 };

/** Führt die Befehle der Story-Engine aus (Dialog, Geld, Fahndung, Meldung, Fahrzeuge anlegen und entfernen). */
export function runStoryCommands(cmds: Cmd[], env: StoryExecEnv) {
  for (const c of cmds) {
    if (c.cmd === 'say') env.say(c.lines);
    else if (c.cmd === 'money') env.reward(c.amount);
    else if (c.cmd === 'heat') env.crime(c.amount * STORY_HEAT_FACTOR);
    else if (c.cmd === 'bounty') env.bounty(c.amount);
    else if (c.cmd === 'effekt') env.effekt?.(c.id);
    else if (c.cmd === 'banner') env.banner(c.text);
    else if (c.cmd === 'route') env.route(c.x, c.z);
    else if (c.cmd === 'actor') env.actors?.start(c.tag, c.def);
    else if (c.cmd === 'choose') env.choose(c.title, c.text, c.options, env.picked);
    else if (c.cmd === 'spawn') {
      const spec = VEHICLE_SPECS[c.spec], v = new Vehicle({ ...spec, color: COLORS[c.spec] ?? spec.color }, c.x, c.z, c.h ?? 0);
      env.scene.add(v.group);
      env.vehicles.push(v);
      env.storyVehicles.set(c.tag, v);
    } else if (c.cmd === 'despawn' || c.cmd === 'release') {
      env.actors?.drop(c.tag, c.cmd === 'release');
      const v = env.storyVehicles.get(c.tag);
      env.storyVehicles.delete(c.tag);
      if (!v) continue;
      if (c.cmd === 'release') { v.disposable = true; continue; }
      if (v === env.driving()) {
        const s = Math.sin(v.heading), co = Math.cos(v.heading);
        env.dismount(v.x + co * 3, v.z - s * 3);
      }
      env.scene.remove(v.group);
      const k = env.vehicles.indexOf(v);
      if (k >= 0) env.vehicles.splice(k, 1);
    }
  }
}
