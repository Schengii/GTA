import type { Human } from '../npc/human';

/** Was Gefängnis und Bankalarm vom Spiel brauchen (main.ts reicht es durch, damit die Logik ohne Spielzustand testbar bleibt). */
export interface LockupEnv {
  /** Aktueller Innenraum (Art, Mittelpunkt, Wachmann) oder null. */
  interior: () => { kind: string; cx: number; cz: number; data: { guard?: Human } } | null;
  playerPos: () => { x: number; z: number };
  pressed: (code: string) => boolean;
  banner: (text: string) => void;
  hint: (text: string) => void;
  leaveShop: () => void;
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

export interface JailState { t: number; fcd: number }

/** Haftdauer in Sekunden nach der Zahl der Sterne bei der Festnahme. */
export const jailTime = (stars: number) => 25 + 12 * Math.max(1, stars);

/** Gefängnisaufenthalt: Wartezeit nach Schwere der Tat; F versucht den Ausbruch (30 %, bei Fehlschlag 10 s länger). */
export function createJail(env: LockupEnv, enter: () => void) {
  let jail: JailState | null = null;
  return {
    get state() { return jail; },
    /** Haft beginnen; `t` setzt die Restzeit (geladener Spielstand), sonst gilt `jailTime(stars)`. */
    start(stars: number, t?: number) {
      enter();
      jail = { t: t ?? jailTime(stars), fcd: 0 };
      env.banner(`GEFÄNGNIS · ${Math.ceil(jail.t)} S`);
    },
    update(dt: number) {
      if (!jail) return;
      const it = env.interior();
      if (!it || it.kind !== 'prison') { jail = null; return; }
      jail.t -= dt; jail.fcd -= dt;
      env.hint(`Zelle: noch ${Math.ceil(jail.t)} s · F: Ausbruch versuchen`);
      if (env.pressed('KeyF') && jail.fcd <= 0) {
        jail.fcd = 4;
        if (Math.random() < 0.3) {
          jail = null; env.wantedAtLeast(8); env.leaveShop(); env.banner('AUSBRUCH GEGLÜCKT · WACHEN SCHIESSEN'); env.sfx.unlock(); jailGuardsFire(env);
        } else { jail.t += 10; env.banner('AUSBRUCH GESCHEITERT: +10 S · WACHEN SCHIESSEN'); env.sfx.crash(0.5); jailGuardsFire(env); }
      } else if (jail.t <= 0) {
        jail = null; env.leaveShop(); env.banner('ENTLASSEN');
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
