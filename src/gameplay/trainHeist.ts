import { FREIGHT } from '../world/freight';
import { money } from '../ui/html';
import type { GangMember } from './story';

/**
 * Überfall auf den Wertwaggon des Güterzugs (rein, testbar): Der Zug muss stehen, etwa vor einem Wagen auf dem Gleis oder an einer
 * seiner Endstellen. Dann die Tür aufbrechen (E halten) oder sprengen, Taschen packen und verschwinden. Der Alarm ruft die Wachen und
 * zieht die Notbremse, die offene Tür ruft die Polizei. Danach ist der Waggon `HEIST_PAUSE` Sekunden leer.
 */
export const BREAK_TIME = 7, BAG_TIME = 1.2, BAGS = 5, DOOR_REACH = 1.9, HEIST_PAUSE = 900;
/** Sprengung: Abstand zur Tür; Entfernung, ab der der Überfall vorbei ist; Funktipp, sobald man dem Zug so nahe kommt. */
export const BLAST_REACH = 6, LEAVE = 130, TIP_REACH = 55;
/** Fahndungshitze mit der offenen Tür und nach der letzten Tasche (15 = 3 Sterne). */
export const ALARM_HEAT = 9, LOOT_HEAT = 15;

export interface HeistTrain { run: { speed: number; held: number; atStop: boolean }; doorK: number; readonly doorSpot: { x: number; z: number } }
export interface TrainHeistEnv {
  train: HeistTrain;
  player: () => { x: number; z: number };
  /** Zu Fuß draußen und handlungsfähig. */
  onFoot: () => boolean;
  /** E gedrückt gehalten. */
  use: () => boolean;
  hint: (t: string) => void;
  banner: (t: string) => void;
  earn: (n: number) => void;
  xp: (n: number) => void;
  /** Fahndung mindestens auf diese Hitze. */
  wanted: (heat: number) => void;
  /** Wachen aufstellen; null = wieder wegschicken. */
  guards: (list: GangMember[] | null) => void;
  /** Spielzeit (s) und Zeitpunkt, ab dem der Waggon wieder voll ist (im Spielstand). */
  clock: { readonly now: number; fullAt: number };
  rnd: () => number;
}
export type HeistPhase = 'ruhe' | 'aufbruch' | 'offen' | 'leer';

export class TrainHeist {
  phase: HeistPhase = 'ruhe';
  /** Fortschritt beim Aufbrechen bzw. Einpacken (0..1), übrige Taschen, Beute dieses Überfalls. */
  progress = 0; bags = 0; loot = 0;
  private alarmed = false;
  private tipped = false;
  constructor(private env: TrainHeistEnv) {}

  get ready() { return this.env.clock.now >= this.env.clock.fullAt; }

  /** Wachen steigen an beiden Seiten des Waggons aus. */
  private alarm() {
    if (this.alarmed) return;
    this.alarmed = true;
    const { env } = this, d = env.train.doorSpot, z = FREIGHT.z + 3.4;
    env.guards([{ x: d.x - 21, z, weapon: 'pistol' }, { x: d.x + 23, z, weapon: 'smg' }, { x: d.x + 26, z: z + 1.4, weapon: 'pistol' }, { x: d.x - 26, z: z + 1.2, weapon: 'smg', wave: 1 }, { x: d.x + 30, z, weapon: 'shotgun', wave: 1 }]);
    env.banner('ALARM! NOTBREMSE UND ZUGWACHEN');
  }
  private open() {
    this.phase = 'offen'; this.progress = 0; this.bags = BAGS; this.loot = 0;
    this.env.clock.fullAt = this.env.clock.now + HEIST_PAUSE; // schon jetzt, sonst füllte ein Neuladen neben dem Zug den Waggon
    this.env.wanted(ALARM_HEAT); // erst jetzt: Die Streife ist oft in 8 s da, beim Aufbrechen hätte niemand eine Chance
    this.env.banner('WERTWAGGON OFFEN · DIE POLIZEI IST UNTERWEGS');
  }
  /** Explosion bei (x, z): sprengt die Tür des stehenden Waggons. */
  blast(x: number, z: number) {
    const d = this.env.train.doorSpot;
    if ((this.phase !== 'ruhe' && this.phase !== 'aufbruch') || !this.ready || this.env.train.run.speed > 0.4 || Math.hypot(d.x - x, d.z - z) > BLAST_REACH) return;
    this.alarm(); this.open();
  }
  /** Ende: Wachen weg, Tür zu, der Zug fährt weiter. */
  private finish() {
    if (this.alarmed) this.env.guards(null);
    this.phase = 'ruhe'; this.progress = 0; this.bags = 0; this.alarmed = false; this.env.train.doorK = 0; this.env.train.run.held = 0;
  }

  update(dt: number) {
    const { env } = this, { train } = env, p = env.player(), d = train.doorSpot, dist = Math.hypot(p.x - d.x, p.z - d.z), near = dist < DOOR_REACH && env.onFoot() && train.run.speed < 0.4;
    if (this.phase === 'ruhe') {
      if (dist < TIP_REACH && train.run.speed > 3 && !this.tipped && this.ready) { this.tipped = true; env.banner('WERTWAGGON IM GÜTERZUG · EIN WAGEN AUF DEM GLEIS HÄLT IHN AN'); }
      if (!near) return;
      if (!this.ready) { env.hint('Wertwaggon: leer geräumt, die nächste Ladung kommt später'); return; }
      if (!env.use()) { env.hint('E halten: Wertwaggon aufbrechen'); return; }
      this.phase = 'aufbruch'; this.progress = 0; this.alarm();
    }
    if (dist > LEAVE) { this.finish(); return; }
    if (this.phase === 'aufbruch') {
      train.run.held = Math.max(train.run.held, 4); // Notbremse, solange gebrochen wird
      if (near && env.use()) this.progress += dt / BREAK_TIME; else this.progress = Math.max(0, this.progress - (dt / BREAK_TIME) * 0.3);
      if (this.progress >= 1) { this.open(); return; }
      if (near) env.hint(env.use() ? `Aufbrechen … ${Math.round(this.progress * 100)} %` : 'E halten: Wertwaggon aufbrechen');
      return;
    }
    train.doorK = Math.min(1, train.doorK + dt * 1.4);
    if (this.phase === 'leer') return;
    train.run.held = Math.max(train.run.held, 4);
    if (!near) { this.progress = 0; return; }
    if (!env.use()) { this.progress = 0; env.hint(`E halten: Tasche einpacken (noch ${this.bags})`); return; }
    this.progress += dt / BAG_TIME;
    env.hint(`Einpacken … noch ${this.bags}`);
    if (this.progress < 1) return;
    this.progress = 0; this.bags--;
    const n = 50 * Math.round((800 + env.rnd() * 700) / 50);
    this.loot += n; env.earn(n);
    if (this.bags > 0) return;
    this.phase = 'leer'; env.wanted(LOOT_HEAT); env.xp(120); env.banner(`ZUGÜBERFALL  +${money(this.loot)}`);
  }
}
