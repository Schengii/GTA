/** Sagt dem Klangmodul (`audio/bonnKlang.ts`), was es um den Spieler zu hören gibt: Ufer, Wald, Park, Menschen, Schulen, Kirchen (nachgeladen von `alltagStart.ts`). */
import { BonnKlang, type Kirche, type OrtsLage, zumWasser } from '../audio/bonnKlang';
import { LANDMARKS, frame } from './landmarks';
import { Land, bonnGrass, bonnHeight, bonnLandTeil, inBonn } from './region';
import { RHEIN_Y, rheinStrom } from './rhein';
import { werktags } from '../world/wochentag';

const h01 = (a: number, b: number) => { const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return h - Math.floor(h); };
/** Kirchen und Kapellen unter den Wahrzeichen; Grundton nach Größe (Sichtweite des Modells). */
export const KIRCHEN: readonly Kirche[] = LANDMARKS.filter((l) => /kirche|kapelle|^Muenster$/i.test(l.model)).map((l) => { const f = frame(l); return { x: f.x, z: f.z, ton: l.model === 'Muenster' ? 165 : Math.round((l.reach < 500 ? 420 : 235) * (1 + 0.45 * h01(f.x, f.z))) }; });

const STILL = { gruen: 0, wald: 0, wasser: Infinity, schule: Infinity };
export interface KlangUmfeld { x: number; z: number; stunde: number; regen: number; dumpf: boolean; unten: boolean; /** Leute auf Plätzen des Alltags und an Marktständen */ leute: number }
export class BonnOrtsklang {
  private klang: BonnKlang | null = null; private takt = 0; private fort = 0; private ort: Pick<OrtsLage, 'gruen' | 'wald' | 'wasser' | 'schule'> = STILL;
  constructor(private schulen: readonly { x: number; z: number; kita: boolean }[]) {}
  update(dt: number, audio: { ctx: AudioContext; out: AudioNode } | null, u: KlangUmfeld) {
    if (!audio) return; const da = inBonn(u.x, u.z); this.fort = da ? 0 : this.fort + dt; if (this.fort > 4) return; // außerhalb klingt alles aus, dann ruht das Modul
    if (!da) { this.klang?.tick(dt, { ...u, ...STILL, leute: 0, unten: false, x: 1e6 }); return; } this.klang ??= new BonnKlang(audio.ctx, audio.out, KIRCHEN);
    if ((this.takt -= dt) <= 0) {
      this.takt = 0.5; const { x, z } = u, wald = bonnLandTeil(x, z, Land.wald); let gras = 0; for (let k = 0; k < 12; k++) if (bonnGrass(x + (12 + (k % 3) * 14) * Math.cos(k * 0.5236), z + (12 + (k % 3) * 14) * Math.sin(k * 0.5236))) gras++;
      let schule = Infinity; if (werktags()) for (const s of this.schulen) schule = Math.min(schule, Math.hypot(s.x - x, s.z - z)); this.ort = { wald, gruen: Math.min(1, Math.max(wald, gras / 12)), wasser: rheinStrom(x, z) ? zumWasser(x, z, (a, b) => bonnHeight(a, b) < RHEIN_Y) : Infinity, schule };
    }
    this.klang.tick(dt, { ...u, ...this.ort });
  }
}
