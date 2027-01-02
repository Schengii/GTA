import type { SaveData } from './save';
import { parseFleet, type FleetSave } from './fleet';
import { parseHome, type HomeState } from './home';
import { parseScheine, type Parkschein } from './parkschein';
import { parseProgress, type ProgressData } from './progress';
import { levelOf, maxHealthFor } from './level';
import { fitnessBonus } from './wellness';
import { penaltyLoss } from './health';
import { Loadout } from '../combat/weapons';
import type { BusinessSave } from './business';

/** Alles, was ein Spielstand festhält, als einfache Werte (kein DOM, keine Szene). `main.ts` füllt es beim Speichern und liest es beim Laden. */
export interface GameSnapshot {
  money: number; bank: number; health: number; earned: number; armor: number; rapid: boolean;
  timeOfDay: number; /** Wochentag, 0 = Montag */ tag?: number; missionsCompleted: number; x: number; z: number; story: number; side: number;
  /** Fahrzeug-Schlüssel (siehe tuning.ts encodeVehicle), nur unzerstörte. */
  owned: string[];
  /** Ergebnis von `Loadout.toJSON()`. */
  weapons: unknown;
  progress: ProgressData; home: HomeState; fleet: FleetSave[]; canisters: number;
  /** Fahndung (`Wanted.heat`, `Wanted.lethal`) und restliche Haft in Sekunden (0 = frei). */
  heat: number; lethal: boolean; jail: number;
  /** Unternehmen (`Business.toJSON()`). */
  business: BusinessSave;
  /** Kopfgeld (`Bounty.toJSON()`), ungeprüft durchgereicht: das Modul wird nachgeladen. */
  bounty?: unknown;
  air?: unknown;
  parken?: Parkschein[];
  /** Punkte, Fahrverbot und abgeschleppte Wagen in Bonn */
  recht?: { akte?: unknown; hof?: unknown };
  fahrkarten?: unknown;
  gear?: unknown;
  /** Einbruchsbeute (`LootSave`), ungeprüft durchgereicht wie das Kopfgeld. */
  loot?: unknown;
  /** FBI-Fortschritt, Zwischenstände, Entscheidungen (`QuestExtra`), ungeprüft durchgereicht. */
  quest?: unknown;
}

/** Endliche Zahl oder Ersatzwert: ein NaN würde als null gespeichert und `parseSave` verwürfe den ganzen Stand. */
const fin = (n: number, fallback: number) => (Number.isFinite(n) ? n : fallback);

/** Zustand → Speicherformat (`writeSave`). Die Gesundheit wird auf mindestens 1 gesetzt, damit ein Stand nie tot geladen wird. */
export function snapshotToSave(s: GameSnapshot): Omit<SaveData, 'v'> {
  return {
    money: fin(s.money, 0), bank: fin(s.bank, 0), health: Math.max(1, fin(s.health, 1)), timeOfDay: fin(s.timeOfDay, 0.5), ...(s.tag ? { tag: s.tag } : {}),
    missionsCompleted: s.missionsCompleted, x: s.x, z: s.z, story: s.story, side: s.side,
    armor: s.armor, rapid: s.rapid, owned: s.owned, weapons: s.weapons,
    progress: s.progress, earned: s.earned, home: s.home, fleet: s.fleet, canisters: s.canisters,
    ...(s.heat > 0 ? { heat: s.heat, ...(s.lethal ? { lethal: true } : {}) } : {}), ...(s.jail > 0 ? { jail: s.jail } : {}),
    ...(s.business.owned.length || s.business.earned || s.business.defended ? { business: s.business } : {}),
    ...(s.bounty ? { bounty: s.bounty } : {}),
    ...(s.air ? { air: s.air } : {}), ...(s.parken?.length ? { parken: s.parken } : {}), ...(s.recht ? { recht: s.recht } : {}), ...(s.fahrkarten ? { fahrkarten: s.fahrkarten } : {}),
    ...(s.gear ? { gear: s.gear } : {}),
    ...(s.loot ? { loot: s.loot } : {}),
    ...(s.quest ? { quest: s.quest } : {}),
  };
}

/** Tod oder Festnahme, deren Folgen beim Speichern noch nicht angewendet sind (Todesbildschirm, Sturz- oder Festnahme-Animation). */
export interface PendingDeath {
  busted: boolean;
  /** Anteil, Obergrenze und Freibetrag des Geldverlusts (wie `PlayerStats.penalty`). */
  penalty: number; cap: number; keep: number;
  /** Aufwachpunkt nach dem Tod bzw. Tür des Gefängnisses nach der Festnahme. */
  spot: { x: number; z: number };
  maxHealth: number;
  /** Haftdauer in Sekunden (nur bei Festnahme). */
  jail: number;
}

/** Gespeicherte Waffen nach dem Einziehen bei der Festnahme (wie `Loadout.confiscate`). */
const confiscatedSave = (w: unknown) => { const l = Loadout.fromJSON(w); l.confiscate(); return l.toJSON(); };

/** Stand so, als wäre der Respawn schon geschehen: Neuladen im Todesbildschirm umgeht damit weder Geldverlust noch Haft. */
export function settlePendingDeath(s: GameSnapshot, p: PendingDeath): GameSnapshot {
  return {
    ...s,
    money: s.money - penaltyLoss(s.money, p.penalty, p.cap, p.keep),
    health: p.maxHealth, armor: 0, x: p.spot.x, z: p.spot.z,
    heat: 0, lethal: false, jail: p.busted ? p.jail : 0, bounty: undefined, loot: s.loot && { ...s.loot, goods: undefined }, // Tod oder Festnahme beendet das Kopfgeld, unbezahlte Beute ist weg
    weapons: p.busted ? confiscatedSave(s.weapons) : s.weapons,
    progress: { ...s.progress, blessed: 0 }, // der Segen ist mit diesem Verlust verbraucht
  };
}

/** Gelesener Stand mit Vorgaben für fehlende Felder (alte Spielstände). `maxHealth` folgt dem Level aus den Erfahrungspunkten. */
export interface RestoredState extends GameSnapshot { maxHealth: number }

/** Speicherformat (`loadSave`/`parseSave`) → Zustand, ohne Seiteneffekte. */
export function saveToState(d: SaveData): RestoredState {
  const progress = parseProgress(d.progress);
  return {
    money: d.money, bank: d.bank ?? 0, health: d.health, earned: d.earned ?? 0, armor: d.armor, rapid: d.rapid,
    timeOfDay: d.timeOfDay, ...(d.tag ? { tag: d.tag } : {}), missionsCompleted: d.missionsCompleted, x: d.x, z: d.z, story: d.story, side: d.side,
    owned: d.owned, weapons: d.weapons, progress, home: parseHome(d.home), fleet: parseFleet(d.fleet), canisters: d.canisters ?? 0,
    heat: d.heat ?? 0, lethal: d.lethal === true, jail: d.jail ?? 0,
    business: (d.business && typeof d.business === 'object' ? d.business : { owned: [], earned: 0, defended: 0 }) as BusinessSave, // geprüft wird beim Laden (`Business.parse`)
    bounty: d.bounty, air: d.air, ...(d.recht && typeof d.recht === 'object' ? { recht: d.recht } : {}), ...(d.fahrkarten ? { fahrkarten: d.fahrkarten } : {}), ...(d.parken ? { parken: parseScheine(d.parken, progress.playSeconds) } : {}), gear: d.gear, loot: d.loot, quest: d.quest,
    maxHealth: maxHealthFor(levelOf(progress.xp)) + fitnessBonus(progress),
  };
}
