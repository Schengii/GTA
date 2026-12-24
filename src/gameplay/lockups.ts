import type { Human } from '../npc/human';

/** Was Gefängnis und Bankalarm vom Spiel brauchen (main.ts reicht es durch, damit die Logik ohne Spielzustand testbar bleibt). */
export interface LockupEnv {
  /** Aktueller Innenraum (Art, Mittelpunkt, Wachmann) oder null. */
  interior: () => { kind: string; cx: number; cz: number; data: { guard?: Human } } | null;
  playerPos: () => { x: number; z: number };
  pressed: (code: string) => boolean;
  /** Taste gerade gehalten (Gitter sägen). */
  held: (code: string) => boolean;
  banner: (text: string) => void;
  hint: (text: string) => void;
  /** Einlieferung oder Entlassung läuft noch als Szene: Die Haftzeit steht. */
  busy?: () => boolean;
  leaveShop: () => void;
  /** Haftende: Szene (Gitter öffnet, Gang zum Ausgang, Abblenden, draußen aufblenden); ohne Angabe geht es direkt hinaus. */
  release?: () => void;
  wantedAtLeast: (heat: number) => void;
  sfx: { unlock: () => void; crash: (n: number) => void; shot: () => void };
  /** Spieler trifft der Wachmann: Schaden, Rotblitz. */
  hurtPlayer: (damage: number) => void;
}

/** Wachen schießen bei einem Fluchtversuch: drei Schüsse, jeder trifft mit 55 %. */
export const JAIL_SHOTS = 3, JAIL_HIT = 0.55, JAIL_DAMAGE = 12;
function jailGuardsFire(env: LockupEnv) {
  for (let i = 0; i < JAIL_SHOTS; i++) { env.sfx.shot(); if (Math.random() < JAIL_HIT) env.hurtPlayer(JAIL_DAMAGE); }
}

/** Rundgang der Wache: weg, im Anmarsch (Schritte, Zeit zum Loslassen), schaut in die Zelle. */
export type GuardPhase = 'away' | 'coming' | 'watch';
export interface JailState { t: number; /** Fortschritt am Gitter 0..1 */ saw: number; guard: { phase: GuardPhase; t: number } }

/** So lange (s) muss man ungestört sägen; Wache weg (zufällig dazwischen), im Anmarsch und am Gitter. */
export const SAW_TIME = 7;
export const GUARD_AWAY: readonly [number, number] = [4, 8];
export const GUARD_COMING = 1.4, GUARD_WATCH = 2.6;
/** Erwischt: Strafzeit (s) und Anteil des Sägefortschritts, der bleibt. */
export const CAUGHT_TIME = 10, CAUGHT_KEEP = 0.4;

/** Haftdauer in Sekunden nach der Zahl der Sterne bei der Festnahme. */
export const jailTime = (stars: number) => 25 + 12 * Math.max(1, stars);

/**
 * Gefängnisaufenthalt: Wartezeit nach Schwere der Tat. Ausbruch: F halten sägt am Gitter; die Wache macht ihre Runde und
 * kündigt sich mit Schritten an. Wer sägt, während sie in die Zelle schaut, wird erwischt (10 s länger, Fortschritt
 * schrumpft, Wachen schießen). Ist das Gitter durch, ist man draußen und wird gesucht.
 */
export function createJail(env: LockupEnv, enter: (scene: boolean) => void) {
  let jail: JailState | null = null;
  const awayTime = () => GUARD_AWAY[0] + Math.random() * (GUARD_AWAY[1] - GUARD_AWAY[0]);
  return {
    get state() { return jail; },
    /** Haft beginnen; `t` setzt die Restzeit (geladener Spielstand), sonst gilt `jailTime(stars)`. `scene` = mit Einlieferungsszene. */
    start(stars: number, t?: number, scene = false) {
      enter(scene);
      jail = { t: t ?? jailTime(stars), saw: 0, guard: { phase: 'away', t: awayTime() } };
      env.banner(`GEFÄNGNIS · ${Math.ceil(jail.t)} S`);
    },
    update(dt: number) {
      if (!jail) return;
      const it = env.interior();
      if (!it || it.kind !== 'prison') { jail = null; return; }
      if (env.busy?.()) return;
      jail.t -= dt;
      const g = jail.guard;
      if ((g.t -= dt) <= 0) {
        if (g.phase === 'away') { g.phase = 'coming'; g.t = GUARD_COMING; env.sfx.crash(0.15); }
        else if (g.phase === 'coming') { g.phase = 'watch'; g.t = GUARD_WATCH; }
        else { g.phase = 'away'; g.t = awayTime(); }
      }
      const sawing = env.held('KeyF');
      if (sawing && g.phase === 'watch') { // erwischt
        jail.t += CAUGHT_TIME; jail.saw *= CAUGHT_KEEP; g.phase = 'away'; g.t = awayTime();
        env.banner(`ERWISCHT: +${CAUGHT_TIME} S · WACHEN SCHIESSEN`); env.sfx.crash(0.5); jailGuardsFire(env);
        return;
      }
      if (sawing) jail.saw = Math.min(1, jail.saw + dt / SAW_TIME);
      if (jail.saw >= 1) {
        jail = null; env.wantedAtLeast(8); env.leaveShop(); env.banner('AUSBRUCH GEGLÜCKT · DU WIRST GESUCHT'); env.sfx.unlock();
        return;
      }
      const watch = g.phase === 'watch' ? 'WACHE SCHAUT · F loslassen!' : g.phase === 'coming' ? 'Schritte auf dem Gang …' : 'F halten: Gitter durchsägen';
      env.hint(`Zelle: noch ${Math.ceil(jail.t)} s · Gitter ${Math.round(jail.saw * 100)} % · ${watch}`);
      if (jail.t <= 0) {
        jail = null; env.banner('ENTLASSEN'); if (env.release) env.release(); else env.leaveShop();
      }
    },
  };
}

export interface AlarmState { t: number; shoot: number; down: boolean }

/** Bankalarm: Türen sind kurz verriegelt, der Wachmann schießt auf den Spieler (V schlägt ihn nieder). */
export function createBankAlarm(env: LockupEnv) {
  let alarm: AlarmState | null = null;
  return {
    get state() { return alarm; },
    start() { alarm = { t: 12, shoot: 1.2, down: false }; },
    update(dt: number) {
      if (!alarm) return;
      const it = env.interior();
      if (!it || (it.kind !== 'bank' && it.kind !== 'police')) { alarm = null; return; }
      alarm.t -= dt; alarm.shoot -= dt;
      const gd = it.data.guard, p = env.playerPos();
      if (gd && !alarm.down && env.pressed('KeyV') && Math.hypot(p.x - (it.cx + gd.group.position.x), p.z - (it.cz + gd.group.position.z)) < 2.6) {
        alarm.down = true; gd.fall(1); env.sfx.crash(6); env.banner('WACHMANN AUSGESCHALTET');
      }
      if (alarm.shoot <= 0 && !alarm.down) {
        alarm.shoot = 1.4;
        env.sfx.shot();
        if (Math.random() < 0.65) env.hurtPlayer(14);
      }
      if (alarm.t <= 0) { alarm = null; env.banner('TÜREN OFFEN · RAUS'); }
      else env.hint(alarm.down ? `Alarm: Türen noch ${Math.ceil(alarm.t)} s verriegelt` : `Alarm: Türen noch ${Math.ceil(alarm.t)} s verriegelt · V: Wachmann niederschlagen`);
    },
  };
}
