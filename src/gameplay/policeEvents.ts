import { COP_HIT_HEAT, COP_KILL_HEAT, COP_MIN_HEAT } from './wanted';
import type { Vehicle } from '../vehicles/vehicle';
import type { PoliceManager } from '../npc/police';
import type { CineScene } from './cine';

/** Mündungsgeschwindigkeit der Panzergranate (m/s) und Vorhalt auf den fahrenden Spieler (s). */
export const SHELL_SPEED = 48, SHELL_LEAD = 0.6;

/** Szene, die `policeEvents` starten kann (Teilmenge von `startCine` in `main.ts`). */
export interface PoliceCine { scene?: CineScene | null; kind: 'exit' | 'bust'; veh?: Vehicle; from?: { x: number; z: number }; tx?: number; tz?: number; face?: number; done: () => void }

/** Alles, was die Polizei-Ereignisse vom Spiel brauchen (Getter und Rückrufe, ohne DOM testbar). */
export interface PoliceEventsEnv {
  /** Aus dem Fluggerät holen, bevor festgenommen wird. */
  alight?: () => void;
  /** Läuft gerade eine Zwischenszene? */
  cineActive(): boolean;
  /** Testmodus: Festnahme ohne Szene. */
  testMode(): boolean;
  /** Spieler im Spiel, nicht im Flugzeug und nicht in einem Gebäude. */
  outdoors(): boolean;
  driving(): Vehicle | null;
  /** Spieler fährt in Zug, Straßenbahn oder Bus mit. */
  riding(): boolean;
  /** Spieler in einem Gebäude (Nahkampf der Polizei trifft dort nicht). */
  inside(): boolean;
  playing(): boolean;
  player: { position: { x: number; z: number }; rotation: { y: number } };
  stars(): number;
  /** Spieler aus dem Wagen holen (`driving = null`). */
  leaveVehicle(): void;
  startCine(c: PoliceCine): void;
  /** Festnahme-Szene mit eigener Kamera (nachgeladen; ohne sie läuft die kurze Fassung). */
  arrestScene?(face: number): CineScene | null;
  /** Festnahme abschließen (Verhaftungsbildschirm). */
  busted(): void;
  banner(text: string): void;
  sfx: { unlock(): void; door(open: boolean): void; crash(n: number): void; shot(kind: 'boom'): void };
  sparks(x: number, y: number, z: number, n: number): void;
  fireShell(x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, life: number): void;
  shell(s: { t: number; x: number; z: number }): void;
  wanted: { crime(n: number): void; atLeast(h: number): void; markLethal(): void };
  hurt(dmg: number, armorShare: number, flash: number): void;
  earn(n: number): void;
  onKill(kind: 'cop', x: number, z: number): void;
}

/** Blickrichtung zum nächsten Beamten oder Streifenwagen (unter 40 m), sonst `fallback`. */
export function bustFacing(px: number, pz: number, points: readonly { x: number; z: number }[], fallback: number): number {
  let face = fallback, bd = 40;
  for (const p of points) { const d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; face = Math.atan2(p.x - px, p.z - pz); } }
  return face;
}

/** Verdrahtet Beschuss, Verletzungen, Überfahren und Festnahme der Polizei mit dem Spiel. */
export function createPoliceEvents(police: PoliceManager, env: PoliceEventsEnv) {
  police.onTankFire.push((x, y, z, tx, tz) => {
    const d = env.driving();
    const lx = tx + (d ? d.vx * SHELL_LEAD : 0), lz = tz + (d ? d.vz * SHELL_LEAD : 0);
    const t = Math.hypot(lx - x, 0.4 - y, lz - z) / SHELL_SPEED;
    env.sfx.shot('boom'); env.sparks(x, y, z, 12); env.banner('PANZER FEUERT!');
    env.fireShell(x, y, z, lx - x, 0.4 - y, lz - z, SHELL_SPEED, t + 0.05);
    env.shell({ t, x: lx, z: lz });
  });
  police.onOfficerHurt.push(() => { env.wanted.crime(COP_HIT_HEAT); env.wanted.atLeast(COP_MIN_HEAT); env.wanted.markLethal(); });
  police.onRunOver.push((o, v, killed) => {
    if (v !== env.driving()) return;
    env.wanted.crime(killed ? COP_KILL_HEAT : COP_HIT_HEAT);
    env.wanted.atLeast(COP_MIN_HEAT);
    env.wanted.markLethal();
    env.sfx.crash(6);
    if (killed) { env.earn(50); env.onKill('cop', o.x, o.z); }
  });
  police.onOfficerMelee.push((dmg) => { if (!env.driving() && !env.inside() && !env.cineActive()) { env.hurt(dmg, 0.3, 0.3); env.sfx.crash(4); } });

  function bustedOnFoot() {
    if (env.cineActive()) return;
    env.alight?.(); // gelandetes Flugzeug: erst aussteigen, sonst säße man nach der Kaution noch unsichtbar darin
    // Zu Fuß: kurze Festnahme-Szene (Hände hoch, in die Knie, Blaulicht-Blitz), danach die Verhaftungsmeldung
    if (!env.testMode() && !env.driving() && !env.riding() && env.outdoors()) {
      const p = env.player.position;
      const face = bustFacing(p.x, p.z, [...police.officers, ...police.cops.map((c) => c.vehicle)], env.player.rotation.y);
      env.banner('FESTNAHME!'); env.sfx.unlock();
      env.startCine({ kind: 'bust', face, scene: env.arrestScene?.(face), done: () => env.busted() });
    } else env.busted();
  }
  police.onBusted.push(() => {
    // Im geschlossenen Kampfpanzer kann niemand die Tür aufreißen: keine Festnahme am Steuer (Fäuste treffen Fahrer ohnehin nicht)
    if (env.cineActive() || env.driving()?.spec.kind === 'tank') return;
    // Am Steuer: Polizisten reißen die Tür auf und ziehen den Fahrer heraus (ab 3 Sternen ruppig), dann die Festnahme-Szene
    const v = env.driving();
    if (!env.testMode() && v && env.outdoors()) {
      const s = Math.sin(v.heading), c = Math.cos(v.heading), hw = v.spec.width / 2;
      env.player.rotation.y = v.heading + Math.PI / 2;
      env.leaveVehicle();
      env.banner(env.stars() >= 3 ? 'AUS DEM WAGEN! DIE POLIZEI ZIEHT DICH HERAUS' : 'AUSSTEIGEN! FESTNAHME'); env.sfx.unlock(); env.sfx.door(true);
      env.startCine({
        kind: 'exit', veh: v, from: { x: v.x + c * 0.3, z: v.z - s * 0.3 }, tx: v.x + c * (hw + 1.2), tz: v.z - s * (hw + 1.2), face: v.heading,
        done: () => { env.sfx.door(false); if (env.playing()) bustedOnFoot(); },
      });
      return;
    }
    bustedOnFoot();
  });
  return { bustedOnFoot };
}
