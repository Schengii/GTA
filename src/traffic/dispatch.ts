import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { EMS_LOTS, FIRE_LOTS } from '../world/city';
import { driveRoute } from './autodrive';
import { spawnOnRoad, type Responder } from './rescue';
import { POLICE_SPEC } from '../npc/police';

/** Notruf vom Handy: Polizei (110), Rettungswagen (112), Feuerwehr. */
export type DispatchKind = 'police' | 'ambulance' | 'fire';

export const DISPATCH_INFO: Record<DispatchKind, { name: string; fee: number; serveTime: number }> = {
  police: { name: 'Streife', fee: 0, serveTime: 4 },
  ambulance: { name: 'Rettungswagen', fee: 75, serveTime: 5 },
  fire: { name: 'Feuerwehr', fee: 0, serveTime: 4 },
};

type Phase = 'drive' | 'serve' | 'leave';
interface Call { kind: DispatchKind; r: Responder; phase: Phase; t: number }

export interface DispatchHooks {
  /** Einsatzfahrzeug ist angekommen (Meldung). */
  arrived: (kind: DispatchKind) => void;
  /** Während der Behandlung jede Sekunde (dt) und am Ende (done = true): Wirkung des Einsatzes anwenden. */
  serve: (kind: DispatchKind, dt: number, done: boolean) => void;
}

/**
 * Einsatzfahrzeuge, die der Spieler per Handy ruft: Sie starten an der nächsten Wache (sonst auf der Straße), fahren mit
 * Blaulicht zum Spieler, versorgen ihn und fahren wieder weg. Je Art höchstens ein Einsatz gleichzeitig.
 */
export class DispatchService {
  readonly calls: Call[] = [];
  private flash = 0;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private hooks: DispatchHooks) {}

  /** Fahrzeuge im Einsatz (Verkehr gibt Vorfahrt, Sirene). */
  get active(): Vehicle[] { return this.calls.map((c) => c.r.v); }
  busy(kind: DispatchKind) { return this.calls.some((c) => c.kind === kind); }

  /** Ruft ein Einsatzfahrzeug zum Spieler; liefert false, wenn kein Platz gefunden wird oder schon eines unterwegs ist. */
  call(kind: DispatchKind, px: number, pz: number): boolean {
    if (this.busy(kind)) return false;
    const spec = kind === 'ambulance' ? VEHICLE_SPECS.ambulance : kind === 'fire' ? VEHICLE_SPECS.firetruck : POLICE_SPEC;
    const r = spawnOnRoad(this.scene, this.vehicles, spec, px, pz, px, pz, kind === 'ambulance' ? EMS_LOTS : kind === 'fire' ? FIRE_LOTS : undefined);
    if (!r) return false;
    this.calls.push({ kind, r, phase: 'drive', t: 0 });
    return true;
  }

  /** Spieler übernimmt das Fahrzeug (gestohlen): Einsatz endet. */
  release(v: Vehicle): boolean {
    const i = this.calls.findIndex((c) => c.r.v === v);
    if (i < 0) return false;
    v.aiControlled = false; v.disposable = false;
    this.calls.splice(i, 1);
    return true;
  }

  private remove(c: Call) {
    this.scene.remove(c.r.v.group);
    const k = this.vehicles.indexOf(c.r.v);
    if (k >= 0) this.vehicles.splice(k, 1);
  }

  private lights(v: Vehicle) {
    const b = v.beacon;
    if (!b) return;
    const on = Math.sin(this.flash * 12) > 0;
    b.red.color.setHex(on ? 0xff3020 : 0x400000);
    b.blue.color.setHex(on ? 0x000a40 : 0x3a6bff);
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    for (let i = this.calls.length - 1; i >= 0; i--) {
      const c = this.calls[i], v = c.r.v;
      c.t += dt;
      if (!this.vehicles.includes(v) || v.wrecked) { this.calls.splice(i, 1); continue; } // zerstört oder entfernt
      this.lights(v);
      if (c.phase === 'drive') {
        const d = driveRoute(v, c.r, px, pz, 8, dt, world);
        if ((d < 11 && v.speed < 1.5) || c.t > 120) { c.phase = 'serve'; c.t = 0; this.hooks.arrived(c.kind); }
      } else if (c.phase === 'serve') {
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        const done = c.t >= DISPATCH_INFO[c.kind].serveTime;
        this.hooks.serve(c.kind, dt, done);
        if (done) { c.phase = 'leave'; c.t = 0; }
      } else {
        const d = driveRoute(v, c.r, c.r.origin.x, c.r.origin.z, 4, dt, world);
        if (d < 30 || c.t > 40 || Math.hypot(v.x - px, v.z - pz) > 260) { this.remove(c); this.calls.splice(i, 1); }
      }
    }
  }
}
