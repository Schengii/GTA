import type { SaveData } from './save';
import { parseFleet, type FleetSave } from './fleet';
import { parseHome, type HomeState } from './home';
import { parseProgress, type ProgressData } from './progress';
import { levelOf, maxHealthFor } from './level';

/** Alles, was ein Spielstand festhält, als einfache Werte (kein DOM, keine Szene). `main.ts` füllt es beim Speichern und liest es beim Laden. */
export interface GameSnapshot {
  money: number; bank: number; health: number; earned: number; armor: number; rapid: boolean;
  timeOfDay: number; missionsCompleted: number; x: number; z: number; story: number; side: number;
  /** Fahrzeug-Schlüssel (siehe tuning.ts encodeVehicle), nur unzerstörte. */
  owned: string[];
  /** Ergebnis von `Loadout.toJSON()`. */
  weapons: unknown;
  progress: ProgressData; home: HomeState; fleet: FleetSave[]; canisters: number;
}

/** Zustand → Speicherformat (`writeSave`). Die Gesundheit wird auf mindestens 1 gesetzt, damit ein Stand nie tot geladen wird. */
export function snapshotToSave(s: GameSnapshot): Omit<SaveData, 'v'> {
  return {
    money: s.money, bank: s.bank, health: Math.max(1, s.health), timeOfDay: s.timeOfDay,
    missionsCompleted: s.missionsCompleted, x: s.x, z: s.z, story: s.story, side: s.side,
    armor: s.armor, rapid: s.rapid, owned: s.owned, weapons: s.weapons,
    progress: s.progress, earned: s.earned, home: s.home, fleet: s.fleet, canisters: s.canisters,
  };
}

/** Gelesener Stand mit Vorgaben für fehlende Felder (alte Spielstände). `maxHealth` folgt dem Level aus den Erfahrungspunkten. */
export interface RestoredState extends GameSnapshot { maxHealth: number }

/** Speicherformat (`loadSave`/`parseSave`) → Zustand, ohne Seiteneffekte. */
export function saveToState(d: SaveData): RestoredState {
  const progress = parseProgress(d.progress);
  return {
    money: d.money, bank: d.bank ?? 0, health: d.health, earned: d.earned ?? 0, armor: d.armor, rapid: d.rapid,
    timeOfDay: d.timeOfDay, missionsCompleted: d.missionsCompleted, x: d.x, z: d.z, story: d.story, side: d.side,
    owned: d.owned, weapons: d.weapons, progress, home: parseHome(d.home), fleet: parseFleet(d.fleet), canisters: d.canisters ?? 0,
    maxHealth: maxHealthFor(levelOf(progress.xp)),
  };
}
