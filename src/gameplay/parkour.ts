/** Deckung und Klettern am Spieler (nachgeladen mit `playKit.ts`): Tasten, Haltung und Hinweise; die Regeln stehen in `deckung.ts` und `klettern.ts`. */
import type * as THREE from 'three';
import type { Human } from '../npc/human';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { rayObb, type Ray } from '../combat/hitbox';
import { bodyHeight } from '../vehicles/realDrive';
import { Deckung, sucheWand } from './deckung';
import { gelaende } from '../npc/gelaende';
import { createNpcTaktik } from './npcTaktik';
import { kletterlage, kletterweg, type Kletterweg, type Umwelt } from './klettern';

/** So kurz (s) gedrückt gilt C als Antippen (Deckung), länger als Ducken. */
export const TIPP = 0.25;

export interface ParkourEnv {
  city: Pick<ChunkManager, 'rayHit' | 'solidAt'>;
  vehicles: Vehicle[];
  player(): THREE.Object3D;
  figur(): Human;
  keys: Set<string>; pressed: Set<string>;
  groundHeight(x: number, z: number, hint?: number): number;
  /** draußen, zu Fuß, nicht im Wasser */
  frei(): boolean;
  vy: { get(): number; set(v: number): void };
  zielen(): boolean;
  /** Lohnt sich ein Hinweis auf Deckung (Fahndung, gezogene Waffe)? */
  gefahr(): boolean;
  hinweis: { textContent: string | null };
  sfx: { crash(v: number): void };
}

export function createParkour(env: ParkourEnv) {
  const wagen = (x: number, z: number, r: number) => env.vehicles.filter((v) => v.speed < 1 && Math.hypot(v.x - x, v.z - z) < v.spec.length / 2 + r);
  const u: Umwelt = {
    strahl(r: Ray, max: number) {
      let t = env.city.rayHit(r, max)?.t ?? null;
      for (const v of wagen(r.ox, r.oz, max)) { const q = rayObb(r, v.x, v.z, v.heading, v.spec.width / 2, v.spec.length / 2, v.group.position.y, v.group.position.y + bodyHeight(v.spec), t ?? max); if (q !== null) t = q; }
      return t;
    },
    fest(x, y, z, r) {
      return env.city.solidAt(x, y, z, r) || wagen(x, z, r).some((v) => { const s = Math.sin(v.heading), c = Math.cos(v.heading), dx = x - v.x, dz = z - v.z; return y - r < v.group.position.y + bodyHeight(v.spec) && y + r > v.group.position.y && Math.abs(dx * c - dz * s) < v.spec.width / 2 + r && Math.abs(dx * s + dz * c) < v.spec.length / 2 + r; });
    },
    boden: (x, z, y) => env.groundHeight(x, z, y),
  };
  gelaende.an = createNpcTaktik({ strahl: (r, max) => env.city.rayHit(r, max)?.t ?? null, fest: (x, y, z, r) => env.city.solidAt(x, y, z, r), boden: u.boden }, u);
  const deckung = new Deckung(); let weg: Kletterweg | null = null, t = 0, cZeit = 0, suchT = 0, nah = false;
  const richtung = (yaw: number) => [Math.sin(yaw), Math.cos(yaw)] as const;

  function starte(yaw: number) {
    const p = env.player().position, [fx, fz] = richtung(yaw), w = kletterweg(u, p.x, p.y, p.z, fx, fz); if (!w) return false;
    deckung.raushier(); weg = w; t = 0; env.player().rotation.y = yaw; env.vy.set(0); env.sfx.crash(1); return true;
  }

  return {
    deckung,
    get klettert() { return weg !== null; },
    /** Vor der Laufbewegung: Klettern läuft (true: dieses Bild keine andere Bewegung), Tasten für Deckung und Klettern. */
    vorher(dt: number): boolean {
      if (!env.frei()) { deckung.raushier(); weg = null; cZeit = 0; return false; }
      const o = env.player();
      if (weg) {
        t += dt / weg.dauer; const q = kletterlage(weg, t); o.position.set(q.x, q.y, q.z); env.vy.set(0);
        env.figur().handsUp(q.arme); env.figur().crouch(q.hocke); env.figur().animate(0, dt);
        if (t < 1) return true;
        weg = null; env.figur().handsUp(0); return false;
      }
      if (env.keys.has('KeyC')) cZeit += dt;
      else { if (cZeit > 0 && cZeit < TIPP) { if (deckung.an) deckung.raushier(); else deckung.rein(u, o.position.x, o.position.y, o.position.z, o.rotation.y); } cZeit = 0; }
      if (env.pressed.has('Space') && Math.abs(env.vy.get()) < 1 && !env.zielen()) { if (deckung.an && !deckung.tief) { deckung.raushier(); return false; } return starte(deckung.an ? Math.atan2(-deckung.nx, -deckung.nz) : o.rotation.y); }
      return false;
    },
    /** In Deckung: übernimmt Ort, Blick und Haltung (true). `dir` = gewünschte Richtung in der Welt. */
    lauf(dt: number, dir: { x: number; z: number }): boolean {
      const o = env.player(); if (deckung.an && !deckung.bei(o.position.x, o.position.z)) deckung.raushier();
      if (!deckung.an) return false;
      const q = deckung.update(dt, u, o.position.y, dir.x, dir.z, env.zielen()); if (!q) return false;
      const k = Math.min(1, dt * 14); o.position.x += (q.x - o.position.x) * k; o.position.z += (q.z - o.position.z) * k;
      if (!env.zielen()) o.rotation.y += Math.atan2(Math.sin(q.yaw - o.rotation.y), Math.cos(q.yaw - o.rotation.y)) * Math.min(1, dt * 12);
      env.figur().animate(q.tempo, dt); return true;
    },
    /** Geduckt, weil die Deckung niedrig ist. */
    get hocke() { return deckung.an && deckung.tief && deckung.raus < 0.5; },
    hinweise(dt: number) {
      if (weg) return;
      if (deckung.an) { env.hinweis.textContent = deckung.tief || deckung.kante ? 'C: Deckung verlassen · zielen: herauslehnen' : 'C: Deckung verlassen · zum Schießen an die Kante gehen'; return; }
      if ((suchT -= dt) <= 0) { suchT = 0.3; const p = env.player(); nah = env.gefahr() && !!sucheWand(u, p.position.x, p.position.y, p.position.z, p.rotation.y); }
      if (nah) env.hinweis.textContent = [env.hinweis.textContent, 'C: in Deckung gehen (antippen)'].filter(Boolean).join(' · ');
    },
  };
}
export type Parkour = ReturnType<typeof createParkour>;
