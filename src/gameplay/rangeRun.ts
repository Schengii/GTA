/** Schießstand im Waffenladen je Frame (aus `main.ts` ausgelagert; Regeln in `shootingRange.ts`). */
import type * as THREE from 'three';
import { RANGE_PRICE, RANGE_TIME, type ShootingRange } from './shootingRange';
import { WEAPONS, type Loadout } from '../combat/weapons';
import type { PlayerStats } from './health';
import type { Interior } from '../world/interiorLayout';
import { money } from '../ui/html';

type Sound = (typeof WEAPONS)[keyof typeof WEAPONS]['sound'];

export interface RangeRunEnv {
  range: ShootingRange;
  interior(): { kind: string; cx: number; cz: number; data: Interior } | null;
  /** Ein Ladenmenü oder Überfall läuft: kein Start. */
  busy(): boolean;
  player(): { position: THREE.Vector3; rotation: THREE.Euler };
  hintEl: { textContent: string | null };
  pressed: Set<string>;
  progress: { rangeBest: number };
  stats: PlayerStats;
  loadout: Loadout;
  banner(text: string): void;
  gainXp(n: number): void;
  triggerDown(): boolean;
  sfx: { unlock(): void; shot(sound: Sound): void; click(): void };
  particles: { flash(x: number, y: number, z: number): void };
}

type TargetMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

export function createRangeRun(env: RangeRunEnv) {
  const { range, hintEl, pressed, progress, stats, loadout, sfx } = env;
  let trigPrev = false;
  const target = (i: number) => env.interior()?.data.group.getObjectByName(`rangeTarget${i}`) as TargetMesh | undefined;
  return function update(dt: number) {
    const interior = env.interior(), player = env.player();
    if (!interior || interior.kind !== 'gun') { range.stop(); return; }
    const lx = player.position.x - interior.cx, lz = player.position.z - interior.cz;
    if (!range.active) {
      if (env.busy() || lx > -3.5 || lz < -0.1 || lz > 3.7) return; // zwischen Tresen- und Türbereich an der linken Wand
      hintEl.textContent = `E: Schießstand (${money(RANGE_PRICE)}, ${RANGE_TIME} s) · Rekord ${progress.rangeBest} Treffer`;
      if (pressed.has('KeyE')) {
        if (stats.money < RANGE_PRICE) env.banner('ZU WENIG GELD');
        else if (loadout.current === 'grenade') env.banner('NIMM EINE SCHUSSWAFFE (1 BIS 6)');
        else { stats.earn(-RANGE_PRICE); range.start(); trigPrev = true; sfx.unlock(); env.banner('LEUCHTENDE SCHEIBE TREFFEN!'); }
      }
      return;
    }
    hintEl.textContent = `Schießstand · ${Math.ceil(range.time)} s · ${range.hits} Treffer · rechte Maustaste/G zielt, Klick/G schießt`;
    const trig = env.triggerDown();
    if (trig && !trigPrev) { // Strahl aus Brusthöhe in Blickrichtung der Figur (wie zu Fuß), in Raumkoordinaten
      const o = interior.data.group.position, ry = player.rotation.y;
      const hit = range.shoot(player.position.x - o.x, player.position.y - o.y + 1.5, player.position.z - o.z, Math.sin(ry), 0, Math.cos(ry));
      sfx.shot(WEAPONS[loadout.current].sound);
      env.particles.flash(player.position.x + Math.sin(ry) * 0.6, player.position.y + 1.4, player.position.z + Math.cos(ry) * 0.6);
      if (hit === 'hit') sfx.click();
    }
    trigPrev = trig;
    for (let i = 0; i < 3; i++) target(i)?.material.color.setHex(i === range.lit ? 0xffffff : 0x3a3a3a); // die leuchtende Scheibe hell, die anderen abgedunkelt
    if (range.update(dt)) {
      for (let i = 0; i < 3; i++) target(i)?.material.color.setHex(0xffffff);
      const r = range.result(progress.rangeBest);
      if (r.record) progress.rangeBest = r.hits;
      stats.earn(r.pay); env.gainXp(r.hits * 3);
      env.banner(`${r.hits} TREFFER (${r.shots} SCHÜSSE)  +${money(r.pay)}${r.record ? '  NEUER REKORD!' : ''}`);
    }
  };
}
