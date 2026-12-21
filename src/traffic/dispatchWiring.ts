/** Notruf-Dienst als Hülle: lädt `traffic/dispatch.ts` nach und hält bis dahin still (aus `main.ts` ausgelagert). */
import type * as THREE from 'three';
import type { DispatchService } from './dispatch';
import type { Vehicle } from '../vehicles/vehicle';
import type { Particles } from '../render/particles';
import type { PlayerStats } from '../gameplay/health';
import { retryLoad } from '../faultGuard';

export type DispatchShell = Pick<DispatchService, 'calls' | 'active' | 'busy' | 'call' | 'release' | 'update'>;

export interface DispatchShellEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  stats: PlayerStats;
  /** Löschwasserstrahl (Partikel). */
  emit(...a: Parameters<Particles['emit']>): void;
  banner(text: string): void;
  money(n: number): string;
  /** Ist der Einsatzwagen nah genug am Spieler (zu Fuß oder im Auto)? */
  near(v: Vehicle): boolean;
}

export function createDispatchShell(env: DispatchShellEnv): { dispatch: DispatchShell; ready: Promise<void> } {
  let svc: DispatchService | null = null;
  const dispatch: DispatchShell = {
    get calls() { return svc?.calls ?? []; },
    get active() { return svc?.active ?? []; },
    busy: (kind) => svc?.busy(kind) ?? false,
    call: (kind, px, pz) => svc?.call(kind, px, pz) ?? false,
    release: (v) => svc?.release(v) ?? false,
    update: (dt, px, pz, world) => svc?.update(dt, px, pz, world),
  };
  const { vehicles, stats, banner, money } = env;
  const ready = retryLoad(() => import('./dispatch')).then(({ DispatchService, DISPATCH_INFO }) => {
    svc = new DispatchService(env.scene, vehicles, {
      arrived: (kind) => banner(`${DISPATCH_INFO[kind].name.toUpperCase()} IST DA`),
      near: env.near,
      notice: (_kind, text) => banner(text.toUpperCase()),
      serve: (kind, dt, done) => {
        const call = dispatch.calls.find((c) => c.kind === kind);
        if (!call) return;
        if (kind === 'ambulance') {
          stats.heal(stats.maxHealth / DISPATCH_INFO.ambulance.serveTime * dt);
          if (done) { stats.heal(stats.maxHealth); const fee = Math.min(DISPATCH_INFO.ambulance.fee, stats.money); stats.earn(-fee); banner(`VERSORGT  -${money(fee)}`); }
        } else if (kind === 'fire') {
          const fire = vehicles.find((v) => v.wrecked && v.burn > 0 && Math.hypot(v.x - call.r.v.x, v.z - call.r.v.z) < 90);
          if (fire) env.emit(call.r.v.x, 2.6, call.r.v.z, (fire.x - call.r.v.x) / 0.55, 2.2, (fire.z - call.r.v.z) / 0.55, 0xbfe6ff, 0.28, 0.55, 0.6, 0.75);
          if (done) { for (const v of vehicles) if (v.wrecked && v.burn > 0 && Math.hypot(v.x - call.r.v.x, v.z - call.r.v.z) < 90) v.burn = Math.min(v.burn, 6); banner('BRAND GELÖSCHT'); }
        } else if (done) banner('STREIFE: ANZEIGE AUFGENOMMEN');
      },
    });
  });
  return { dispatch, ready };
}
